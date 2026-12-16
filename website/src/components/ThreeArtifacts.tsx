import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

interface ThreeHostCallbacks {
  onFrame: (dt: number, elapsed: number, pointer: THREE.Vector2, hovered: boolean) => void;
  onClick?: () => void;
  dispose: () => void;
}

function useThreeHost(
  setup: (
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    renderer: THREE.WebGLRenderer,
    container: HTMLDivElement
  ) => ThreeHostCallbacks,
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
    camera.position.set(0, 0.25, 4.9);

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
    renderer.toneMappingExposure = 1.15;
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

function addStudioLighting(scene: THREE.Scene) {
  const hemi = new THREE.HemisphereLight('#f2f7f4', '#16382f', 0.85);
  scene.add(hemi);

  const key = new THREE.DirectionalLight('#fff6e9', 2.2);
  key.position.set(3.2, 4.5, 4.2);
  scene.add(key);

  const rim = new THREE.DirectionalLight('#52b792', 1.45);
  rim.position.set(-3.8, 1.8, -2.8);
  scene.add(rim);

  const bounce = new THREE.PointLight('#d8a75a', 0.8, 10);
  bounce.position.set(1.5, -2.5, 2.2);
  scene.add(bounce);
}

function createSoftShadowPlane(y = -1.32, scale = 2.4) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(13, 35, 29, 0.34)');
    grad.addColorStop(0.55, 'rgba(13, 35, 29, 0.12)');
    grad.addColorStop(1, 'rgba(13, 35, 29, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  const geo = new THREE.PlaneGeometry(scale, scale);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return {
    mesh,
    dispose: () => {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry?.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (!m) continue;
        for (const key of Object.keys(m)) {
          const val = (m as Record<string, unknown>)[key];
          if (val && typeof val === 'object' && 'isTexture' in val) {
            (val as THREE.Texture).dispose();
          }
        }
        m.dispose();
      }
    }
  });
}

function normalizeModel(model: THREE.Object3D, targetSize: number) {
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = targetSize / maxDim;
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
}

interface GlbArtifactProps {
  modelUrl: string;
  targetSize?: number;
  baseTilt?: [number, number, number];
  shadowY?: number;
  title: string;
  ariaLabel: string;
  onAnimateModel?: (
    model: THREE.Object3D,
    dt: number,
    elapsed: number,
    boost: number
  ) => void;
}

function GlbArtifact({
  modelUrl,
  targetSize = 2.45,
  baseTilt = [0.16, -0.25, 0],
  shadowY = -1.32,
  title,
  ariaLabel,
  onAnimateModel,
}: GlbArtifactProps) {
  const hostRef = useThreeHost((scene) => {
    addStudioLighting(scene);
    const shadow = createSoftShadowPlane(shadowY, 2.5);
    scene.add(shadow.mesh);

    const root = new THREE.Group();
    root.rotation.set(baseTilt[0], baseTilt[1], baseTilt[2]);
    scene.add(root);

    let loadedModel: THREE.Object3D | null = null;
    let disposed = false;
    let spinBoost = 0;

    const loader = new GLTFLoader();
    loader.load(
      modelUrl,
      (gltf) => {
        if (disposed) {
          disposeObject3D(gltf.scene);
          return;
        }
        normalizeModel(gltf.scene, targetSize);
        root.add(gltf.scene);
        loadedModel = gltf.scene;
      },
      undefined,
      () => {
        // Silent fallback if WebGL / asset load is interrupted
      }
    );

    return {
      onClick: () => {
        spinBoost = Math.min(spinBoost + 3.2, 6.0);
      },
      onFrame: (dt, elapsed, pointer, hovered) => {
        spinBoost = Math.max(0, spinBoost - dt * 2.4);
        const speed = hovered ? 0.55 : 0.28;

        if (loadedModel) {
          onAnimateModel?.(loadedModel, dt, elapsed, spinBoost);
        }

        root.position.y = Math.sin(elapsed * 1.45) * 0.055;
        root.rotation.y += dt * (speed + spinBoost * 0.7);
        root.rotation.x = THREE.MathUtils.lerp(
          root.rotation.x,
          baseTilt[0] - pointer.y * 0.28,
          Math.min(dt * 6 + 0.06, 1)
        );
        root.rotation.z = THREE.MathUtils.lerp(
          root.rotation.z,
          baseTilt[2] - pointer.x * 0.14,
          Math.min(dt * 6 + 0.06, 1)
        );
      },
      dispose: () => {
        disposed = true;
        if (loadedModel) disposeObject3D(loadedModel);
        shadow.dispose();
      },
    };
  }, 38);

  return (
    <div
      ref={hostRef}
      title={title}
      aria-label={ariaLabel}
      className="h-48 w-full cursor-pointer overflow-hidden sm:h-56"
    />
  );
}

