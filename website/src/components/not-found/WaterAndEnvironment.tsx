import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface RippleEvent {
  x: number;
  z: number;
  time: number;
  strength: number;
}

export const WATER_LEVEL = 0.35;
export const SEABED_Y = -2.35;

/** CPU mirror of the Gerstner wave height for buoyancy & splash detection */
export function getWaveHeight(x: number, z: number, t: number, stir: number): number {
  const ampScale = 1 + stir * 1.65;
  const w1 = Math.sin(x * 0.72 + z * 0.35 + t * 1.45) * 0.11 * ampScale;
  const w2 = Math.sin(x * -0.55 + z * 0.85 + t * 1.95) * 0.075 * ampScale;
  const w3 = Math.sin(x * 1.35 + z * 1.15 - t * 2.4) * 0.04 * ampScale;
  return WATER_LEVEL + w1 + w2 + w3;
}

const WATER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uStir;
  uniform vec4 uRipples[6];

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vWaveHeight;

  vec3 gerstnerWave(vec2 pos, vec2 dir, float steepness, float wavelength, float speed, float time, inout vec3 tangent, inout vec3 binormal) {
    float k = 6.2831853 / wavelength;
    float c = sqrt(9.8 / k) * speed;
    vec2 d = normalize(dir);
    float f = k * (dot(d, pos) - c * time);
    float a = steepness / k;

    tangent += vec3(
      -d.x * d.x * (steepness * sin(f)),
      d.x * (steepness * cos(f)),
      -d.x * d.y * (steepness * sin(f))
    );
    binormal += vec3(
      -d.x * d.y * (steepness * sin(f)),
      d.y * (steepness * cos(f)),
      -d.y * d.y * (steepness * sin(f))
    );

    return vec3(
      d.x * (a * cos(f)),
      a * sin(f),
      d.y * (a * cos(f))
    );
  }

  void main() {
    vec3 p = position;
    vec4 worldBase = modelMatrix * vec4(p, 1.0);
    vec2 xz = worldBase.xz;

    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);
    float boost = 1.0 + uStir * 1.5;

    vec3 offset = vec3(0.0);
    offset += gerstnerWave(xz, vec2(0.85, 0.42), 0.12 * boost, 5.2, 0.85, uTime, tangent, binormal);
    offset += gerstnerWave(xz, vec2(-0.55, 0.84), 0.09 * boost, 3.6, 1.05, uTime, tangent, binormal);
    offset += gerstnerWave(xz, vec2(0.32, -0.95), 0.06 * boost, 2.1, 1.25, uTime, tangent, binormal);
    offset += gerstnerWave(xz, vec2(-0.9, -0.35), 0.045 * boost, 1.4, 1.35, uTime, tangent, binormal);

    // Interactive pointer & digit-splash ripples
    for (int i = 0; i < 6; i++) {
      vec4 rip = uRipples[i];
      if (rip.w > 0.001) {
        float age = uTime - rip.z;
        if (age >= 0.0 && age < 3.5) {
          float dist = length(xz - rip.xy);
          float ring = sin(dist * 4.5 - age * 8.5);
          float env = exp(-age * 1.35) * exp(-dist * 0.42) * rip.w;
          offset.y += ring * env * 0.18;
        }
      }
    }

    p += offset;
    vec4 worldPos = modelMatrix * vec4(p, 1.0);
    vWorldPos = worldPos.xyz;
    vWaveHeight = offset.y;
    vNormal = normalize(cross(binormal, tangent));

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uStir;
  uniform vec3 uCameraPos;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vWaveHeight;

  float causticPattern(vec2 uv, float t) {
    vec2 p = uv * 1.35;
    float c1 = sin(p.x * 2.1 + t * 1.4 + cos(p.y * 1.8 - t));
    float c2 = sin(p.y * 2.4 - t * 1.2 + sin(p.x * 2.2 + t * 0.8));
    return pow(clamp(1.0 - abs(c1 + c2) * 0.45, 0.0, 1.0), 3.0);
  }

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(uCameraPos - vWorldPos);
    vec3 L = normalize(vec3(0.4, 0.85, 0.35));

    // Fresnel term (Schlick)
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
    fresnel = clamp(fresnel * 0.85 + 0.08, 0.0, 1.0);

    // Faux-refraction deep/shallow water tint
    vec3 deepColor = vec3(0.03, 0.16, 0.21);
    vec3 shallowColor = vec3(0.09, 0.46, 0.45);
    vec3 skyReflect = vec3(0.58, 0.86, 0.84);

    float depthMix = clamp((vWaveHeight + 0.2) * 1.6, 0.0, 1.0);
    vec3 waterBody = mix(deepColor, shallowColor, depthMix);

    // Refracted surface caustics shimmer
    vec2 refractUv = vWorldPos.xz + N.xz * 0.45;
    float caustics = causticPattern(refractUv, uTime);
    waterBody += vec3(0.18, 0.55, 0.50) * caustics * (0.28 + uStir * 0.25);

    // Specular sun/studio highlight
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 96.0);
    vec3 specColor = vec3(0.95, 1.0, 0.98) * spec * 1.15;

    // Crest foam on steep waves or high stir
    float foam = smoothstep(0.14, 0.28, vWaveHeight + uStir * 0.08);
    vec3 foamColor = vec3(0.84, 0.95, 0.94) * foam * 0.35;

    vec3 color = mix(waterBody, skyReflect, fresnel * 0.62) + specColor + foamColor;
    float alpha = mix(0.46, 0.82, fresnel);

    gl_FragColor = vec4(color, alpha);
  }
