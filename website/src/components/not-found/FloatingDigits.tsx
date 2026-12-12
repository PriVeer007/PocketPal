import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CuboidCollider, Physics, RapierRigidBody, RigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { getWaveHeight, SEABED_Y } from './WaterAndEnvironment';

function createDigit4Geometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  // Outer silhouette of bold geometric "4"
  s.moveTo(0.18, -0.82);
  s.lineTo(0.46, -0.82);
  s.lineTo(0.46, -0.36);
  s.lineTo(0.68, -0.36);
  s.lineTo(0.68, -0.08);
  s.lineTo(0.46, -0.08);
  s.lineTo(0.46, 0.82);
  s.lineTo(0.14, 0.82);
  s.lineTo(-0.62, -0.14);
  s.lineTo(-0.62, -0.36);
  s.lineTo(0.18, -0.36);
  s.closePath();

  // Inner triangular counter hole
  const hole = new THREE.Path();
  hole.moveTo(0.18, -0.08);
  hole.lineTo(-0.24, -0.08);
  hole.lineTo(0.18, 0.45);
  hole.closePath();
  s.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 3,
  });
  geo.center();
  return geo;
}

function createDigit0Geometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const rx = 0.58;
  const ry = 0.82;
  s.absellipse(0, 0, rx, ry, 0, Math.PI * 2, false, 0);

  const hole = new THREE.Path();
  hole.absellipse(0, 0, 0.27, 0.48, 0, Math.PI * 2, true, 0);
  s.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 3,
    curveSegments: 32,
  });
  geo.center();
  return geo;
}

interface FloatingDigitsProps {
  stirRef: React.MutableRefObject<number>;
  shakeCount: number;
  onSplash: (x: number, z: number, strength: number) => void;
  onGrabChange?: (grabbing: boolean) => void;
}