/* ============================================================================
 * 1. CycleCoin3D — Blender-crafted Allowance Chronometer & Rollover Gyroscope
 * ============================================================================ */
export function CycleCoin3D() {
  return (
    <GlbArtifact
      modelUrl="./models/allowance-gyroscope.glb"
      targetSize={2.45}
      baseTilt={[0.2, -0.3, 0]}
      shadowY={-1.36}
      title="Click to spin 3D Allowance Gyroscope"
      ariaLabel="Interactive 3D PocketPal Allowance Gyroscope showing Monthly Cycle and Adaptive Rollover"
      onAnimateModel={(model, dt, elapsed, boost) => {
        const innerRing = model.getObjectByName('InnerRing');
        const coinCore = model.getObjectByName('CoinCore');
        if (innerRing) {
          innerRing.rotation.x += dt * (0.45 + boost * 0.35);
          innerRing.rotation.y += dt * 0.28;
        }
        if (coinCore) {
          coinCore.rotation.z = Math.sin(elapsed * 1.3) * 0.14;
        }
      }}
    />
  );
}

/* ============================================================================
 * 2. CategoryChart3D — Blender-crafted Spending Sculpture & Trend Arc
 * ============================================================================ */
export function CategoryChart3D() {
  return (
    <GlbArtifact
      modelUrl="./models/spending-sculpture.glb"
      targetSize={2.38}
      baseTilt={[0.26, -0.45, 0]}
      shadowY={-1.26}
      title="Click to pulse 3D Spending Sculpture"
      ariaLabel="Interactive 3D PocketPal Spending Bar Sculpture for Food, Transport, Study, and Social"
      onAnimateModel={(model, _dt, elapsed, boost) => {
        const trendArc = model.getObjectByName('TrendArc');
        if (trendArc) {
          trendArc.position.y = Math.sin(elapsed * 2.0) * 0.035 + boost * 0.015;
        }
        for (let i = 0; i < 4; i++) {
          const bar = model.getObjectByName(`Bar_${i}`);
          if (bar) {
            const pulse = 1 + Math.sin(elapsed * 1.8 + i * 0.9) * 0.03 + boost * 0.012;
            bar.scale.y = Math.max(0.2, bar.userData.baseScaleY ?? bar.scale.y);
            if (bar.userData.baseScaleY === undefined) {
              bar.userData.baseScaleY = bar.scale.y;
            }
            bar.scale.y = bar.userData.baseScaleY * pulse;
          }
        }
      }}
    />
  );
}

/* ============================================================================
 * 3. SqliteVault3D — Blender-crafted Armored SQLite Vault & Crystal Core
 * ============================================================================ */
export function SqliteVault3D() {
  return (
    <GlbArtifact
      modelUrl="./models/sqlite-vault.glb"
      targetSize={2.28}
      baseTilt={[0.22, -0.35, 0]}
      shadowY={-1.3}
      title="Click to spin 3D SQLite Vault"
      ariaLabel="Interactive 3D PocketPal on-device SQLite Vault with brass locking wheel"
      onAnimateModel={(model, dt, elapsed, boost) => {
        const wheel = model.getObjectByName('VaultWheel');
        const core = model.getObjectByName('VaultCore');
        if (wheel) {
          wheel.rotation.y += dt * (0.7 + boost * 0.9);
        }
        if (core) {
          core.rotation.y -= dt * 0.5;
          core.position.z = Math.sin(elapsed * 2.1) * 0.04;
        }
      }}
    />
  );
}
