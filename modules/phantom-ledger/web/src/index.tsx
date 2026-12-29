import '@superapp/p5r-ds/styles.css';
import { Button, Panel } from '@superapp/p5r-ds';
import { useEffect, useState } from 'react';
import { fetchMe, signOut, startGoogleSignIn, type Me } from './auth';
import { Backdrop, Hero, TopBar } from './Chrome';
import { I18nProvider } from './I18nProvider';
import { useT } from './i18nContext';
import { Ledger } from './Ledger';
import { RsvpPage } from './RsvpPage';
import { rememberSplitLink } from './splitLink';
import './module.css';

type Session = { status: 'loading' } | { status: 'error' } | { status: 'signed-out' } | { status: 'signed-in'; me: Me };

function Module() {
  const t = useT();
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [signOutFailed, setSignOutFailed] = useState(false);

  const [attempt, setAttempt] = useState(0);
  const [topBarSlot, setTopBarSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    let ignore = false;
    fetchMe()
      .then((me) => {
        if (!ignore) setSession(me ? { status: 'signed-in', me } : { status: 'signed-out' });
      })
      .catch(() => {
        if (!ignore) setSession({ status: 'error' });
      });
    return () => {
      ignore = true;
    };
  }, [attempt]);

  function retry() {
    setSession({ status: 'loading' });
    setAttempt((count) => count + 1);
  }

  async function handleSignOut() {
    setSignOutFailed(false);
    try {
      await signOut();
      setSession({ status: 'signed-out' });
    } catch {
      setSignOutFailed(true);
    }
  }

  return (
    <>
      <a className="phantom-ledger__skip" href="#ledger-content" onClick={(event) => {
        event.preventDefault();
        document.getElementById('ledger-content')?.focus();
      }}>
        {t.skipToContent}
      </a>
      <Backdrop />
      <TopBar name={session.status === 'signed-in' ? session.me.name : undefined} onSignOut={() => void handleSignOut()}
        actionsRef={setTopBarSlot} />
      <div id="ledger-content" tabIndex={-1} className="phantom-ledger__page">
        {session.status !== 'signed-in' && <Hero />}
        {session.status === 'loading' && (
          <p role="status" className="phantom-ledger__status">
            {t.session.checking}
          </p>
        )}
        {session.status === 'error' && (
          <Panel title={t.session.offlineTitle}>
            <div className="phantom-ledger__stack">
              <p>{t.session.offline}</p>
              <div>
                <Button variant="primary" onClick={retry}>
                  {t.tryAgain}
                </Button>
              </div>
            </div>
          </Panel>
        )}
        {session.status === 'signed-out' && (
          <Panel title={t.session.signInTitle}>
            <div className="phantom-ledger__stack">
              <p>{t.session.signIn}</p>
              <div>
                <Button variant="primary" onClick={() => { rememberSplitLink(); startGoogleSignIn(); }}>
                  {t.session.signInButton}
                </Button>
              </div>
            </div>
          </Panel>
        )}
        {session.status === 'signed-in' && session.me.restricted && (
          <Panel title={t.rsvp.lockedTitle}>
            <div className="phantom-ledger__stack">
              <p>{t.rsvp.locked}</p>
              <div>
                <Button variant="primary" onClick={() => void handleSignOut()}>{t.session.signOut}</Button>
              </div>
            </div>
          </Panel>
        )}
        {session.status === 'signed-in' && !session.me.restricted && (
          <>
            {signOutFailed && (
              <p role="alert" className="phantom-ledger__status">
                {t.session.signOutFailed}
              </p>
            )}
            <Ledger email={session.me.email} topBarSlot={topBarSlot} />
          </>
        )}
      </div>
    </>
  );
}

export default function PhantomLedgerModule() {
  // The invitation page does its own sign-in, so it must not go through the ledger's session check.
  const rsvp = window.location.pathname.replace(/\/+$/, '') === '/ledger/rsvp';
  return (
    <I18nProvider className="p5r-scope p5r-viewport-scrollbar phantom-ledger">
      {rsvp ? <RsvpPage /> : <Module />}
    </I18nProvider>
  );
}
