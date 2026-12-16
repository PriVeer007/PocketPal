import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

function useThreeHost(
  setup: (
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    renderer: THREE.WebGLRenderer,
    container: HTMLDivElement
  ) => {
    onFrame: (dt: number, elapsed: number, pointer: THREE.Vector2, hovered: boolean) => void;
    onClick?: () => void;
    dispose: () => void;
  },
  fov = 38
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion() ?? false;

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      fov,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      50
    );
    camera.position.set(0, 0.15, 5.1);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;

    const { onFrame, onClick, dispose } = setup(scene, camera, renderer, container);

    const pointer = new THREE.Vector2(0, 0);
    let hovered = false;

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };
    const onPointerEnter = () => {
      hovered = true;
    };
    const onPointerLeave = () => {
      hovered = false;
      pointer.set(0, 0);
    };
    const handleClick = () => onClick?.();

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerenter', onPointerEnter);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    if (onClick) renderer.domElement.addEventListener('click', handleClick);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      if (document.hidden) {
        last = now;
        rafId = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      onFrame(prefersReduced ? 0 : dt, prefersReduced ? 0 : now * 0.001, pointer, hovered);
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerenter', onPointerEnter);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      if (onClick) renderer.domElement.removeEventListener('click', handleClick);
      dispose();
      envRT.dispose();
      roomEnv.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [fov, prefersReduced, setup]);

  return hostRef;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 122);
  grad.addColorStop(0, 'rgba(17, 22, 19, 0.24)');
  grad.addColorStop(0.45, 'rgba(17, 22, 19, 0.11)');
  grad.addColorStop(1, 'rgba(17, 22, 19, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createBrushedMetalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i++) {
    const v = 112 + Math.floor(Math.sin(i * 1.7) * 14 + ((i * 37) % 19));
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, i, 256, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createCoinFaceBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, 512, 512);

  const cx = 256;
  const cy = 256;

  // Recessed inner field
  ctx.beginPath();
  ctx.arc(cx, cy, 200, 0, Math.PI * 2);
  ctx.fillStyle = '#5e5e5e';
  ctx.fill();

  // Concentric precision rings
  ctx.strokeStyle = '#bcbcbc';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 212, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 162, 0, Math.PI * 2);
  ctx.stroke();

  // 60 degree ticks
  for (let i = 0; i < 60; i++) {
    const angle = (i / 60) * Math.PI * 2;
    const isMajor = i % 5 === 0;
    const r1 = isMajor ? 174 : 184;
    const r2 = 196;
    ctx.strokeStyle = isMajor ? '#d8d8d8' : '#a0a0a0';
    ctx.lineWidth = isMajor ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
    ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
    ctx.stroke();
  }

  // Embossed Rupee / PocketPal monogram in center
  ctx.fillStyle = '#e0e0e0';
  ctx.font = 'bold 170px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('₹', cx, cy + 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createPlinthGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(82, 183, 146, 0.22)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let x = step; x < 512; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 24);
    ctx.lineTo(x, 488);
    ctx.stroke();
  }
  for (let y = step; y < 512; y += step) {
    ctx.beginPath();
    ctx.moveTo(24, y);
    ctx.lineTo(488, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(201, 151, 91, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 472, 472);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** 3D Artifact 1: Precision Brass & Anodized Gimbal Allowance Chronometer */
export function CycleCoin3D() {
  const hostRef = useThreeHost((scene) => {
    const key = new THREE.DirectionalLight(0xfff9ee, 1.8);
    key.position.set(3.5, 5, 4);
    const rim = new THREE.DirectionalLight(0x52b792, 0.9);
    rim.position.set(-4, -1.5, 3);
    scene.add(key, rim);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(3.2, 1.3);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -1.62;
    scene.add(shadow);

    const brushedTex = createBrushedMetalTexture();
    const faceBumpTex = createCoinFaceBumpTexture();

    const root = new THREE.Group();
    scene.add(root);

    // Outer anodized forest gimbal ring (Monthly Cycle)
    const outerGroup = new THREE.Group();
    root.add(outerGroup);

    const outerRingGeo = new THREE.TorusGeometry(1.42, 0.042, 24, 96);
    const outerRingMat = new THREE.MeshStandardMaterial({
      color: '#18201c',
      metalness: 0.82,
      roughness: 0.26,
      roughnessMap: brushedTex,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerGroup.add(outerRing);

    // 4 cardinal brass collars on outer ring
    const collarGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.11, 20);
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c9975b',
      metalness: 0.9,
      roughness: 0.22,
      bumpMap: brushedTex,
      bumpScale: 0.006,
    });
    const collarPositions: [number, number, number, number][] = [
      [1.42, 0, 0, Math.PI / 2],
      [-1.42, 0, 0, Math.PI / 2],
      [0, 1.42, 0, 0],
      [0, -1.42, 0, 0],
    ];
    collarPositions.forEach(([x, y, z, rz]) => {
      const c = new THREE.Mesh(collarGeo, brassMat);
      c.position.set(x, y, z);
      c.rotation.z = rz;
      outerGroup.add(c);
    });

    // Inner gimbal ring (Adaptive Rollover)
    const innerGroup = new THREE.Group();
    outerGroup.add(innerGroup);

    const innerRingGeo = new THREE.TorusGeometry(1.14, 0.045, 24, 96);
    const innerRingMat = new THREE.MeshStandardMaterial({
      color: '#2d7a61',
      metalness: 0.78,
      roughness: 0.22,
      roughnessMap: brushedTex,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerGroup.add(innerRing);

    // Pivot pins connecting outer -> inner along Y axis
    const pinGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.28, 16);
    const pinTop = new THREE.Mesh(pinGeo, brassMat);
    pinTop.position.set(0, 1.28, 0);
    const pinBottom = new THREE.Mesh(pinGeo, brassMat);
    pinBottom.position.set(0, -1.28, 0);
    outerGroup.add(pinTop, pinBottom);

    // Pivot pins connecting inner -> coin along X axis
    const pinLeft = new THREE.Mesh(pinGeo, brassMat);
    pinLeft.rotation.z = Math.PI / 2;
    pinLeft.position.set(-0.98, 0, 0);
    const pinRight = new THREE.Mesh(pinGeo, brassMat);
    pinRight.rotation.z = Math.PI / 2;
    pinRight.position.set(0.98, 0, 0);
    innerGroup.add(pinLeft, pinRight);

    // Lathed stepped brass coin core
    const coinGroup = new THREE.Group();
    innerGroup.add(coinGroup);

    const profile = [
      new THREE.Vector2(0.0, -0.085),
      new THREE.Vector2(0.68, -0.085),
      new THREE.Vector2(0.73, -0.115),
      new THREE.Vector2(0.83, -0.115),
      new THREE.Vector2(0.87, -0.075),
      new THREE.Vector2(0.87, 0.075),
      new THREE.Vector2(0.83, 0.115),
      new THREE.Vector2(0.73, 0.115),
      new THREE.Vector2(0.68, 0.085),
      new THREE.Vector2(0.0, 0.085),
    ];
    const coinLatheGeo = new THREE.LatheGeometry(profile, 64);
    coinLatheGeo.rotateX(Math.PI / 2);
    const coinMesh = new THREE.Mesh(coinLatheGeo, brassMat);
    coinGroup.add(coinMesh);

    // Engraved front & back medallion faces
    const faceGeo = new THREE.CircleGeometry(0.67, 64);
    const faceMat = new THREE.MeshStandardMaterial({
      color: '#cfa066',
      metalness: 0.9,
      roughness: 0.24,
      bumpMap: faceBumpTex,
      bumpScale: 0.032,
    });
    const frontFace = new THREE.Mesh(faceGeo, faceMat);
    frontFace.position.z = 0.086;
    const backFace = new THREE.Mesh(faceGeo, faceMat);
    backFace.rotation.y = Math.PI;
    backFace.position.z = -0.086;
    coinGroup.add(frontFace, backFace);

    // Satin cream bezel accent rings
    const accentRingGeo = new THREE.TorusGeometry(0.74, 0.018, 14, 64);
    const accentRingMat = new THREE.MeshStandardMaterial({
      color: '#f6f5f0',
      metalness: 0.45,
      roughness: 0.25,
    });
    const accentFront = new THREE.Mesh(accentRingGeo, accentRingMat);
    accentFront.position.z = 0.112;
    const accentBack = new THREE.Mesh(accentRingGeo, accentRingMat);
    accentBack.position.z = -0.112;
    coinGroup.add(accentFront, accentBack);

    // 24 knurled rim ticks around coin perimeter
    const tickGeo = new THREE.BoxGeometry(0.028, 0.028, 0.13);
    const ticks = new THREE.InstancedMesh(tickGeo, outerRingMat, 24);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      dummy.position.set(Math.cos(angle) * 0.87, Math.sin(angle) * 0.87, 0);
      dummy.rotation.set(0, 0, angle);
      dummy.updateMatrix();
      ticks.setMatrixAt(i, dummy.matrix);
    }
    ticks.instanceMatrix.needsUpdate = true;
    coinGroup.add(ticks);

    outerGroup.rotation.set(0.22, -0.3, 0.12);
    innerGroup.rotation.set(0.42, 0.2, 0);

    let spinImpulse = 0;

    return {
      onClick: () => {
        spinImpulse += 7.5;
      },
      onFrame: (dt, elapsed, pointer, hovered) => {
        spinImpulse = Math.max(0, spinImpulse - dt * 6.5);
        const speedMult = hovered ? 1.45 : 1.0;

        outerGroup.rotation.y = THREE.MathUtils.lerp(
          outerGroup.rotation.y,
          -0.3 + pointer.x * 0.5 + Math.sin(elapsed * 0.45) * 0.16,
          Math.min(dt * 5 + 0.05, 1)
        );
        outerGroup.rotation.x = THREE.MathUtils.lerp(
          outerGroup.rotation.x,
          0.22 - pointer.y * 0.35 + Math.cos(elapsed * 0.55) * 0.08,
          Math.min(dt * 5 + 0.05, 1)
        );

        innerGroup.rotation.y += dt * (0.42 * speedMult + spinImpulse * 0.35);
        innerGroup.rotation.x = 0.42 + Math.sin(elapsed * 0.8) * 0.18;

        coinGroup.rotation.y += dt * (0.85 * speedMult + spinImpulse);
      },
      dispose: () => {
        shadowGeo.dispose();
        shadowMat.dispose();
        shadowTex.dispose();
        brushedTex.dispose();
        faceBumpTex.dispose();
        outerRingGeo.dispose();
        outerRingMat.dispose();
        collarGeo.dispose();
        brassMat.dispose();
        innerRingGeo.dispose();
        innerRingMat.dispose();
        pinGeo.dispose();
        coinLatheGeo.dispose();
        faceGeo.dispose();
        faceMat.dispose();
        accentRingGeo.dispose();
        accentRingMat.dispose();
        tickGeo.dispose();
      },
    };
  });

  return (
    <div
      ref={hostRef}
      title="Click to spin 3D Allowance Chronometer"
      aria-label="Interactive 3D PocketPal brass allowance coin inside dual anodized gimbal rings"
      className="h-48 w-full cursor-pointer overflow-hidden sm:h-56"
    />
  );
}

/** 3D Artifact 2: Architectural Data Plinth & Beveled Category Columns */
export function CategoryChart3D() {
  const hostRef = useThreeHost((scene) => {
    const key = new THREE.DirectionalLight(0xfff9ee, 1.7);
    key.position.set(4, 6, 4);
    const fill = new THREE.DirectionalLight(0x52b792, 0.85);
    fill.position.set(-4, 2, 3);
    scene.add(key, fill);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(3.6, 2.2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -1.25;
    scene.add(shadow);

    const gridTex = createPlinthGridTexture();

    const group = new THREE.Group();
    group.rotation.set(0.36, -0.52, 0);
    group.position.y = -0.1;
    scene.add(group);

    // Two-tier chamfered plinth
    const lowerBaseGeo = new RoundedBoxGeometry(2.65, 0.16, 1.95, 4, 0.05);
    const lowerBaseMat = new THREE.MeshStandardMaterial({
      color: '#171e1a',
      roughness: 0.48,
      metalness: 0.35,
    });
    const lowerBase = new THREE.Mesh(lowerBaseGeo, lowerBaseMat);
    lowerBase.position.y = -0.96;
    group.add(lowerBase);

    const upperDeckGeo = new RoundedBoxGeometry(2.38, 0.08, 1.68, 4, 0.03);
    const upperDeckMat = new THREE.MeshStandardMaterial({
      color: '#202b25',
      roughness: 0.36,
      metalness: 0.45,
    });
    const upperDeck = new THREE.Mesh(upperDeckGeo, upperDeckMat);
    upperDeck.position.y = -0.84;
    group.add(upperDeck);

    // Etched calibration grid on top deck
    const gridPlaneGeo = new THREE.PlaneGeometry(2.22, 1.54);
    const gridPlaneMat = new THREE.MeshBasicMaterial({
      map: gridTex,
      transparent: true,
      depthWrite: false,
    });
    const gridPlane = new THREE.Mesh(gridPlaneGeo, gridPlaneMat);
    gridPlane.rotation.x = -Math.PI / 2;
    gridPlane.position.y = -0.798;
    group.add(gridPlane);

    // 4 brass leveling feet
    const footGeo = new THREE.CylinderGeometry(0.07, 0.085, 0.07, 16);
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c9975b',
      metalness: 0.88,
      roughness: 0.24,
    });
    const footOffsets: [number, number][] = [
      [-1.08, -0.74],
      [1.08, -0.74],
      [-1.08, 0.74],
      [1.08, 0.74],
    ];
    footOffsets.forEach(([fx, fz]) => {
      const foot = new THREE.Mesh(footGeo, brassMat);
      foot.position.set(fx, -1.07, fz);
      group.add(foot);
    });

    const specs = [
      { x: -0.72, z: 0.26, h: 1.05, color: '#52b792' },
      { x: -0.22, z: -0.28, h: 1.58, color: '#1b4d41' },
      { x: 0.26, z: 0.24, h: 1.32, color: '#c9975b' },
      { x: 0.74, z: -0.22, h: 0.84, color: '#9e4d2b' },
    ];

    const collarGeo = new RoundedBoxGeometry(0.4, 0.055, 0.4, 3, 0.015);
    const barGeo = new RoundedBoxGeometry(0.34, 1, 0.34, 5, 0.048);
    const capGeo = new RoundedBoxGeometry(0.35, 0.065, 0.35, 3, 0.02);
    const capMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transmission: 0.65,
      opacity: 1,
      transparent: true,
      roughness: 0.12,
      ior: 1.46,
      thickness: 0.25,
    });

    const barMats: THREE.MeshPhysicalMaterial[] = [];
    const bars: {
      mesh: THREE.Mesh;
      cap: THREE.Mesh;
      baseH: number;
      phase: number;
      idx: number;
    }[] = [];

    specs.forEach((s, idx) => {
      const collar = new THREE.Mesh(collarGeo, brassMat);
      collar.position.set(s.x, -0.77, s.z);
      group.add(collar);

      const mat = new THREE.MeshPhysicalMaterial({
        color: s.color,
        roughness: 0.26,
        metalness: 0.18,
        clearcoat: 0.45,
        clearcoatRoughness: 0.18,
      });
      barMats.push(mat);

      const mesh = new THREE.Mesh(barGeo, mat);
      mesh.scale.y = s.h;
      mesh.position.set(s.x, -0.74 + s.h * 0.5, s.z);
      group.add(mesh);

      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(s.x, -0.74 + s.h + 0.08, s.z);
      group.add(cap);

      bars.push({ mesh, cap, baseH: s.h, phase: idx * 1.15, idx });
    });

    let waveSweep = 0;

    return {
      onClick: () => {
        waveSweep = 1;
      },
      onFrame: (dt, elapsed, pointer, hovered) => {
        waveSweep = Math.max(0, waveSweep - dt * 1.45);
        const targetY = -0.52 + pointer.x * 0.58 + (hovered ? 0.16 : 0);
        const targetX = 0.36 - pointer.y * 0.24;
        group.rotation.y = THREE.MathUtils.lerp(
          group.rotation.y,
          targetY,
          Math.min(dt * 6 + 0.06, 1)
        );
        group.rotation.x = THREE.MathUtils.lerp(
          group.rotation.x,
          targetX,
          Math.min(dt * 6 + 0.06, 1)
        );

        for (const b of bars) {
          const sweepBoost =
            waveSweep > 0
              ? Math.sin(Math.max(0, 1 - waveSweep - b.idx * 0.14) * Math.PI) * 0.34
              : 0;
          const wave =
            Math.sin(elapsed * 2.0 + b.phase) * (hovered ? 0.14 : 0.065) +
            Math.max(0, sweepBoost);
          const h = Math.max(0.4, b.baseH + wave);
          b.mesh.scale.y = h;
          b.mesh.position.y = -0.74 + h * 0.5;
          b.cap.position.y = -0.74 + h + (hovered ? 0.11 : 0.075);
        }
      },
      dispose: () => {
        shadowGeo.dispose();
        shadowMat.dispose();
        shadowTex.dispose();
        gridTex.dispose();
        lowerBaseGeo.dispose();
        lowerBaseMat.dispose();
        upperDeckGeo.dispose();
        upperDeckMat.dispose();
        gridPlaneGeo.dispose();
        gridPlaneMat.dispose();
        footGeo.dispose();
        brassMat.dispose();
        collarGeo.dispose();
        barGeo.dispose();
        capGeo.dispose();
        capMat.dispose();
        barMats.forEach((m) => m.dispose());
      },
    };
  });

  return (
    <div
      ref={hostRef}
      title="Hover or click to animate 3D spending columns"
      aria-label="Interactive 3D PocketPal architectural category spending bar sculpture"
      className="h-48 w-full cursor-pointer overflow-hidden sm:h-56"
    />
  );
}

