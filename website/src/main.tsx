import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import App from './App';
import { NotFoundPage } from './components/not-found/NotFoundPage';
import './index.css';

function isNotFoundRoute(hash: string, search: string): boolean {
  return hash === '#/404' || new URLSearchParams(search).has('404');
}

function RootRouter() {
  const [notFound, setNotFound] = useState(() =>
    isNotFoundRoute(window.location.hash, window.location.search)
  );

  useEffect(() => {
    const sync = () => {
      setNotFound(isNotFoundRoute(window.location.hash, window.location.search));
    };
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);

  const handleNavigate = (href: string) => {
    const base = window.location.pathname;
    if (href === '#/404' || href === '/404') {
      window.history.pushState({}, '', `${base}#/404`);
      setNotFound(true);
      return;
    }

    const hashIdx = href.indexOf('#');
    const targetId = hashIdx >= 0 ? href.slice(hashIdx + 1) : '';
    const nextUrl = targetId && targetId !== 'top' ? `${base}#${targetId}` : base;

    window.history.pushState({}, '', nextUrl);
    setNotFound(false);

    if (targetId && targetId !== 'top') {
      window.setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (notFound) {
    return <NotFoundPage onNavigate={handleNavigate} />;
  }

  return <App />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <RootRouter />
    </MotionConfig>
  </StrictMode>
);
