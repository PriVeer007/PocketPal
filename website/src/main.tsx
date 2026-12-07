import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import App from './App';
import { NotFoundPage } from './components/not-found/NotFoundPage';
import './index.css';

function isNotFoundRoute(pathname: string, hash: string): boolean {
  if (hash === '#/404') return true;
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean !== '/' && clean !== '/index.html';
}

function RootRouter() {
  const [notFound, setNotFound] = useState(() =>
    isNotFoundRoute(window.location.pathname, window.location.hash)
  );

  useEffect(() => {
    const sync = () => {
      setNotFound(isNotFoundRoute(window.location.pathname, window.location.hash));
    };
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);

  const handleNavigate = (href: string) => {
    window.history.pushState({}, '', href);
    setNotFound(isNotFoundRoute(window.location.pathname, window.location.hash));
    if (href.includes('#')) {
      const id = href.split('#')[1];
      window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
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
