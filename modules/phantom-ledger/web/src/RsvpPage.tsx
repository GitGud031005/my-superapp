import { Button } from '@superapp/p5r-ds';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { answerRsvp, ApiError, lookupRsvp, type Rsvp } from './api';
import { fetchMe, markMailSignIn, signOut, startGoogleSignIn, type Me } from './auth';
import { errorText } from './errors';
import { FormError } from './FormParts';
import { useLoad } from './hooks';
import { useLang, useT } from './i18nContext';
import { Loaded } from './Loaded';
import { RsvpLoading } from './RsvpLoading';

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

function Card({ title, seal, children }: { title: string; seal?: string; children: ReactNode }) {
  return (
    <section className="phantom-ledger__rsvp-card" aria-labelledby="rsvp-title">
      {seal && <span className="phantom-ledger__rsvp-seal">{seal}</span>}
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
    status: suggested !== null && going === null ? 'waiting' : 'idle',
  });
  const saving = useRef(false);
  const autoStarted = useRef(false);

  const date = new Date(`${invite.playDate}T00:00:00Z`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB', {
    dateStyle: 'full',
    timeZone: 'UTC',
  });

  const answer = useCallback(async (choice: boolean) => {
    if (saving.current) return;
    saving.current = true;
    setSubmission({ status: 'saving' });
    try {
      const saved = await answerRsvp(token, choice, going === null);
      removeMailChoice(token);
      setGoing(saved.going);
      setEditing(false);
      setSubmission({ status: 'idle' });
    } catch (error) {
      setSubmission({ status: 'failed', choice, error });
    } finally {
      saving.current = false;
    }
  }, [token, going]);

  useEffect(() => {
    if (suggested === null) return;
    if (invite.going != null) {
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

  if (submission.status === 'waiting' || (submission.status === 'saving' && going === null)) {
    const hidden = submission.status === 'waiting' && document.visibilityState !== 'visible';
    return <RsvpLoading message={hidden ? t.rsvp.waiting : t.rsvp.recording} />;
  }

  const recorded = going !== null;
  const title = recorded
    ? (going ? t.rsvp.acceptedTitle : t.rsvp.declinedTitle)
    : t.rsvp.title;

  const message = recorded ? (going ? t.rsvp.recordedYes : t.rsvp.recordedNo)
    : submission.status === 'idle' ? t.rsvp.confirm : null;

  return (
    <Card title={title} seal={recorded ? (going ? t.rsvp.acceptedSeal : t.rsvp.declinedSeal) : t.rsvp.seal}>
      <div className="phantom-ledger__rsvp-message">
        {message && <p role="status" className={recorded ? 'phantom-ledger__rsvp-reply' : undefined}>{message}</p>}
        <p className="phantom-ledger__rsvp-signature">{t.rsvp.kicker}</p>
      </div>
      <dl className="phantom-ledger__rsvp-details">
        <div>
          <dt className="p5r-sr-only">{t.rsvp.when}</dt>
          <dd>
            <time dateTime={invite.playDate}>{date}</time>
            <strong>{invite.startTime}–{invite.endTime}</strong>
          </dd>
        </div>
        <div>
          <dt className="p5r-sr-only">{t.rsvp.where}</dt>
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
      {submission.status === 'idle' && going === null && (
        <div className="p5r-button-row phantom-ledger__rsvp-actions">
          <Button variant="primary" onClick={() => void answer(true)}>{t.rsvp.yes}</Button>
          <Button variant="dark" onClick={() => void answer(false)}>{t.rsvp.no}</Button>
        </div>
      )}
      {recorded && submission.status !== 'failed' && (
        <div className="phantom-ledger__rsvp-body phantom-ledger__rsvp-change">
          <p id="rsvp-change-question" aria-hidden={!editing}>{going ? t.rsvp.switchToNo : t.rsvp.switchToYes}</p>
          {!editing && <Button variant="dark" onClick={() => setEditing(true)}>{t.rsvp.change}</Button>}
          {editing && submission.status === 'idle' && (
            <div className="p5r-button-row phantom-ledger__rsvp-actions" role="group" aria-labelledby="rsvp-change-question">
              <Button variant="primary" onClick={() => void answer(!going)}>{t.rsvp.confirmChange}</Button>
              <Button variant="dark" autoFocus onClick={() => setEditing(false)}>{t.rsvp.cancelChange}</Button>
            </div>
          )}
          {submission.status === 'saving' && <p role="status">{t.rsvp.recording}</p>}
        </div>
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
    </Card>
  );
}

function Invitation({ link, me, onSwitchAccount }: { link: Link; me: Me; onSwitchAccount: () => void }) {
  const t = useT();
  const { token } = link;
  const { load, reload } = useLoad(useCallback(() => lookupRsvp(token), [token]));
  const status = load.status === 'error' && load.error instanceof ApiError ? load.error.status : null;

  if (load.status === 'loading') return <RsvpLoading message={t.rsvp.opening} />;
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
    content = <RsvpLoading message={t.rsvp.opening} />;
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

  return (
    <>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600;700&family=Lora:ital,wght@0,400;0,600;1,500&display=swap" />
      <div id="ledger-content" className="phantom-ledger__rsvp">{content}</div>
    </>
  );
}
