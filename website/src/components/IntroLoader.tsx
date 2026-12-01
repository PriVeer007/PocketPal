import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import * as THREE from 'three';
import { LINKS } from '../data/content';

const STREAK_COUNT = 400;
const TILE_COUNT = 40;
const WRAP_Z = 200;
const RESET_Z_MIN = -320;
const RESET_Z_MAX = -220;

const PALETTE = [
  new THREE.Color('#52b792'), // PocketPal mint
  new THREE.Color('#1b4d41'), // Forest green
  new THREE.Color('#86efac'), // Luminous emerald
  new THREE.Color('#c9975b'), // PocketPal ochre coin
];

export function IntroLoader({ onComplete }: { onComplete?: () => void }) {
  const prefersReduced = useReducedMotion() ?? false;
  const hostRef = useRef<HTMLDivElement>(null);
  const [percent, setPercent] = useState(prefersReduced ? 100 : 0);
  const [done, setDone] = useState(Boolean(prefersReduced));

  useEffect(() => {
    if (prefersReduced) {
      onComplete?.();
      return;
    }

    const container = hostRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x111613, 0.0085);

    const camera = new THREE.PerspectiveCamera(
      72,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      450
    );
    camera.position.z = 10;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      container.appendChild(renderer.domElement);
    } catch {
      renderer = null;
    }

    // 400 colored additive line segments
    const positions = new Float32Array(STREAK_COUNT * 6);
    const colors = new Float32Array(STREAK_COUNT * 6);
    const streakLengths = new Float32Array(STREAK_COUNT);

    const resetStreak = (i: number, initial: boolean) => {
      const angle = Math.random() * Math.PI * 2;
      const radius = 6 + Math.random() * 68;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      const z = initial
        ? RESET_Z_MIN + Math.random() * (WRAP_Z - RESET_Z_MIN)
        : RESET_Z_MIN + Math.random() * (RESET_Z_MAX - RESET_Z_MIN);
      const len = 8 + Math.random() * 22;
      streakLengths[i] = len;

      positions[i * 6 + 0] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x;
      positions[i * 6 + 4] = y;
      positions[i * 6 + 5] = z - len;

      const c = PALETTE[i % PALETTE.length];
      colors[i * 6 + 0] = c.r;
      colors[i * 6 + 1] = c.g;
      colors[i * 6 + 2] = c.b;
      colors[i * 6 + 3] = c.r * 0.25;
      colors[i * 6 + 4] = c.g * 0.25;
      colors[i * 6 + 5] = c.b * 0.25;
    };

    for (let i = 0; i < STREAK_COUNT; i++) {
      resetStreak(i, true);
    }

    const streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    streakGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const streakMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const streaks = new THREE.LineSegments(streakGeo, streakMat);
    scene.add(streaks);

    // 40 luminous plane tiles
    const tileGeo = new THREE.PlaneGeometry(2.6, 3.6);
    const tileMaterials: THREE.MeshBasicMaterial[] = [];
    const tiles: THREE.Mesh[] = [];

    for (let i = 0; i < TILE_COUNT; i++) {
      const c = PALETTE[i % PALETTE.length];
      const mat = new THREE.MeshBasicMaterial({
        color: c,
        transparent: true,
        opacity: 0.14 + Math.random() * 0.18,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      tileMaterials.push(mat);

      const tile = new THREE.Mesh(tileGeo, mat);
      const angle = Math.random() * Math.PI * 2;
      const radius = 10 + Math.random() * 58;
      tile.position.set(
        Math.cos(angle) * radius,
        Math.sin(angle) * radius,
        RESET_Z_MIN + Math.random() * (WRAP_Z - RESET_Z_MIN)
      );
      tile.rotation.set(
        (Math.random() - 0.5) * 0.5,
        (Math.random() - 0.5) * 0.5,
        Math.random() * Math.PI
      );
      tiles.push(tile);
      scene.add(tile);
    }

    const resizeObserver = new ResizeObserver(() => {
      if (!container || !renderer) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const start = performance.now();
    const duration = 2800;
    let rafId = 0;
    let lastTime = start;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      // Smooth ease-in-out curve so the progress & warp feel deliberate
      const easedT = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      setPercent(Math.round(easedT * 100));

      if (!document.hidden && renderer) {
        const speed = (1.75 + easedT * 1.95) * (dt * 60);
        const posAttr = streakGeo.getAttribute('position') as THREE.BufferAttribute;

        for (let i = 0; i < STREAK_COUNT; i++) {
          positions[i * 6 + 2] += speed;
          positions[i * 6 + 5] += speed;
          if (positions[i * 6 + 2] > WRAP_Z) {
            resetStreak(i, false);
          }
        }
        posAttr.needsUpdate = true;

        for (let i = 0; i < TILE_COUNT; i++) {
          const tile = tiles[i];
          tile.position.z += speed;
          tile.rotation.z += 0.008 * (dt * 60);
          if (tile.position.z > WRAP_Z) {
            tile.position.z = RESET_Z_MIN + Math.random() * (RESET_Z_MAX - RESET_Z_MIN);
          }
        }

        renderer.render(scene, camera);
      }

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        window.setTimeout(() => {
          setDone(true);
          onComplete?.();
        }, 260);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      streakGeo.dispose();
      streakMat.dispose();
      tileGeo.dispose();
      for (const m of tileMaterials) {
        m.dispose();
      }
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      }
    };
  }, [prefersReduced, onComplete]);

  return (
    <AnimatePresence>
      {!done && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            scale: 1.04,
            transition: { duration: 0.65, ease: [0.22, 1, 0.36, 1] },
          }}
          className="fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden bg-forest-deep text-[#eef3ee]"
        >
          {/* Full-screen Three.js Warp Field */}
          <div ref={hostRef} className="absolute inset-0 h-full w-full overflow-hidden" />

          {/* Subtle top HUD */}
          <div className="relative z-10 flex items-center justify-between px-6 py-5 font-mono text-[11px] tracking-[0.16em] text-[#96a59c] uppercase sm:px-10 sm:py-6">
            <span>/POCKETPAL</span>
            <span>OFFLINE SQLITE</span>
            <span>{LINKS.version}</span>
          </div>

          {/* Centered Brand Mark & Wordmark */}
          <div className="relative z-10 mx-auto flex flex-col items-center px-4 text-center">
            <img
              src="./images/pocketpal-icon.png"
              alt=""
              width={56}
              height={56}
              className="h-14 w-14 rounded-2xl border border-mint/30 shadow-[0_0_40px_rgba(82,183,146,0.35)]"
            />
            <p className="mt-4 font-mono text-2xl font-bold tracking-[0.28em] text-[#eef3ee] sm:text-3xl">
              POCKETPAL
            </p>
            <p className="mt-2 font-mono text-[11px] tracking-[0.2em] text-mint uppercase">
              INITIALIZING LOCAL LEDGER
            </p>
          </div>

          {/* Bottom Progress */}
          <div className="relative z-10 mx-auto flex w-full max-w-sm items-center gap-3 px-6 pb-8 font-mono text-xs text-[#96a59c]">
            <div className="h-[2px] flex-1 overflow-hidden rounded-full bg-[#253229]">
              <div
                style={{ width: `${percent}%` }}
                className="h-full bg-mint transition-[width] duration-75"
              />
            </div>
            <span className="w-10 text-right tabular-nums text-[#eef3ee]">
              {percent}%
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
