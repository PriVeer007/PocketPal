import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

interface ThreeHostCallbacks {
  onFrame: (
    dt: number,
    elapsed: number,
    pointer: THREE.Vector2,
    hovered: boolean,
    isDragging: boolean
  ) => void;
  onDrag?: (dx: number, dy: number) => void;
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
    camera.position.set(0, 0.2, 4.75);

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
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;

    const { onFrame, onDrag, onClick, dispose } = setup(scene, camera, renderer, container);

    const pointer = new THREE.Vector2(0, 0);
    let hovered = false;
    let isDragging = false;
    let dragDistance = 0;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragDistance = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.domElement.setPointerCapture(e.pointerId);
      renderer.domElement.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        dragDistance += Math.hypot(dx, dy);
        onDrag?.(dx, dy);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore already released capture
      }
      renderer.domElement.style.cursor = hovered ? 'grab' : 'default';
      if (dragDistance < 6) {
        onClick?.();
      }
    };

    const onPointerEnter = () => {
      hovered = true;
      if (!isDragging) renderer.domElement.style.cursor = 'grab';
    };
    const onPointerLeave = () => {
      hovered = false;
      pointer.set(0, 0);
      if (!isDragging) renderer.domElement.style.cursor = 'default';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerenter', onPointerEnter);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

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

      onFrame(prefersReduced ? 0 : dt, prefersReduced ? 0 : now * 0.001, pointer, hovered, isDragging);
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerenter', onPointerEnter);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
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
  const hemi = new THREE.HemisphereLight('#f2f7f4', '#16382f', 0.9);
  scene.add(hemi);

  const key = new THREE.DirectionalLight('#fff6e9', 2.3);
  key.position.set(3.2, 4.5, 4.2);
  scene.add(key);

  const rim = new THREE.DirectionalLight('#52b792', 1.5);
  rim.position.set(-3.8, 1.8, -2.8);
  scene.add(rim);

  const bounce = new THREE.PointLight('#d8a75a', 0.85, 10);
  bounce.position.set(1.5, -2.5, 2.2);
  scene.add(bounce);
}

