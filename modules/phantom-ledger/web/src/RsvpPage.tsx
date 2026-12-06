import { Button, Panel } from '@superapp/p5r-ds';
import { useCallback, useEffect, useRef, useState } from 'react';
import { answerRsvp, ApiError, lookupRsvp, type Rsvp } from './api';
import { Backdrop, Hero, TopBar } from './Chrome';
import { errorText } from './errors';
import { FormError } from './FormParts';
import { useLoad } from './hooks';
import { useLang, useT } from './i18nContext';
import { Loaded } from './Loaded';
import { formatDate } from './money';

type Submission =
  | { status: 'idle' | 'waiting' | 'saving' }
  | { status: 'failed'; choice: boolean; error: unknown };

function removeMailChoice(token: string) {
  const params = new URLSearchParams(window.location.hash.slice(1));
  if (params.get('t') !== token || !params.has('a')) return;
  params.delete('a');
  window.history.replaceState(window.history.state, '', `#${params}`);
}

function Answer({ token, suggested, invite }: { token: string; suggested: boolean | null; invite: Rsvp }) {
  const t = useT();
  const { lang } = useLang();
  const [going, setGoing] = useState(invite.going ?? null);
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

  const choosing = submission.status === 'idle' && going === null;
  let statusText;
  switch (submission.status) {
    case 'waiting': statusText = t.rsvp.waiting; break;
    case 'saving': statusText = t.rsvp.recording; break;
    case 'idle': statusText = going === null ? t.rsvp.confirm : going ? t.rsvp.answeredYes : t.rsvp.answeredNo; break;
  }

  return (
    <Panel title={choosing ? t.rsvp.title(invite.name) : t.rsvp.responseTitle(invite.name)}>
      <div className="phantom-ledger__stack">
        <dl className="phantom-ledger__answers">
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
        {statusText && <p role="status">{statusText}</p>}
        {submission.status === 'failed' && (
          <>
            <FormError message={`${t.fieldErrorLabel}: ${errorText(t, submission.error)}`} />
            <div className="p5r-button-row">
              <Button size="sm" onClick={() => void answer(submission.choice)}>
                {submission.choice ? t.rsvp.retryYes : t.rsvp.retryNo}
              </Button>
            </div>
          </>
        )}
        {submission.status === 'idle' && (
          <div className="p5r-button-row">
            {choosing ? (
              <>
                <Button variant="primary" onClick={() => void answer(true)}>{t.rsvp.yes}</Button>
                <Button onClick={() => void answer(false)}>{t.rsvp.no}</Button>
              </>
            ) : (
              <Button size="sm" onClick={() => void answer(!going)}>
                {going ? t.rsvp.switchToNo : t.rsvp.switchToYes}
              </Button>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}

function Invitation() {
  const t = useT();
  // The token sits after "#", so it never reaches the web server's logs.
  const [{ token, suggested }] = useState(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const choice = params.get('a');
    return { token: params.get('t') ?? '', suggested: choice === 'yes' ? true : choice === 'no' ? false : null };
  });
  const { load, reload } = useLoad(useCallback(() => lookupRsvp(token), [token]));
  const status = load.status === 'error' && load.error instanceof ApiError ? load.error.status : null;

  if (status === 404 || status === 410) {
    return (
      <Panel title={status === 410 ? t.rsvp.expiredTitle : t.rsvp.invalidTitle}>
        <p>{status === 410 ? t.rsvp.expired : t.rsvp.invalid}</p>
      </Panel>
    );
  }
  return (
    <Loaded load={load} onRetry={reload}>
      {(invite) => <Answer token={token} suggested={suggested} invite={invite} />}
    </Loaded>
  );
}

export function RsvpPage() {
  return (
    <>
      <Backdrop />
      <TopBar />
      <div id="ledger-content" className="phantom-ledger__page">
        <Hero />
        <Invitation />
      </div>
    </>
  );
}
