import { useCallback, useEffect, useState } from 'react';
import { loadState, saveState, type AppState } from './lib/store.ts';
import Landing from './pages/Landing.tsx';
import Console from './pages/Console.tsx';
import Suite from './pages/Suite.tsx';
import Docs from './pages/Docs.tsx';

export type Route = 'home' | 'console' | 'suite' | 'docs';

function routeFromHash(): Route {
  const h = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  if (h === 'console' || h === 'suite' || h === 'docs') return h;
  return 'home';
}

export default function App() {
  const [route, setRoute] = useState<Route>(routeFromHash());
  const [state, setState] = useState<AppState>(() => loadState());

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const update = useCallback((patch: Partial<AppState> | ((s: AppState) => AppState)) => {
    setState((prev) => {
      const next = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
      saveState(next);
      return next;
    });
  }, []);

  return (
    <>
      <header className="topbar">
        <div className="wrap topbar-inner">
          <a className="brand" href="#/">
            <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden>
              <rect width="32" height="32" rx="8" fill="#141715" />
              <path d="M9 10h14M9 16h9M9 22h5" stroke="#C8FF4D" strokeWidth="2.4" strokeLinecap="round" />
              <circle cx="23" cy="22" r="3" fill="#C8FF4D" />
            </svg>
            Traceback
          </a>
          <nav className="nav">
            <a href="#/console" className={route === 'console' ? 'active' : ''}>Console</a>
            <a href="#/suite" className={route === 'suite' ? 'active' : ''}>Suite</a>
            <a href="#/docs" className={route === 'docs' ? 'active' : ''}>Docs</a>
          </nav>
          <span className="spacer" />
          <span className="eyebrow" style={{ marginRight: 4 }}>demo agent: Aster support</span>
          <a className="btn primary small" href="#/console">Open console</a>
        </div>
      </header>
      {route === 'home' && <Landing />}
      {route === 'console' && <Console state={state} update={update} />}
      {route === 'suite' && <Suite state={state} update={update} />}
      {route === 'docs' && <Docs />}
    </>
  );
}