function createSoftShadowPlane(y = -1.3, scale = 2.45) {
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
  model.updateMatrixWorld(true);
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

/**
 * Un-nests GLB children that were exported with baked world-space transforms
 * while parented to a rotated/translated node, placing all parts cleanly under
 * a shared pivot at `pivotPos` (relative to the model origin).
 */
function buildCleanPivot(
  model: THREE.Object3D,
  parentNode: THREE.Object3D,
  pivotPos: THREE.Vector3
) {
  const pivot = new THREE.Group();
  pivot.position.copy(pivotPos);

  const parts = [parentNode, ...parentNode.children];
  for (const part of parts) {
    // Keep each part's authored local TRS (which was stored in model/world space)
    // and shift only by -pivotPos so the pivot sits cleanly at the rotation axle.
    part.position.sub(pivotPos);
    pivot.add(part);
  }
  model.add(pivot);
  return pivot;
}

interface GlbArtifactProps {
  modelUrl: string;
  targetSize?: number;
  baseTilt?: [number, number, number];
  shadowY?: number;
  autoSpinSpeed?: number;
  title: string;
  ariaLabel: string;
  onPrepareModel?: (model: THREE.Object3D) => Record<string, THREE.Object3D>;
  onAnimateModel?: (
    refs: Record<string, THREE.Object3D>,
    dt: number,
    elapsed: number,
    boost: number
  ) => void;
}

function GlbArtifact({
  modelUrl,
  targetSize = 2.4,
  baseTilt = [0.16, -0.28, 0],
  shadowY = -1.32,
  autoSpinSpeed = 0.25,
  title,
  ariaLabel,
  onPrepareModel,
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
    let modelRefs: Record<string, THREE.Object3D> = {};
    let disposed = false;
    let spinBoost = 0;
    let dragVelY = 0;
    let targetRotX = baseTilt[0];
    let targetRotY = baseTilt[1];

    const loader = new GLTFLoader();
    loader.load(
      modelUrl,
      (gltf) => {
        if (disposed) {
          disposeObject3D(gltf.scene);
          return;
        }
        if (onPrepareModel) {
          modelRefs = onPrepareModel(gltf.scene);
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
      onDrag: (dx, dy) => {
        dragVelY = dx * 0.012;
        targetRotY += dx * 0.012;
        targetRotX = THREE.MathUtils.clamp(targetRotX + dy * 0.008, -0.65, 0.75);
      },
      onClick: () => {
        spinBoost = Math.min(spinBoost + 3.2, 6.0);
      },
      onFrame: (dt, elapsed, pointer, hovered, isDragging) => {
        spinBoost = Math.max(0, spinBoost - dt * 2.4);

        if (loadedModel) {
          onAnimateModel?.(modelRefs, dt, elapsed, spinBoost);
        }

        root.position.y = Math.sin(elapsed * 1.45) * 0.05;

        if (!isDragging) {
          targetRotY += dt * ((hovered ? autoSpinSpeed * 1.6 : autoSpinSpeed) + spinBoost * 0.65) + dragVelY;
          dragVelY *= 0.92;
          targetRotX = THREE.MathUtils.lerp(
            targetRotX,
            baseTilt[0] - pointer.y * 0.22,
            Math.min(dt * 5 + 0.06, 1)
          );
        }

        root.rotation.y = THREE.MathUtils.lerp(root.rotation.y, targetRotY, Math.min(dt * 8 + 0.12, 1));
        root.rotation.x = THREE.MathUtils.lerp(root.rotation.x, targetRotX, Math.min(dt * 8 + 0.12, 1));
        root.rotation.z = THREE.MathUtils.lerp(
          root.rotation.z,
          baseTilt[2] - (hovered ? pointer.x * 0.08 : 0),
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
      className="h-48 w-full overflow-hidden sm:h-56"
    />
  );
}

/* ============================================================================
 * 1. CycleCoin3D — Allowance Chronometer & Rollover Gyroscope
 *    Re-parents CoinCore & InnerRing children cleanly so dishes/emblems/pins
 *    sit flush without double-rotation from the GLB export.
 * ============================================================================ */
export function CycleCoin3D() {
  return (
    <GlbArtifact
      modelUrl="./models/allowance-gyroscope.glb"
      targetSize={2.45}
      baseTilt={[0.2, -0.25, 0]}
      shadowY={-1.36}
      autoSpinSpeed={0.22}
      title="Drag to orbit · Click to spin 3D Allowance Gyroscope"
      ariaLabel="Interactive 3D PocketPal Allowance Gyroscope showing Monthly Cycle and Adaptive Rollover"
      onPrepareModel={(model) => {
        const refs: Record<string, THREE.Object3D> = {};
        const coinCore = model.getObjectByName('CoinCore');
        const innerRing = model.getObjectByName('InnerRing');

        if (coinCore) {
          refs.coinPivot = buildCleanPivot(model, coinCore, new THREE.Vector3(0, 0, 0));
        }
        if (innerRing) {
          refs.innerPivot = buildCleanPivot(model, innerRing, new THREE.Vector3(0, 0, 0));
        }
        return refs;
      }}
      onAnimateModel={(refs, dt, elapsed, boost) => {
        if (refs.innerPivot) {
          refs.innerPivot.rotation.x += dt * (0.45 + boost * 0.35);
          refs.innerPivot.rotation.y += dt * 0.25;
        }
        if (refs.coinPivot) {
          refs.coinPivot.rotation.y += dt * (0.35 + boost * 0.45);
          refs.coinPivot.rotation.z = Math.sin(elapsed * 1.2) * 0.08;
        }
      }}
    />
  );
}

/* ============================================================================
 * 2. CategoryChart3D — Spending Sculpture & Trend Arc
 *    Detaches BarCap_i from Bar_i so each bar pulses vertically from its base
 *    with its cap riding flush on top without squashing.
 * ============================================================================ */
export function CategoryChart3D() {
  return (
    <GlbArtifact
      modelUrl="./models/spending-sculpture.glb"
      targetSize={2.35}
      baseTilt={[0.24, -0.42, 0]}
      shadowY={-1.24}
      autoSpinSpeed={0.18}
      title="Drag to orbit · Click to pulse 3D Spending Sculpture"
      ariaLabel="Interactive 3D PocketPal Spending Bar Sculpture for Food, Transport, Study, and Social"
      onPrepareModel={(model) => {
        const refs: Record<string, THREE.Object3D> = {};
        const trendArc = model.getObjectByName('TrendArc');
        if (trendArc) refs.trendArc = trendArc;

        for (let i = 0; i < 4; i++) {
          const bar = model.getObjectByName(`Bar_${i}`);
          const cap = model.getObjectByName(`BarCap_${i}`);
          if (bar) {
            const baseScaleY = bar.scale.y;
            const basePosY = bar.position.y;
            const bottomY = basePosY - baseScaleY * 0.5;
            bar.userData.baseScaleY = baseScaleY;
            bar.userData.bottomY = bottomY;
            refs[`bar_${i}`] = bar;
          }
          if (cap && bar) {
            model.add(cap);
            cap.userData.baseY = cap.position.y;
            cap.userData.baseTopOffset = cap.position.y - (bar.position.y + bar.scale.y * 0.5);
            refs[`cap_${i}`] = cap;
          }
        }
        return refs;
      }}
      onAnimateModel={(refs, _dt, elapsed, boost) => {
        if (refs.trendArc) {
          refs.trendArc.position.y = Math.sin(elapsed * 2.0) * 0.03 + boost * 0.012;
        }
        for (let i = 0; i < 4; i++) {
          const bar = refs[`bar_${i}`];
          const cap = refs[`cap_${i}`];
          if (!bar) continue;

          const baseScaleY = bar.userData.baseScaleY as number;
          const bottomY = bar.userData.bottomY as number;
          const pulse = 1 + Math.sin(elapsed * 1.9 + i * 0.9) * 0.06 + boost * 0.025;
          const newHeight = Math.max(0.2, baseScaleY * pulse);

          bar.scale.y = newHeight;
          bar.position.y = bottomY + newHeight * 0.5;

          if (cap) {
            const topY = bottomY + newHeight;
            cap.position.y = topY + (cap.userData.baseTopOffset as number);
          }
        }
      }}
    />
  );
}

/* ============================================================================
 * 3. SqliteVault3D — Armored SQLite Vault & Center-Axle Brass Locking Wheel
 *    Un-nests WheelHub & WheelSpoke_0..3 so they sit centered inside the brass
 *    wheel at (0, 0, 0.68), and spins the entire wheel strictly around its
 *    forward axle (local Z axis) so the handle never tumbles off the door.
 * ============================================================================ */
export function SqliteVault3D() {
  return (
    <GlbArtifact
      modelUrl="./models/sqlite-vault.glb"
      targetSize={2.28}
      baseTilt={[0.16, -0.32, 0]}
      shadowY={-1.3}
      autoSpinSpeed={0.14}
      title="Drag to orbit · Click to spin 3D SQLite Vault wheel"
      ariaLabel="Interactive 3D PocketPal on-device SQLite Vault with brass locking wheel"
      onPrepareModel={(model) => {
        const refs: Record<string, THREE.Object3D> = {};
        const wheel = model.getObjectByName('VaultWheel');
        const core = model.getObjectByName('VaultCore');

        if (wheel) {
          refs.wheelPivot = buildCleanPivot(
            model,
            wheel,
            new THREE.Vector3(wheel.position.x, wheel.position.y, wheel.position.z)
          );
        }
        if (core) {
          refs.core = core;
        }
        return refs;
      }}
      onAnimateModel={(refs, dt, elapsed, boost) => {
        if (refs.wheelPivot) {
          // Rotate cleanly around the vault door's forward axle (Z axis)
          refs.wheelPivot.rotation.z -= dt * (0.85 + boost * 1.15);
        }
        if (refs.core) {
          refs.core.rotation.z = Math.sin(elapsed * 1.4) * 0.12;
        }
      }}
    />
  );
}