`;

export function WaterSurface({
  ripplesRef,
  stirRef,
}: {
  ripplesRef: React.MutableRefObject<RippleEvent[]>;
  stirRef: React.MutableRefObject<number>;
}) {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uStir: { value: 0 },
      uCameraPos: { value: new THREE.Vector3(0, 1.8, 7.5) },
      uRipples: {
        value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -10, 0)),
      },
    }),
    []
  );

  useFrame(({ clock, camera }) => {
    if (!matRef.current) return;
    matRef.current.uniforms.uTime.value = clock.getElapsedTime();
    matRef.current.uniforms.uStir.value = stirRef.current;
    matRef.current.uniforms.uCameraPos.value.copy(camera.position);

    const arr = matRef.current.uniforms.uRipples.value as THREE.Vector4[];
    const list = ripplesRef.current;
    for (let i = 0; i < 6; i++) {
      const r = list[i];
      if (r) {
        arr[i].set(r.x, r.z, r.time, r.strength);
      } else {
        arr[i].set(0, 0, -10, 0);
      }
    }
  });

  return (
    <mesh position={[0, WATER_LEVEL, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
      <planeGeometry args={[18, 12, 128, 96]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={WATER_VERTEX_SHADER}
        fragmentShader={WATER_FRAGMENT_SHADER}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

const SEABED_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying float vElev;

  void main() {
    vec3 p = position;
    float dune = sin(p.x * 0.55) * cos(p.y * 0.65) * 0.16 + sin(p.x * 1.4 - p.y * 1.1) * 0.05;
    p.z += dune;
    vElev = dune;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SEABED_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uStir;
  varying vec3 vWorldPos;
  varying float vElev;

  float caustic(vec2 uv, float t) {
    vec2 p = uv * 1.15;
    float a = sin(p.x * 2.3 + t * 1.1 + sin(p.y * 1.9 - t * 0.8));
    float b = sin(p.y * 2.5 - t * 1.3 + cos(p.x * 2.0 + t * 0.9));
    return pow(clamp(1.0 - abs(a + b) * 0.42, 0.0, 1.0), 3.4);
  }

  void main() {
    vec3 sandDark = vec3(0.05, 0.14, 0.16);
    vec3 sandLight = vec3(0.11, 0.25, 0.25);
    vec3 base = mix(sandDark, sandLight, clamp(vElev * 3.0 + 0.5, 0.0, 1.0));

    float c1 = caustic(vWorldPos.xz, uTime);
    float c2 = caustic(vWorldPos.xz * 1.45 + 2.3, uTime * 0.85);
    float cSum = (c1 + c2 * 0.6) * (0.45 + uStir * 0.35);

    vec3 causticTint = vec3(0.26, 0.72, 0.62) * cSum;
    float distFade = 1.0 - smoothstep(4.5, 11.5, length(vWorldPos.xz));

    vec3 col = (base + causticTint) * mix(0.45, 1.0, distFade);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function SeabedAndCaustics({
  stirRef,
}: {
  stirRef: React.MutableRefObject<number>;
}) {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uStir: { value: 0 },
    }),
    []
  );

  useFrame(({ clock }) => {
    if (!matRef.current) return;
    matRef.current.uniforms.uTime.value = clock.getElapsedTime();
    matRef.current.uniforms.uStir.value = stirRef.current;
  });

  return (
    <mesh position={[0, SEABED_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[24, 18, 72, 54]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={SEABED_VERTEX_SHADER}
        fragmentShader={SEABED_FRAGMENT_SHADER}
        uniforms={uniforms}
      />
    </mesh>
  );
}

const SEAWEED_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uStir;
  attribute float aPhase;
  varying float vHeight;

  void main() {
    vec3 p = position;
    // Normalized height 0..1 along blade (blade built from y=0 to y=1.6)
    float h = clamp(p.y / 1.6, 0.0, 1.0);
    vHeight = h;

    float swayAmp = (0.14 + uStir * 0.28) * (h * h);
    p.x += sin(uTime * 1.65 + aPhase + p.y * 2.2) * swayAmp;
    p.z += cos(uTime * 1.25 + aPhase * 1.3 + p.y * 1.8) * (swayAmp * 0.65);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const SEAWEED_FRAGMENT_SHADER = /* glsl */ `
  varying float vHeight;
  void main() {
    vec3 root = vec3(0.05, 0.22, 0.18);
    vec3 tip = vec3(0.25, 0.68, 0.52);
    vec3 col = mix(root, tip, vHeight);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function SeaweedCluster({ stirRef }: { stirRef: React.MutableRefObject<number> }) {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const { geometry, uniforms } = useMemo(() => {
    const blades = [
      { x: -4.2, z: -1.6, h: 1.55, phase: 0.2 },
      { x: -3.9, z: -1.3, h: 1.25, phase: 1.1 },
      { x: -4.45, z: -1.1, h: 1.05, phase: 2.3 },
      { x: -2.8, z: -2.2, h: 1.45, phase: 3.1 },
      { x: -2.55, z: -2.0, h: 1.15, phase: 0.7 },
      { x: 3.3, z: -1.8, h: 1.6, phase: 1.8 },
      { x: 3.6, z: -1.5, h: 1.3, phase: 2.7 },
      { x: 4.1, z: -1.2, h: 1.45, phase: 4.0 },
      { x: 4.35, z: -1.5, h: 1.1, phase: 0.5 },
      { x: 2.2, z: -2.4, h: 1.35, phase: 3.6 },
    ];

    const positions: number[] = [];
    const phases: number[] = [];
    const indices: number[] = [];
    const segs = 10;

    blades.forEach((b, bIdx) => {
      const baseVert = bIdx * (segs + 1) * 2;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const y = t * b.h;
        const halfW = 0.085 * (1 - t * 0.85);
        positions.push(b.x - halfW, SEABED_Y + y, b.z);
        positions.push(b.x + halfW, SEABED_Y + y, b.z);
        phases.push(b.phase, b.phase);

        if (i < segs) {
          const r0 = baseVert + i * 2;
          const r1 = r0 + 2;
          indices.push(r0, r0 + 1, r1);
          indices.push(r0 + 1, r1 + 1, r1);
        }
      }
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
    geo.setIndex(indices);

    return {
      geometry: geo,
      uniforms: {
        uTime: { value: 0 },
        uStir: { value: 0 },
      },
    };
  }, []);

  useFrame(({ clock }) => {
    if (!matRef.current) return;
    matRef.current.uniforms.uTime.value = clock.getElapsedTime();
    matRef.current.uniforms.uStir.value = stirRef.current;
  });

  return (
    <mesh geometry={geometry}>
      <shaderMaterial
        ref={matRef}
        vertexShader={SEAWEED_VERTEX_SHADER}
        fragmentShader={SEAWEED_FRAGMENT_SHADER}
        uniforms={uniforms}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

/** 3 Boid Fish with separation, alignment, cohesion & undulating tail */
export function BoidFishSchool({ stirRef }: { stirRef: React.MutableRefObject<number> }) {
  const fishRefs = useRef<(THREE.Group | null)[]>([]);
  const tailRefs = useRef<(THREE.Mesh | null)[]>([]);

  const boids = useMemo(
    () => [
      {
        pos: new THREE.Vector3(-2.4, -1.1, -1.2),
        vel: new THREE.Vector3(1.1, 0.1, 0.2),
        color: '#f08a5d',
      },
      {
        pos: new THREE.Vector3(-1.8, -1.35, -0.7),
        vel: new THREE.Vector3(0.9, -0.05, 0.3),
        color: '#e5a967',
      },
      {
        pos: new THREE.Vector3(2.1, -0.95, -1.5),
        vel: new THREE.Vector3(-1.0, 0.08, -0.2),
        color: '#52b792',
      },
    ],
    []
  );

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.getElapsedTime();
    const speedBoost = 1 + stirRef.current * 0.9;

    const sep = new THREE.Vector3();
    const ali = new THREE.Vector3();
    const coh = new THREE.Vector3();
    const tmp = new THREE.Vector3();

    for (let i = 0; i < boids.length; i++) {
      const b = boids[i];
      sep.set(0, 0, 0);
      ali.set(0, 0, 0);
      coh.set(0, 0, 0);
      let neighbors = 0;

      for (let j = 0; j < boids.length; j++) {
        if (i === j) continue;
        const other = boids[j];
        const d = b.pos.distanceTo(other.pos);
        if (d < 2.8) {
          neighbors++;
          ali.add(other.vel);
          coh.add(other.pos);
          if (d < 0.95 && d > 0.001) {
            tmp.subVectors(b.pos, other.pos).normalize().divideScalar(d);
            sep.add(tmp);
          }
        }
      }

      if (neighbors > 0) {
        ali.divideScalar(neighbors).normalize().multiplyScalar(0.8);
        coh.divideScalar(neighbors).sub(b.pos).normalize().multiplyScalar(0.55);
        b.vel.addScaledVector(ali, dt);
        b.vel.addScaledVector(coh, dt);
        b.vel.addScaledVector(sep, dt * 1.4);
      }

      // Soft tank bounds (stay below water surface & above seabed)
      if (b.pos.x > 4.2) b.vel.x -= dt * 2.4;
      if (b.pos.x < -4.2) b.vel.x += dt * 2.4;
      if (b.pos.y > WATER_LEVEL - 0.55) b.vel.y -= dt * 2.6;
      if (b.pos.y < SEABED_Y + 0.55) b.vel.y += dt * 2.6;
      if (b.pos.z > 0.8) b.vel.z -= dt * 2.2;
      if (b.pos.z < -2.6) b.vel.z += dt * 2.2;

      b.vel.clampLength(0.95 * speedBoost, 1.85 * speedBoost);
      b.pos.addScaledVector(b.vel, dt);

      const group = fishRefs.current[i];
      if (group) {
        group.position.copy(b.pos);
        const target = tmp.copy(b.pos).add(b.vel);
        group.lookAt(target);
      }
      const tail = tailRefs.current[i];
      if (tail) {
        tail.rotation.y = Math.sin(t * (7.5 * speedBoost) + i * 2.1) * 0.45;
      }
    }
  });

  return (
    <group>
      {boids.map((b, idx) => (
        <group
          key={idx}
          ref={(el) => {
            fishRefs.current[idx] = el;
          }}
        >
          {/* Fish body */}
          <mesh scale={[0.75, 0.95, 1.55]}>
            <sphereGeometry args={[0.13, 14, 12]} />
            <meshStandardMaterial color={b.color} roughness={0.32} metalness={0.15} />
          </mesh>
          {/* Tail fin */}
          <mesh
            ref={(el) => {
              tailRefs.current[idx] = el;
            }}
            position={[0, 0, -0.22]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <coneGeometry args={[0.11, 0.2, 3]} />
            <meshStandardMaterial color={b.color} roughness={0.35} />
          </mesh>
          {/* Eye */}
          <mesh position={[0.075, 0.035, 0.11]}>
            <sphereGeometry args={[0.022, 8, 8]} />
            <meshBasicMaterial color="#111613" />
          </mesh>
          <mesh position={[-0.075, 0.035, 0.11]}>
            <sphereGeometry args={[0.022, 8, 8]} />
            <meshBasicMaterial color="#111613" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Articulated procedural crab scuttling along the seabed */
export function SeabedCrab() {
  const crabRef = useRef<THREE.Group>(null);
  const leftClawRef = useRef<THREE.Mesh>(null);
  const rightClawRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (crabRef.current) {
      // Scuttle left-right with brief pauses
      const cycle = Math.sin(t * 0.42) * 2.4 + Math.sin(t * 1.25) * 0.2;
      crabRef.current.position.set(cycle, SEABED_Y + 0.18, -0.8 + Math.cos(t * 0.3) * 0.35);
      crabRef.current.rotation.y = Math.sin(t * 0.8) * 0.15;
      crabRef.current.position.y = SEABED_Y + 0.18 + Math.abs(Math.sin(t * 7.0)) * 0.025;
    }
    if (leftClawRef.current) {
      leftClawRef.current.rotation.z = 0.45 + Math.sin(t * 3.1) * 0.22;
    }
    if (rightClawRef.current) {
      rightClawRef.current.rotation.z = -0.45 - Math.cos(t * 2.7) * 0.22;
    }
  });

  return (
    <group ref={crabRef}>
      {/* Carapace */}
      <mesh scale={[1.3, 0.55, 0.95]}>
        <sphereGeometry args={[0.24, 16, 12]} />
        <meshStandardMaterial color="#c8553d" roughness={0.42} metalness={0.1} />
      </mesh>
      {/* Eye stalks */}
      <mesh position={[-0.09, 0.15, 0.14]}>
        <cylinderGeometry args={[0.014, 0.014, 0.1, 8]} />
        <meshStandardMaterial color="#c8553d" />
      </mesh>
      <mesh position={[0.09, 0.15, 0.14]}>
        <cylinderGeometry args={[0.014, 0.014, 0.1, 8]} />
        <meshStandardMaterial color="#c8553d" />
      </mesh>
      <mesh position={[-0.09, 0.21, 0.14]}>
        <sphereGeometry args={[0.024, 8, 8]} />
        <meshBasicMaterial color="#111613" />
      </mesh>
      <mesh position={[0.09, 0.21, 0.14]}>
        <sphereGeometry args={[0.024, 8, 8]} />
        <meshBasicMaterial color="#111613" />
      </mesh>
      {/* Claws */}
      <mesh ref={leftClawRef} position={[-0.34, 0.08, 0.18]} scale={[1.2, 0.85, 0.85]}>
        <sphereGeometry args={[0.09, 10, 10]} />
        <meshStandardMaterial color="#d96b4e" roughness={0.38} />
      </mesh>
      <mesh ref={rightClawRef} position={[0.34, 0.08, 0.18]} scale={[1.2, 0.85, 0.85]}>
        <sphereGeometry args={[0.09, 10, 10]} />
        <meshStandardMaterial color="#d96b4e" roughness={0.38} />
      </mesh>
      {/* 6 legs */}
      {[-1, 1].map((side) =>
        [-0.1, 0, 0.1].map((zOff, li) => (
          <mesh
            key={`${side}-${li}`}
            position={[side * 0.3, -0.04, zOff]}
            rotation={[0, 0, side * -0.55]}
          >
            <cylinderGeometry args={[0.016, 0.012, 0.22, 6]} />
            <meshStandardMaterial color="#b24630" roughness={0.5} />
          </mesh>
        ))
      )}
    </group>
  );
}

/** Suspended underwater motes & rising bubbles */
export function FloatingParticles({ stirRef }: { stirRef: React.MutableRefObject<number> }) {
  const pointsRef = useRef<THREE.Points>(null);
  const count = 140;

  const { geo, speeds } = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const spd = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3 + 0] = (Math.random() - 0.5) * 11;
      positions[i * 3 + 1] = SEABED_Y + Math.random() * (WATER_LEVEL - SEABED_Y);
      positions[i * 3 + 2] = (Math.random() - 0.5) * 5;
      spd[i] = 0.15 + Math.random() * 0.45;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return { geo: g, speeds: spd };
  }, []);

  useFrame((_, delta) => {
    if (!pointsRef.current) return;
    const dt = Math.min(delta, 0.05);
    const attr = pointsRef.current.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const mult = 1 + stirRef.current * 2.5;

    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] += speeds[i] * dt * mult;
      arr[i * 3 + 0] += Math.sin(arr[i * 3 + 1] * 2.5 + i) * dt * 0.18;
      if (arr[i * 3 + 1] > WATER_LEVEL - 0.05) {
        arr[i * 3 + 1] = SEABED_Y + 0.1;
        arr[i * 3 + 0] = (Math.random() - 0.5) * 11;
      }
    }
    attr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} geometry={geo}>
      <pointsMaterial
        color="#a6f4df"
        size={0.055}
        transparent
        opacity={0.55}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  );
}