function DigitScene({
  stirRef,
  shakeCount,
  onSplash,
  onGrabChange,
}: FloatingDigitsProps) {
  const { camera, pointer, raycaster, gl } = useThree();
  const bodyRefs = useRef<(RapierRigidBody | null)[]>([null, null, null]);
  const wasAboveRef = useRef<boolean[]>([false, false, false]);
  const [grabbedIdx, setGrabbedIdx] = useState<number | null>(null);
  const dragPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), []);
  const hitPoint = useMemo(() => new THREE.Vector3(), []);

  const geo4 = useMemo(() => createDigit4Geometry(), []);
  const geo0 = useMemo(() => createDigit0Geometry(), []);

  useEffect(() => {
    return () => {
      geo4.dispose();
      geo0.dispose();
    };
  }, [geo4, geo0]);

  // Global pointerup listener so releasing outside the mesh still drops/tosses cleanly
  useEffect(() => {
    const release = () => {
      if (grabbedIdx !== null) {
        setGrabbedIdx(null);
        onGrabChange?.(false);
        gl.domElement.style.cursor = 'auto';
      }
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, [grabbedIdx, gl.domElement, onGrabChange]);

  // Apply upward & rotational impulse to all digits on Shake
  useEffect(() => {
    if (shakeCount === 0) return;
    bodyRefs.current.forEach((body, idx) => {
      if (!body) return;
      const rx = (Math.random() - 0.5) * 6.5;
      const ry = 6.5 + Math.random() * 4.0;
      const rz = (Math.random() - 0.5) * 4.0;
      body.applyImpulse({ x: rx, y: ry, z: rz }, true);
      body.applyTorqueImpulse(
        {
          x: (Math.random() - 0.5) * 2.5,
          y: (Math.random() - 0.5) * 2.5,
          z: (idx - 1) * 1.6 + (Math.random() - 0.5) * 1.5,
        },
        true
      );
    });
  }, [shakeCount]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.getElapsedTime();

    for (let i = 0; i < 3; i++) {
      const body = bodyRefs.current[i];
      if (!body) continue;

      const pos = body.translation();
      const vel = body.linvel();
      const waveH = getWaveHeight(pos.x, pos.z, t, stirRef.current);

      // Grab & Toss override
      if (grabbedIdx === i) {
        dragPlane.setFromNormalAndCoplanarPoint(
          camera.getWorldDirection(new THREE.Vector3()).negate(),
          new THREE.Vector3(pos.x, pos.y, 0)
        );
        raycaster.setFromCamera(pointer, camera);
        if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
          const tx = THREE.MathUtils.clamp(hitPoint.x, -4.1, 4.1);
          const ty = THREE.MathUtils.clamp(hitPoint.y, SEABED_Y + 0.85, 3.6);
          const tz = THREE.MathUtils.clamp(hitPoint.z, -1.6, 1.2);
          body.setLinvel(
            {
              x: (tx - pos.x) * 13,
              y: (ty - pos.y) * 13,
              z: (tz - pos.z) * 13,
            },
            true
          );
          body.setAngvel({ x: vel.y * 0.15, y: -vel.x * 0.25, z: -vel.x * 0.2 }, true);
        }
        wasAboveRef.current[i] = pos.y > waveH + 0.15;
        continue;
      }

      // Splash detection when crossing water surface downward
      const isAbove = pos.y > waveH + 0.15;
      if (wasAboveRef.current[i] && !isAbove && vel.y < -1.1) {
        onSplash(pos.x, pos.z, Math.min(1.6, Math.abs(vel.y) * 0.22));
      }
      wasAboveRef.current[i] = isAbove;

      // Archimedes buoyancy + hydrodynamic drag when submerged
      const halfHeight = 0.78;
      if (pos.y - halfHeight < waveH) {
        const submergedDepth = THREE.MathUtils.clamp(
          (waveH - (pos.y - halfHeight)) / (halfHeight * 1.7),
          0,
          1.25
        );
        // Buoyancy slightly stronger than gravity when deeply submerged so digits bob
        const buoyancyForce = submergedDepth * 20.5;
        body.applyImpulse({ x: 0, y: buoyancyForce * dt, z: 0 }, true);

        // Gentle wave current push
        const currentX = Math.sin(t * 1.1 + pos.z) * (0.4 + stirRef.current * 1.8);
        body.applyImpulse({ x: currentX * dt, y: 0, z: 0 }, true);

        // Hydrodynamic damping
        const drag = Math.max(0.84, 1 - 2.6 * submergedDepth * dt);
        body.setLinvel(
          { x: vel.x * drag, y: vel.y * Math.max(0.8, drag - 0.04), z: vel.z * drag },
          true
        );
        const av = body.angvel();
        body.setAngvel(
          { x: av.x * 0.94, y: av.y * 0.94, z: av.z * 0.94 },
          true
        );
      }
    }
  });

  const configs = [
    { pos: [-1.75, 0.1, 0.1] as [number, number, number], rot: [0.1, 0.15, -0.18] as [number, number, number], geo: geo4, color: '#52b792' },
    { pos: [0, 0.25, -0.15] as [number, number, number], rot: [-0.08, -0.1, 0.12] as [number, number, number], geo: geo0, color: '#f6f5f0' },
    { pos: [1.75, 0.05, 0.05] as [number, number, number], rot: [0.05, -0.18, 0.16] as [number, number, number], geo: geo4, color: '#c9975b' },
  ];

  return (
    <>
      {/* Invisible Tank Boundaries */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[6, 0.4, 4]} position={[0, SEABED_Y - 0.35, 0]} />
        <CuboidCollider args={[0.4, 5, 4]} position={[-5.1, 1, 0]} />
        <CuboidCollider args={[0.4, 5, 4]} position={[5.1, 1, 0]} />
        <CuboidCollider args={[6, 5, 0.4]} position={[0, 1, -3.0]} />
        <CuboidCollider args={[6, 5, 0.4]} position={[0, 1, 2.2]} />
        <CuboidCollider args={[6, 0.4, 4]} position={[0, 5.2, 0]} />
      </RigidBody>

      {configs.map((cfg, idx) => (
        <RigidBody
          key={idx}
          ref={(el) => {
            bodyRefs.current[idx] = el;
          }}
          position={cfg.pos}
          rotation={cfg.rot}
          colliders="cuboid"
          restitution={0.35}
          friction={0.45}
          linearDamping={0.35}
          angularDamping={0.45}
        >
          <mesh
            geometry={cfg.geo}
            castShadow
            receiveShadow
            onPointerOver={(e) => {
              e.stopPropagation();
              if (grabbedIdx === null) gl.domElement.style.cursor = 'grab';
            }}
            onPointerOut={() => {
              if (grabbedIdx === null) gl.domElement.style.cursor = 'auto';
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
              setGrabbedIdx(idx);
              onGrabChange?.(true);
              gl.domElement.style.cursor = 'grabbing';
            }}
          >
            <meshPhysicalMaterial
              color={cfg.color}
              roughness={0.22}
              metalness={0.18}
              clearcoat={0.75}
              clearcoatRoughness={0.14}
            />
          </mesh>
        </RigidBody>
      ))}
    </>
  );
}

export function FloatingDigits(props: FloatingDigitsProps) {
  return (
    <Physics gravity={[0, -9.81, 0]}>
      <DigitScene {...props} />
    </Physics>
  );
}
