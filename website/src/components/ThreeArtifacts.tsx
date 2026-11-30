import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import * as THREE from 'three';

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
  fov = 40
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
    camera.position.set(0, 0, 4.8);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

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
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [fov, prefersReduced, setup]);

  return hostRef;
}

/** 3D Artifact 1: PocketPal Ochre Coin & Dual Gyroscopic Cycle Rings */
export function CycleCoin3D() {
  const hostRef = useThreeHost((scene) => {
    const ambient = new THREE.AmbientLight(0xffffff, 1.1);
    const key = new THREE.DirectionalLight(0xfffcf5, 2.0);
    key.position.set(3, 5, 4);
    const rim = new THREE.DirectionalLight(0x52b792, 1.1);
    rim.position.set(-4, -2, 3);
    scene.add(ambient, key, rim);

    const group = new THREE.Group();
    scene.add(group);

    const coinGeo = new THREE.CylinderGeometry(0.85, 0.85, 0.16, 48);
    const coinMat = new THREE.MeshStandardMaterial({
      color: '#c9975b',
      roughness: 0.24,
      metalness: 0.78,
    });
    const coin = new THREE.Mesh(coinGeo, coinMat);
    coin.rotation.x = Math.PI / 2;
    group.add(coin);

    const innerRingGeo = new THREE.TorusGeometry(0.52, 0.045, 16, 48);
    const innerRingMat = new THREE.MeshStandardMaterial({
      color: '#f6f5f0',
      roughness: 0.25,
      metalness: 0.5,
    });
    const innerFront = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerFront.position.z = 0.085;
    const innerBack = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerBack.position.z = -0.085;
    group.add(innerFront, innerBack);

    const orbit1Geo = new THREE.TorusGeometry(1.32, 0.032, 16, 64);
    const orbit1Mat = new THREE.MeshStandardMaterial({
      color: '#52b792',
      roughness: 0.28,
      metalness: 0.45,
    });
    const orbit1 = new THREE.Mesh(orbit1Geo, orbit1Mat);
    orbit1.rotation.set(0.65, 0.3, 0);
    group.add(orbit1);

    const orbit2Geo = new THREE.TorusGeometry(1.58, 0.024, 16, 64);
    const orbit2Mat = new THREE.MeshStandardMaterial({
      color: '#1b4d41',
      roughness: 0.3,
      metalness: 0.5,
    });
    const orbit2 = new THREE.Mesh(orbit2Geo, orbit2Mat);
    orbit2.rotation.set(-0.55, 0.45, 0.2);
    group.add(orbit2);

    let spinBoost = 0;

    return {
      onClick: () => {
        spinBoost += 6;
      },
      onFrame: (dt, elapsed, pointer, hovered) => {
        spinBoost = Math.max(0, spinBoost - dt * 8);
        group.rotation.y += dt * (hovered ? 1.4 : 0.55) + dt * spinBoost;
        group.rotation.x = THREE.MathUtils.lerp(
          group.rotation.x,
          -pointer.y * 0.35 + Math.sin(elapsed * 0.8) * 0.08,
          Math.min(dt * 6 + 0.08, 1)
        );
        orbit1.rotation.z += dt * 0.65;
        orbit2.rotation.x -= dt * 0.48;
      },
      dispose: () => {
        coinGeo.dispose();
        coinMat.dispose();
        innerRingGeo.dispose();
        innerRingMat.dispose();
        orbit1Geo.dispose();
        orbit1Mat.dispose();
        orbit2Geo.dispose();
        orbit2Mat.dispose();
      },
    };
  });

  return (
    <div
      ref={hostRef}
      title="Click to spin 3D Allowance Coin"
      aria-label="Interactive 3D PocketPal allowance coin and dual cycle rings"
      className="h-48 w-full cursor-pointer overflow-hidden sm:h-56"
    />
  );
}

