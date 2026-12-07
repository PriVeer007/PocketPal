import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Volume2, VolumeX } from 'lucide-react';
import { LINKS } from '../data/content';

export const INTRO_STORAGE_KEY = 'pocketpal_intro_seen';

export function shouldShowIntro(prefersReduced: boolean, forceReplay = false): boolean {
  if (prefersReduced) return false;
  if (forceReplay) return true;
  try {
    return window.sessionStorage.getItem(INTRO_STORAGE_KEY) !== '1';
  } catch {
    return true;
  }
}

interface IntroLoaderProps {
  forceReplay?: boolean;
  onComplete?: () => void;
}

export function IntroLoader({ forceReplay = false, onComplete }: IntroLoaderProps) {
  const prefersReduced = useReducedMotion() ?? false;
  const videoRef = useRef<HTMLVideoElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const hasFinishedRef = useRef(false);

  const [visible, setVisible] = useState<boolean>(() =>
    shouldShowIntro(prefersReduced, forceReplay)
  );
  const [videoReady, setVideoReady] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const finishIntro = useCallback(() => {
    if (hasFinishedRef.current) return;
    hasFinishedRef.current = true;

    const vid = videoRef.current;
    if (vid) {
      try {
        vid.pause();
      } catch {
        // Ignore pause errors on unmounted media
      }
    }

    try {
      window.sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors in restricted contexts
    }

    if (progressBarRef.current) {
      progressBarRef.current.style.transform = 'scaleX(1)';
    }
    setVisible(false);
    onComplete?.();
  }, [onComplete]);

  // If intro isn't shown (reduced motion or already seen), ensure parent is notified
  useEffect(() => {
    if (!visible && !hasFinishedRef.current) {
      hasFinishedRef.current = true;
      onComplete?.();
    }
  }, [visible, onComplete]);

  // Immediately skip if reduced motion is enabled
  useEffect(() => {
    if (prefersReduced && !hasFinishedRef.current) {
      finishIntro();
    }
  }, [prefersReduced, finishIntro]);

  // Keyboard accessibility: Escape skips intro immediately
  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finishIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, finishIntro]);

  // Zero-rerender progress bar + autoplay with sound & fallback
  useEffect(() => {
    if (!visible) return;

    const vid = videoRef.current;
    if (!vid) {
      finishIntro();
      return;
    }

    let unlockCleanup: (() => void) | undefined;

    const startPlayback = async () => {
      try {
        vid.volume = 1;
        vid.muted = false;
        setIsMuted(false);
        await vid.play();
      } catch {
        try {
          vid.muted = true;
          setIsMuted(true);
          await vid.play();

          const unlockAudio = () => {
            if (hasFinishedRef.current) return;
            vid.muted = false;
            vid.volume = 1;
            setIsMuted(false);
            if (vid.paused) {
              void vid.play().catch(() => {});
            }
            cleanupUnlock();
          };
          const cleanupUnlock = () => {
            window.removeEventListener('pointerdown', unlockAudio);
            window.removeEventListener('keydown', unlockAudio);
          };
          window.addEventListener('pointerdown', unlockAudio, { once: true });
          window.addEventListener('keydown', unlockAudio, { once: true });
          unlockCleanup = cleanupUnlock;
        } catch {
          finishIntro();
        }
      }
    };
    void startPlayback();

    const stallTimer = window.setTimeout(() => {
      if (!hasFinishedRef.current && vid.readyState < 2 && vid.currentTime === 0) {
        finishIntro();
      }
    }, 6000);

    // Update GPU scaleX directly via ref — zero React re-renders during playback
    let rafId = 0;
    const syncProgress = () => {
      if (hasFinishedRef.current) return;
      if (
        progressBarRef.current &&
        vid.duration &&
        Number.isFinite(vid.duration) &&
        vid.duration > 0
      ) {
        const ratio = Math.min(1, vid.currentTime / vid.duration);
        progressBarRef.current.style.transform = `scaleX(${ratio})`;
      }
      rafId = requestAnimationFrame(syncProgress);
    };
    rafId = requestAnimationFrame(syncProgress);

    return () => {
      unlockCleanup?.();
      window.clearTimeout(stallTimer);
      cancelAnimationFrame(rafId);
    };
  }, [visible, finishIntro]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="PocketPal launch introduction"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } }}
          exit={{
            opacity: 0,
            transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] },
          }}
          className="fixed inset-0 z-[100] overflow-hidden bg-forest-deep text-[#eef3ee]"
        >
          {/* Static poster fallback only while video is buffering */}
          {!videoReady && (
            <img
              src="./images/screen-today-dark.jpg"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover opacity-20"
            />
          )}

          {/* Full-screen edge-to-edge launch video on its own GPU layer */}
          <video
            ref={videoRef}
            playsInline
            preload="auto"
            poster="./images/screen-today-dark.jpg"
            onCanPlay={() => setVideoReady(true)}
            onEnded={finishIntro}
            onError={finishIntro}
            className={`transform-gpu will-change-transform absolute inset-0 h-full w-full object-cover object-[50%_40%] transition-opacity duration-300 sm:object-center ${
              videoReady ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <source src="./videos/pocketpal-launch.mp4" type="video/mp4" />
          </video>

          {/* Lightweight edge gradient for HUD legibility */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/65 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/65 to-transparent"
          />

          {/* Top Bar: Separate HTML Branding + Immediate Skip Intro Button */}
          <div className="relative z-10 flex items-center justify-between px-5 py-5 sm:px-9 sm:py-7">
            <div className="flex items-center gap-3">
              <img
                src="./images/pocketpal-icon.png"
                alt="PocketPal"
                width={36}
                height={36}
                className="h-9 w-9 rounded-xl border border-mint/35"
              />
              <div>
                <p className="font-mono text-xs font-bold tracking-[0.22em] text-white uppercase sm:text-sm">
                  PocketPal
                </p>
                <p className="font-mono text-[10px] tracking-[0.14em] text-mint uppercase">
                  {LINKS.version} · Offline SQLite
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const vid = videoRef.current;
                  if (!vid) return;
                  const nextMuted = !vid.muted;
                  vid.muted = nextMuted;
                  setIsMuted(nextMuted);
                  if (!nextMuted && vid.paused) {
                    void vid.play().catch(() => {});
                  }
                }}
                aria-label={isMuted ? 'Unmute launch video' : 'Mute launch video'}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-forest-deep/80 px-3.5 py-2 font-sans text-xs font-medium text-white/95 transition-colors hover:border-mint/60 hover:bg-forest hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint sm:text-sm"
              >
                {isMuted ? (
                  <>
                    <VolumeX className="h-3.5 w-3.5 text-mint" aria-hidden="true" />
                    <span>Unmute</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5 text-mint" aria-hidden="true" />
                    <span className="hidden sm:inline">Sound On</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={finishIntro}
                className="group inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-forest-deep/80 px-4 py-2 font-sans text-xs font-medium tracking-wide text-white/95 transition-colors hover:border-mint/60 hover:bg-forest hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint sm:text-sm"
              >
                <span>Skip Intro</span>
                <span
                  aria-hidden="true"
                  className="inline-block transition-transform duration-200 group-hover:translate-x-0.5"
                >
                  →
                </span>
              </button>
            </div>
          </div>

          {/* Bottom Subtle GPU-Accelerated Progress Indicator */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-5 pb-6 sm:px-9 sm:pb-8">
            <div className="mx-auto flex max-w-6xl items-center gap-4">
              <span className="hidden font-mono text-[10px] tracking-[0.18em] text-white/65 uppercase sm:inline">
                Launch Film
              </span>
              <div className="h-[2px] flex-1 overflow-hidden rounded-full bg-white/15">
                <div
                  ref={progressBarRef}
                  style={{ transform: 'scaleX(0)' }}
                  className="h-full w-full origin-left bg-mint will-change-transform"
                />
              </div>
              <span className="font-mono text-[10px] tracking-[0.14em] text-white/70 tabular-nums">
                ESC
              </span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
