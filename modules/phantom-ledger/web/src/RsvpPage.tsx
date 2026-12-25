import { Button } from '@superapp/p5r-ds';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { answerRsvp, ApiError, lookupRsvp, type Rsvp } from './api';
import { fetchMe, markMailSignIn, signOut, startGoogleSignIn, type Me } from './auth';
import { errorText } from './errors';
import { FormError } from './FormParts';
import { useLoad } from './hooks';
import { useLang, useT } from './i18nContext';
import { Loaded } from './Loaded';
import { formatDate } from './money';

const STASH_KEY = 'phantom-ledger.rsvp';

interface Link {
  token: string;
  suggested: boolean | null;
}

type Submission =
  | { status: 'idle' | 'waiting' | 'saving' }
  | { status: 'failed'; choice: boolean; error: unknown };

type Session = { status: 'loading' } | { status: 'error' } | { status: 'signed-out' } | { status: 'signed-in'; me: Me };

function parseLink(hash: string): Link {
  const params = new URLSearchParams(hash);
  const choice = params.get('a');
  return { token: params.get('t') ?? '', suggested: choice === 'yes' ? true : choice === 'no' ? false : null };
}

// The token sits after "#", so it never reaches the web server's logs. Google sign-in leaves the page, so the link is kept for this tab only.
function readLink(): Link {
  const fromHash = parseLink(window.location.hash.slice(1));
  if (fromHash.token) return fromHash;
  return parseLink(sessionStorage.getItem(STASH_KEY) ?? '');
}

function stashLink({ token, suggested }: Link) {
  const params = new URLSearchParams({ t: token });
  if (suggested !== null) params.set('a', suggested ? 'yes' : 'no');
  sessionStorage.setItem(STASH_KEY, params.toString());
}

function removeMailChoice(token: string) {
  sessionStorage.removeItem(STASH_KEY);
  const params = new URLSearchParams(window.location.hash.slice(1));
  if (params.get('t') === token && !params.has('a')) return;
  params.set('t', token);
  params.delete('a');
  window.history.replaceState(window.history.state, '', `#${params}`);
}

function Card({ title, kicker, children }: { title: string; kicker?: string; children: ReactNode }) {
  return (
    <section className="phantom-ledger__rsvp-card" aria-labelledby="rsvp-title">
      {kicker && <p className="phantom-ledger__rsvp-kicker">{kicker}</p>}
      <h1 id="rsvp-title" className="phantom-ledger__rsvp-title">{title}</h1>
      {children}
    </section>
  );
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card title={title}>
      <div className="phantom-ledger__rsvp-body">{children}</div>
    </Card>
  );
}

function Answer({ link, invite }: { link: Link; invite: Rsvp }) {
  const { token, suggested } = link;
  const t = useT();
  const { lang } = useLang();
  const [going, setGoing] = useState(invite.going ?? null);
  const [editing, setEditing] = useState(false);
  const [submission, setSubmission] = useState<Submission>({
    status: suggested !== null && suggested !== going ? 'waiting' : 'idle',
  });
  const saving = useRef(false);
  const autoStarted = useRef(false);

  const weekday = t.badminton.days[(new Date(`${invite.playDate}T00:00:00Z`).getUTCDay() + 6) % 7];

  const answer = useCallback(async (choice: boolean) => {
    if (saving.current) return;
    saving.current = true;
    setSubmission({ status: 'saving' });
    try {
      const saved = await answerRsvp(token, choice);
      removeMailChoice(token);
      setGoing(saved.going);
      setEditing(false);
      setSubmission({ status: 'idle' });
    } catch (error) {
      setSubmission({ status: 'failed', choice, error });
    } finally {
      saving.current = false;
    }
  }, [token]);

  useEffect(() => {
    if (suggested === null) return;
    if (suggested === invite.going) {
      removeMailChoice(token);
      return;
    }

    const sendWhenVisible = () => {
      if (autoStarted.current || document.visibilityState !== 'visible') return;
      autoStarted.current = true;
      void answer(suggested);
    };
    document.addEventListener('visibilitychange', sendWhenVisible);
    sendWhenVisible();
    return () => document.removeEventListener('visibilitychange', sendWhenVisible);
  }, [answer, invite.going, suggested, token]);

  const recorded = submission.status === 'idle' && going !== null && !editing;
  const choosing = submission.status === 'idle' && !recorded;
  const title = recorded
    ? (going ? t.rsvp.acceptedTitle : t.rsvp.declinedTitle)
    : t.rsvp.title(invite.name);

  let statusText;
  switch (submission.status) {
    case 'waiting': statusText = t.rsvp.waiting; break;
    case 'saving': statusText = t.rsvp.recording; break;
    case 'idle': statusText = recorded ? (going ? t.rsvp.recordedYes : t.rsvp.recordedNo) : t.rsvp.confirm; break;
  }

  return (
    <Card title={title} kicker={t.rsvp.kicker}>
      {recorded && <p className="phantom-ledger__rsvp-greeting">{t.rsvp.greeting(invite.name)}</p>}
      {statusText && <p role="status" className="phantom-ledger__rsvp-status">{statusText}</p>}
      <dl className="phantom-ledger__rsvp-details">
        <div>
          <dt>{t.rsvp.when}</dt>
          <dd>
            {weekday}, {formatDate(invite.playDate, lang)} · {invite.startTime}–{invite.endTime}
          </dd>
        </div>
        <div>
          <dt>{t.rsvp.where}</dt>
          <dd>
            {invite.venue}
            {invite.mapUrl && (
              <>
                {' · '}
                <a href={invite.mapUrl} target="_blank" rel="noreferrer">
                  {t.rsvp.map}
                </a>
              </>
            )}
          </dd>
        </div>
      </dl>
      {recorded && (
        <Button variant="dark" onClick={() => setEditing(true)}>{t.rsvp.change}</Button>
      )}
      {submission.status === 'failed' && (
        <div className="phantom-ledger__rsvp-body">
          <FormError message={`${t.fieldErrorLabel}: ${errorText(t, submission.error)}`} />
          <div className="p5r-button-row">
            <Button size="sm" onClick={() => void answer(submission.choice)}>
              {submission.choice ? t.rsvp.retryYes : t.rsvp.retryNo}
            </Button>
          </div>
        </div>
      )}
      {choosing && (
        <div className="p5r-button-row phantom-ledger__rsvp-actions">
          <Button variant="primary" onClick={() => going === true ? setEditing(false) : void answer(true)}>{t.rsvp.yes}</Button>
          <Button variant="dark" onClick={() => going === false ? setEditing(false) : void answer(false)}>{t.rsvp.no}</Button>
        </div>
      )}
    </Card>
  );
}

