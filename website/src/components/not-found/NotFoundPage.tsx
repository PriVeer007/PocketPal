import { Component, type ReactNode, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { useReducedMotion } from 'framer-motion';
import { Home, Search, Waves, X } from 'lucide-react';
import * as THREE from 'three';
import {
  BoidFishSchool,
  FloatingParticles,
  type RippleEvent,
  SeabedAndCaustics,
  SeabedCrab,
  SeaweedCluster,
  WATER_LEVEL,
  WaterSurface,
} from './WaterAndEnvironment';
import { FloatingDigits } from './FloatingDigits';

const SEARCH_TARGETS = [
  { label: 'PocketPal Home', href: '#top' },
  { label: "What's New in V1.6.12", href: '#whats-new' },
  { label: 'Adaptive Pacing Lab', href: '#pacing-lab' },
  { label: '3D Artifact Showcase', href: '#showcase' },
  { label: 'Android APK Install Guide', href: '#install' },
  { label: 'Frequently Asked Questions', href: '#faq' },
];

class CanvasErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function StirDecay({ stirRef }: { stirRef: React.MutableRefObject<number> }) {
  useFrame((_, delta) => {
    if (stirRef.current > 0) {
      stirRef.current = Math.max(0, stirRef.current - Math.min(delta, 0.05) * 0.55);
    }
  });
  return null;
}

function LivingOceanScene({
  stirRef,
  ripplesRef,
  shakeCount,
  onSplash,
  onGrabChange,
}: {
  stirRef: React.MutableRefObject<number>;
  ripplesRef: React.MutableRefObject<RippleEvent[]>;
  shakeCount: number;
  onSplash: (x: number, z: number, strength: number) => void;
  onGrabChange: (grabbing: boolean) => void;
}) {
  const clockRef = useRef(0);
  const lastMoveRippleRef = useRef(0);

  useFrame(({ clock }) => {
    clockRef.current = clock.getElapsedTime();
  });

  const handleWaterPointer = (x: number, z: number, strength: number) => {
    onSplash(x, z, strength);
  };

  return (
    <>
      <color attach="background" args={['#071b20']} />
      <fog attach="fog" args={['#071b20', 6.5, 16.5]} />

      <ambientLight intensity={0.55} color="#b8efe4" />
      <directionalLight position={[4, 7, 4]} intensity={1.9} color="#fff7e8" castShadow />
      <directionalLight position={[-4, 2, -3]} intensity={0.85} color="#52b792" />

      {/* Zero-asset procedural studio environment reflections */}
      <Environment resolution={128}>
        <Lightformer
          form="rect"
          intensity={2.2}
          color="#d8f5ee"
          scale={[10, 4, 1]}
          position={[0, 6, 2]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="circle"
          intensity={1.6}
          color="#c9975b"
          scale={4}
          position={[5, 3, 4]}
        />
        <Lightformer
          form="rect"
          intensity={1.2}
          color="#246e5d"
          scale={[8, 4, 1]}
          position={[-5, 2, -2]}
          rotation={[0, Math.PI / 2, 0]}
        />
      </Environment>

      <StirDecay stirRef={stirRef} />
      <SeabedAndCaustics stirRef={stirRef} />
      <SeaweedCluster stirRef={stirRef} />
      <SeabedCrab />
      <BoidFishSchool stirRef={stirRef} />
      <FloatingParticles stirRef={stirRef} />

      <Suspense fallback={null}>
        <FloatingDigits
          stirRef={stirRef}
          shakeCount={shakeCount}
          onSplash={onSplash}
          onGrabChange={onGrabChange}
        />
      </Suspense>

      <WaterSurface ripplesRef={ripplesRef} stirRef={stirRef} />

      {/* Invisible water interaction plane for ripples on click/drag */}
      <mesh
        position={[0, WATER_LEVEL, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerDown={(e) => {
          handleWaterPointer(e.point.x, e.point.z, 1.05);
        }}
        onPointerMove={(e) => {
          if (e.buttons > 0 || clockRef.current - lastMoveRippleRef.current > 0.14) {
            lastMoveRippleRef.current = clockRef.current;
            handleWaterPointer(e.point.x, e.point.z, e.buttons > 0 ? 0.85 : 0.35);
          }
        }}
      >
        <planeGeometry args={[18, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </>
  );
}

function StaticMobileFallback() {
  return (
    <div
      aria-label="404 submerged illustration"
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_18%,#1b5b56_0%,#092429_55%,#041115_100%)]"
    >
      <svg
        viewBox="0 0 420 260"
        className="w-[88%] max-w-md opacity-90"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="waterBand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#52b792" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#071b20" stopOpacity="0.85" />
          </linearGradient>
        </defs>
        <path
          d="M0 105 Q 70 88, 140 105 T 280 105 T 420 105 L 420 260 L 0 260 Z"
          fill="url(#waterBand)"
        />
        <text
          x="105"
          y="165"
          fill="#52b792"
          fontSize="96"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, sans-serif"
          transform="rotate(-10 105 165)"
        >
          4
        </text>
        <text
          x="182"
          y="175"
          fill="#f6f5f0"
          fontSize="96"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, sans-serif"
          transform="rotate(6 182 175)"
        >
          0
        </text>
        <text
          x="260"
          y="168"
          fill="#c9975b"
          fontSize="96"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, sans-serif"
          transform="rotate(12 260 168)"
        >
          4
        </text>
        <path
          d="M0 120 Q 105 104, 210 120 T 420 120"
          fill="none"
          stroke="#86efac"
          strokeWidth="2.5"
          strokeOpacity="0.55"
        />
      </svg>
    </div>
  );
}

export function NotFoundPage({ onNavigate }: { onNavigate: (href: string) => void }) {
  const prefersReduced = useReducedMotion() ?? false;
  const [isMobile, setIsMobile] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [shakeCount, setShakeCount] = useState(0);
  const [isGrabbing, setIsGrabbing] = useState(false);

  const stirRef = useRef(0);
  const ripplesRef = useRef<RippleEvent[]>([]);
  const startTimeRef = useRef(performance.now());
  const lastShakeAtRef = useRef(0);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const addSplash = useCallback((x: number, z: number, strength = 1) => {
    const elapsed = (performance.now() - startTimeRef.current) / 1000;
    ripplesRef.current = [
      { x, z, time: elapsed, strength },
      ...ripplesRef.current.slice(0, 5),
    ];
  }, []);

  const triggerShake = useCallback(() => {
    const now = performance.now();
    if (now - lastShakeAtRef.current < 320) return;
    lastShakeAtRef.current = now;

    stirRef.current = Math.min(1.6, stirRef.current + 1.05);
    setShakeCount((c) => c + 1);
    addSplash(-1.4, 0, 1.35);
    addSplash(1.4, -0.3, 1.25);
    addSplash(0, 0.4, 1.15);
  }, [addSplash]);

  // Detect browser window drag velocity (desktop)
  useEffect(() => {
    let lastX = window.screenX;
    let lastY = window.screenY;
    const id = window.setInterval(() => {
      const dx = window.screenX - lastX;
      const dy = window.screenY - lastY;
      lastX = window.screenX;
      lastY = window.screenY;
      const speed = Math.hypot(dx, dy);
      if (speed > 26) {
        triggerShake();
      }
    }, 45);
    return () => window.clearInterval(id);
  }, [triggerShake]);

  // Optional DeviceMotion shake detection
  useEffect(() => {
    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      const mag = Math.hypot(acc.x || 0, acc.y || 0, acc.z || 0);
      if (mag > 22) triggerShake();
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [triggerShake]);

  const filteredTargets = SEARCH_TARGETS.filter((t) =>
    t.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  const showStatic = isMobile || prefersReduced;

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#071b20] text-[#eef3ee] select-none">
      {/* Interactive 3D Canvas (Desktop) or Static Fallback (Mobile / Reduced Motion) */}
      <div className="absolute inset-0">
        {showStatic ? (
          <StaticMobileFallback />
        ) : (
          <CanvasErrorBoundary fallback={<StaticMobileFallback />}>
            <Canvas
              shadows
              dpr={[1, 2]}
              camera={{ position: [0, 1.55, 7.2], fov: 44 }}
              gl={{ antialias: true, powerPreference: 'high-performance' }}
              onCreated={({ gl }) => {
                gl.toneMapping = THREE.ACESFilmicToneMapping;
                gl.toneMappingExposure = 1.05;
                startTimeRef.current = performance.now();
              }}
            >
              <LivingOceanScene
                stirRef={stirRef}
                ripplesRef={ripplesRef}
                shakeCount={shakeCount}
                onSplash={addSplash}
                onGrabChange={setIsGrabbing}
              />
            </Canvas>
          </CanvasErrorBoundary>
        )}
      </div>

      {/* Editorial Copy Overlay */}
      <header className="pointer-events-none relative z-10 mx-auto flex max-w-2xl flex-col items-center px-6 pt-10 text-center sm:pt-12">
        <p className="font-mono text-xs font-semibold tracking-[0.14em] text-[#86efac] uppercase">
          Most 404 pages are a dead end.
        </p>
        <h1 className="mt-2.5 text-4xl font-bold tracking-[-0.03em] text-white drop-shadow-[0_4px_24px_rgba(4,17,21,0.75)] sm:text-6xl">
          This page sank
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-[#c6ded8] drop-shadow-[0_2px_12px_rgba(4,17,21,0.85)] sm:text-base">
          Give the window a shake to stir the water, or fish a digit out and toss it back in.
        </p>
        {!showStatic && (
          <span className="mt-3 rounded-full border border-white/15 bg-black/25 px-3 py-1 font-mono text-[11px] text-[#9ad8c6] backdrop-blur-md">
            {isGrabbing ? 'Release to toss digit' : 'Drag any digit · Click water for ripples'}
          </span>
        )}
      </header>

      {/* Liquid Glass Search Popover */}
      {searchOpen && (
        <div
          role="dialog"
          aria-label="Quick site search"
          style={{
            backdropFilter: 'blur(24px) saturate(180%)',
            WebkitBackdropFilter: 'blur(24px) saturate(180%)',
          }}
          className="fixed bottom-24 left-1/2 z-30 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-2xl border border-white/25 bg-white/12 p-3 shadow-[0_20px_50px_rgba(0,0,0,0.45)]"
        >
          <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/25 px-3 py-2">
            <Search className="h-4 w-4 text-[#86efac]" aria-hidden="true" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to a PocketPal section..."
              className="w-full bg-transparent text-sm text-white placeholder:text-white/55 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              aria-label="Close search"
              className="rounded-md p-1 text-white/70 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto">
            {filteredTargets.map((item) => (
              <li key={item.href}>
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    onNavigate(item.href);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium text-white/90 transition-colors hover:bg-white/15"
                >
                  <span>{item.label}</span>
                  <span className="font-mono text-[10px] text-[#86efac]">{item.href}</span>
                </button>
              </li>
            ))}
            {filteredTargets.length === 0 && (
              <li className="px-3 py-2 text-xs text-white/60">No matching sections.</li>
            )}
          </ul>
        </div>
      )}

      {/* Liquid Glass Bottom Dock */}
      <nav
        aria-label="404 recovery controls"
        style={{
          backdropFilter: 'blur(24px) saturate(180%)',
          WebkitBackdropFilter: 'blur(24px) saturate(180%)',
        }}
        className="fixed bottom-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/25 bg-white/12 p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.28)]"
      >
        <button
          type="button"
          onClick={() => onNavigate('#top')}
          className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/15 px-4 py-2 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] transition-all hover:bg-white/25 active:scale-95"
        >
          <Home className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => setSearchOpen((v) => !v)}
          aria-expanded={searchOpen}
          className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-all active:scale-95 ${
            searchOpen
              ? 'border-[#86efac]/50 bg-[#52b792]/30 text-white'
              : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
          }`}
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Search</span>
        </button>

        {!showStatic && (
          <button
            type="button"
            onClick={triggerShake}
            className="inline-flex items-center gap-2 rounded-full border border-[#86efac]/40 bg-[#52b792]/25 px-4 py-2 text-xs font-semibold text-[#d9fff3] shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] transition-all hover:bg-[#52b792]/40 active:scale-95"
          >
            <Waves className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Shake</span>
          </button>
        )}
      </nav>
    </div>
  );
}