/** 3D Artifact 2: Interactive 3D Category Spending Bar Cluster */
export function CategoryChart3D() {
  const hostRef = useThreeHost((scene) => {
    const ambient = new THREE.AmbientLight(0xffffff, 1.2);
    const key = new THREE.DirectionalLight(0xfffcf5, 1.9);
    key.position.set(4, 6, 4);
    const fill = new THREE.DirectionalLight(0x52b792, 0.9);
    fill.position.set(-3, 2, 3);
    scene.add(ambient, key, fill);

    const group = new THREE.Group();
    group.rotation.set(0.32, -0.45, 0);
    scene.add(group);

    const baseGeo = new THREE.CylinderGeometry(1.55, 1.65, 0.14, 40);
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#18201c',
      roughness: 0.45,
      metalness: 0.35,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -0.85;
    group.add(base);

    const specs = [
      { x: -0.9, z: 0.25, h: 1.0, color: '#52b792' },
      { x: -0.3, z: -0.35, h: 1.55, color: '#1b4d41' },
      { x: 0.32, z: 0.3, h: 1.25, color: '#c9975b' },
      { x: 0.92, z: -0.2, h: 0.78, color: '#9e4d2b' },
    ];

    const barGeo = new THREE.BoxGeometry(0.36, 1, 0.36);
    const barMats: THREE.MeshStandardMaterial[] = [];
    const bars: { mesh: THREE.Mesh; baseH: number; phase: number }[] = [];

    specs.forEach((s, idx) => {
      const mat = new THREE.MeshStandardMaterial({
        color: s.color,
        roughness: 0.28,
        metalness: 0.25,
      });
      barMats.push(mat);
      const mesh = new THREE.Mesh(barGeo, mat);
      mesh.scale.y = s.h;
      mesh.position.set(s.x, -0.78 + s.h * 0.5, s.z);
      group.add(mesh);
      bars.push({ mesh, baseH: s.h, phase: idx * 1.1 });
    });

    let pulse = 0;

    return {
      onClick: () => {
        pulse = 1;
      },
      onFrame: (dt, elapsed, pointer, hovered) => {
        pulse = Math.max(0, pulse - dt * 1.8);
        const targetY = -0.45 + pointer.x * 0.55 + (hovered ? 0.15 : 0);
        const targetX = 0.32 - pointer.y * 0.25;
        group.rotation.y = THREE.MathUtils.lerp(group.rotation.y, targetY, Math.min(dt * 6 + 0.06, 1));
        group.rotation.x = THREE.MathUtils.lerp(group.rotation.x, targetX, Math.min(dt * 6 + 0.06, 1));

        for (const b of bars) {
          const wave = Math.sin(elapsed * 2.1 + b.phase) * (hovered ? 0.18 : 0.08) + pulse * 0.25;
          const h = Math.max(0.35, b.baseH + wave);
          b.mesh.scale.y = h;
          b.mesh.position.y = -0.78 + h * 0.5;
        }
      },
      dispose: () => {
        baseGeo.dispose();
        baseMat.dispose();
        barGeo.dispose();
        barMats.forEach((m) => m.dispose());
      },
    };
  });

  return (
    <div
      ref={hostRef}
      title="Hover or click to animate 3D spending bars"
      aria-label="Interactive 3D PocketPal category spending bar sculpture"
      className="h-44 w-full cursor-pointer overflow-hidden sm:h-48"
    />
  );
}

/** 3D Artifact 3: On-Device SQLite Crystal Vault */
export function SqliteVault3D() {
  const hostRef = useThreeHost((scene) => {
    const ambient = new THREE.AmbientLight(0xffffff, 1.0);
    const key = new THREE.DirectionalLight(0x52b792, 2.2);
    key.position.set(4, 4, 4);
    const warm = new THREE.DirectionalLight(0xc9975b, 1.3);
    warm.position.set(-4, -3, 2);
    scene.add(ambient, key, warm);

    const group = new THREE.Group();
    scene.add(group);

    const coreGeo = new THREE.IcosahedronGeometry(0.95, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#1b4d41',
      roughness: 0.18,
      metalness: 0.65,
      flatShading: true,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(core);

    const cageGeo = new THREE.IcosahedronGeometry(1.32, 0);
    const cageMat = new THREE.MeshBasicMaterial({
      color: '#52b792',
      wireframe: true,
      transparent: true,
      opacity: 0.45,
    });
    const cage = new THREE.Mesh(cageGeo, cageMat);
    group.add(cage);

    let boost = 0;

    return {
      onClick: () => {
        boost += 5;
      },
      onFrame: (dt, elapsed, pointer, hovered) => {
        boost = Math.max(0, boost - dt * 7);
        const speed = hovered ? 1.1 : 0.4;
        core.rotation.y += dt * (speed + boost);
        core.rotation.x = Math.sin(elapsed * 0.7) * 0.25 - pointer.y * 0.35;
        cage.rotation.y -= dt * (speed * 0.7 + boost * 0.5);
        cage.rotation.z += dt * 0.22;
        group.rotation.y = THREE.MathUtils.lerp(group.rotation.y, pointer.x * 0.4, Math.min(dt * 5 + 0.05, 1));
      },
      dispose: () => {
        coreGeo.dispose();
        coreMat.dispose();
        cageGeo.dispose();
        cageMat.dispose();
      },
    };
  });

  return (
    <div
      ref={hostRef}
      title="Click to spin 3D SQLite Vault"
      aria-label="Interactive 3D PocketPal on-device SQLite crystal vault"
      className="h-44 w-full cursor-pointer overflow-hidden sm:h-48"
    />
  );
}