function Invitation({ link, me, onSwitchAccount }: { link: Link; me: Me; onSwitchAccount: () => void }) {
  const t = useT();
  const { token } = link;
  const { load, reload } = useLoad(useCallback(() => lookupRsvp(token), [token]));
  const status = load.status === 'error' && load.error instanceof ApiError ? load.error.status : null;

  if (status === 404 || status === 410) {
    return (
      <Notice title={status === 410 ? t.rsvp.expiredTitle : t.rsvp.invalidTitle}>
        <p>{status === 410 ? t.rsvp.expired : t.rsvp.invalid}</p>
      </Notice>
    );
  }
  if (status === 403) {
    return (
      <Notice title={t.rsvp.otherAccountTitle}>
        <p>{t.rsvp.otherAccount(me.email)}</p>
        <div className="p5r-button-row phantom-ledger__rsvp-actions">
          <Button variant="primary" onClick={onSwitchAccount}>{t.rsvp.switchAccount}</Button>
        </div>
      </Notice>
    );
  }
  return (
    <Loaded load={load} onRetry={reload}>
      {(invite) => <Answer link={link} invite={invite} />}
    </Loaded>
  );
}

export function RsvpPage() {
  const t = useT();
  const [link] = useState(readLink);
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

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

  function signIn() {
    stashLink(link);
    markMailSignIn();
    startGoogleSignIn();
  }

  async function switchAccount() {
    stashLink(link);
    try {
      await signOut();
      setSession({ status: 'signed-out' });
    } catch {
      setSession({ status: 'error' });
    }
  }

  let content: ReactNode;
  if (!link.token) {
    content = (
      <Notice title={t.rsvp.invalidTitle}>
        <p>{t.rsvp.invalid}</p>
      </Notice>
    );
  } else if (session.status === 'loading') {
    content = <p role="status" className="phantom-ledger__status">{t.session.checking}</p>;
  } else if (session.status === 'error') {
    content = (
      <Notice title={t.session.offlineTitle}>
        <p>{t.session.offline}</p>
        <div className="p5r-button-row phantom-ledger__rsvp-actions">
          <Button variant="primary" onClick={() => { setSession({ status: 'loading' }); setAttempt((count) => count + 1); }}>
            {t.tryAgain}
          </Button>
        </div>
      </Notice>
    );
  } else if (session.status === 'signed-out') {
    content = (
      <Notice title={t.rsvp.signInTitle}>
        <p>{t.rsvp.signIn}</p>
        <div className="p5r-button-row phantom-ledger__rsvp-actions">
          <Button variant="primary" onClick={signIn}>{t.rsvp.signInButton}</Button>
        </div>
      </Notice>
    );
  } else {
    content = <Invitation link={link} me={session.me} onSwitchAccount={() => void switchAccount()} />;
  }

  return <div id="ledger-content" className="phantom-ledger__rsvp">{content}</div>;
}
