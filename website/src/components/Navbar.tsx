import { useState, useEffect } from 'react';
import { Download, Menu, MessageSquare, X } from 'lucide-react';
import { LINKS, NAV_ITEMS } from '../data/content';

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle/90 bg-paper/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
        <a
          href="#top"
          className="flex shrink-0 items-center gap-2 text-ink no-underline transition-opacity hover:opacity-85 sm:gap-2.5"
        >
          <img
            src="./images/pocketpal-icon.png"
            alt=""
            width={32}
            height={32}
            className="h-8 w-8 rounded-lg border border-border-subtle object-cover"
          />
          <span className="text-sm font-bold tracking-tight text-ink sm:text-base">
            PocketPal
          </span>
        </a>

        {/* Desktop navigation */}
        <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium text-ink-muted transition-colors hover:bg-paper-elevated hover:text-ink"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <a
            href={LINKS.feedbackForm}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Send feedback"
            title="Send feedback"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface text-forest transition-colors hover:bg-mint-soft/70"
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
          </a>

          <a
            href={LINKS.apkDownload}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest px-2.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#143b31] sm:gap-2 sm:px-3.5 sm:text-sm"
          >
            <Download className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
            <span>
              <span className="max-[379px]:hidden">Download </span>APK
            </span>
            <span className="hidden text-xs font-normal text-mint-soft/90 sm:inline">
              {LINKS.version}
            </span>
          </a>

          <button
            type="button"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface text-ink transition-colors hover:bg-paper-elevated lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-menu"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile & tablet navigation drawer */}
      {menuOpen && (
        <nav
          id="mobile-nav-menu"
          aria-label="Mobile navigation"
          className="border-t border-border-subtle bg-surface px-4 py-3 lg:hidden"
        >
          <ul className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="block rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-paper-elevated"
                >
                  {item.label}
                </a>
              </li>
            ))}
            <li className="mt-1 border-t border-border-subtle pt-2">
              <a
                href={LINKS.feedbackForm}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-forest hover:bg-mint-soft/60"
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                <span>Send Feedback</span>
              </a>
            </li>
            <li>
              <a
                href={LINKS.repo}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMenuOpen(false)}
                className="block rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:bg-paper-elevated hover:text-ink"
              >
                GitHub Repository
              </a>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
