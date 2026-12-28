import { RsvpFallback } from '@superapp/phantom-ledger-web/rsvp-loading';
import { lazy, Suspense } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router';
import { Home } from './Home';
import { isImmersive } from './modules';

const PhantomLedger = lazy(() => import('@superapp/phantom-ledger-web'));
const Journal = lazy(() => import('@superapp/journal-web'));

export function App() {
  const { pathname } = useLocation();
  return (
    <>
      {!isImmersive(pathname) && (
        <header className="shell-header">
          <Link to="/" className="shell-brand">
            my-superapp
          </Link>
        </header>
      )}
      <main id="main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route
            path="/journal/*"
            element={
              <Suspense fallback={<p className="shell-status">Đang mở Dream Diary 2.0…</p>}>
                <Journal />
              </Suspense>
            }
          />
          <Route
            path="/ledger/*"
            element={
              <Suspense fallback={pathname.replace(/\/+$/, '') === '/ledger/rsvp'
                ? <RsvpFallback />
                : <p className="shell-status">Loading…</p>}>
                <PhantomLedger />
              </Suspense>
            }
          />
        </Routes>
      </main>
    </>
  );
}