/** 3D Artifact 3: Armored Obsidian Core & Machined Titanium SQLite Vault */
export function SqliteVault3D() {
  const hostRef = useThreeHost((scene) => {
    const key = new THREE.DirectionalLight(0x52b792, 1.9);
    key.position.set(4, 5, 4);
    const warm = new THREE.DirectionalLight(0xc9975b, 1.35);
    warm.position.set(-4, -2.5, 3);
    scene.add(key, warm);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(3.2, 1.3);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -1.62;
    scene.add(shadow);

    const root = new THREE.Group();
    scene.add(root);

    // Inner luminous data seed
    const seedGeo = new THREE.OctahedronGeometry(0.42, 0);
    const seedMat = new THREE.MeshStandardMaterial({
      color: '#52b792',
      emissive: '#359b75',
      emissiveIntensity: 0.7,
      roughness: 0.2,
      metalness: 0.3,
    });
    const seed = new THREE.Mesh(seedGeo, seedMat);
    root.add(seed);

    // Faceted obsidian-emerald crystal shell
    const coreGroup = new THREE.Group();
    root.add(coreGroup);

    const coreGeo = new THREE.IcosahedronGeometry(0.84, 0);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: '#12332a',
      roughness: 0.12,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      flatShading: true,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    coreGroup.add(core);

    const coreBandGeo = new THREE.TorusGeometry(0.86, 0.024, 16, 64);
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c9975b',
      metalness: 0.9,
      roughness: 0.22,
    });
    const coreBand = new THREE.Mesh(coreBandGeo, brassMat);
    coreBand.rotation.x = Math.PI / 2;
    coreGroup.add(coreBand);

    // True 3D machined titanium icosahedral cage (cylindrical struts + brass vertex nodes)
    const cageGroup = new THREE.Group();
    root.add(cageGroup);

    const refIco = new THREE.IcosahedronGeometry(1.24, 0);
    const posAttr = refIco.getAttribute('position');
    const uniqueVerts: THREE.Vector3[] = [];
    const vertIndexMap = new Map<string, number>();

    const keyFor = (v: THREE.Vector3) =>
      `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;

    const getVertIdx = (v: THREE.Vector3) => {
      const k = keyFor(v);
      const existing = vertIndexMap.get(k);
      if (existing !== undefined) return existing;
      const idx = uniqueVerts.length;
      uniqueVerts.push(v.clone());
      vertIndexMap.set(k, idx);
      return idx;
    };

    const edgeSet = new Set<string>();
    const edges: [number, number][] = [];
    for (let i = 0; i < posAttr.count; i += 3) {
      const a = getVertIdx(new THREE.Vector3().fromBufferAttribute(posAttr, i));
      const b = getVertIdx(new THREE.Vector3().fromBufferAttribute(posAttr, i + 1));
      const c = getVertIdx(new THREE.Vector3().fromBufferAttribute(posAttr, i + 2));
      const pairs: [number, number][] = [
        [a, b],
        [b, c],
        [c, a],
      ];
      for (const [u, v] of pairs) {
        const min = Math.min(u, v);
        const max = Math.max(u, v);
        const ek = `${min}-${max}`;
        if (!edgeSet.has(ek)) {
          edgeSet.add(ek);
          edges.push([min, max]);
        }
      }
    }
    refIco.dispose();

    const strutMat = new THREE.MeshStandardMaterial({
      color: '#52b792',
      metalness: 0.8,
      roughness: 0.24,
    });
    const sampleDist = uniqueVerts[edges[0][0]].distanceTo(uniqueVerts[edges[0][1]]);
    const strutGeo = new THREE.CylinderGeometry(0.022, 0.022, sampleDist, 10);
    const up = new THREE.Vector3(0, 1, 0);

    edges.forEach(([u, v]) => {
      const p1 = uniqueVerts[u];
      const p2 = uniqueVerts[v];
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      const dir = new THREE.Vector3().subVectors(p2, p1).normalize();
      const strut = new THREE.Mesh(strutGeo, strutMat);
      strut.position.copy(mid);
      strut.quaternion.setFromUnitVectors(up, dir);
      cageGroup.add(strut);
    });

    const nodeGeo = new THREE.IcosahedronGeometry(0.052, 1);
    uniqueVerts.forEach((v) => {
      const node = new THREE.Mesh(nodeGeo, brassMat);
      node.position.copy(v);
      cageGroup.add(node);
    });

    // Outer orbital security lock ring
    const lockRingGeo = new THREE.TorusGeometry(1.5, 0.022, 16, 80);
    const lockRingMat = new THREE.MeshStandardMaterial({
      color: '#18201c',
      metalness: 0.85,
      roughness: 0.26,
    });
    const lockRing = new THREE.Mesh(lockRingGeo, lockRingMat);
    lockRing.rotation.set(0.62, 0.28, 0);
    root.add(lockRing);

    let boost = 0;

    return {
      onClick: () => {
        boost += 6;
      },
      onFrame: (dt, elapsed, pointer, hovered) => {
        boost = Math.max(0, boost - dt * 6.5);
        const speed = hovered ? 0.95 : 0.36;

        seed.rotation.y -= dt * (speed * 1.4 + boost);
        seed.rotation.x += dt * 0.45;

        coreGroup.rotation.y += dt * (speed + boost);
        coreGroup.rotation.x = Math.sin(elapsed * 0.7) * 0.24 - pointer.y * 0.32;

        cageGroup.rotation.y -= dt * (speed * 0.65 + boost * 0.45);
        cageGroup.rotation.z += dt * 0.18;

        lockRing.rotation.z += dt * (0.28 + boost * 0.2);

        root.rotation.y = THREE.MathUtils.lerp(
          root.rotation.y,
          pointer.x * 0.42,
          Math.min(dt * 5 + 0.05, 1)
        );
      },
      dispose: () => {
        shadowGeo.dispose();
        shadowMat.dispose();
        shadowTex.dispose();
        seedGeo.dispose();
        seedMat.dispose();
        coreGeo.dispose();
        coreMat.dispose();
        coreBandGeo.dispose();
        brassMat.dispose();
        strutGeo.dispose();
        strutMat.dispose();
        nodeGeo.dispose();
        lockRingGeo.dispose();
        lockRingMat.dispose();
      },
    };
  });

  return (
    <div
      ref={hostRef}
      title="Click to spin 3D SQLite Vault"
      aria-label="Interactive 3D PocketPal on-device SQLite obsidian crystal vault in machined titanium cage"
      className="h-48 w-full cursor-pointer overflow-hidden sm:h-56"
    />
  );
}
