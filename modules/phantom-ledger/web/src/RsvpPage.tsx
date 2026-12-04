import { Button, Panel } from '@superapp/p5r-ds';
import { useCallback, useState } from 'react';
import { answerRsvp, ApiError, lookupRsvp, type Rsvp } from './api';
import { Backdrop, Hero, TopBar } from './Chrome';
import { errorText } from './errors';
import { FormError } from './FormParts';
import { useLoad } from './hooks';
import { useLang, useT } from './i18nContext';
import { Loaded } from './Loaded';
import { formatDate } from './money';

function Answer({ token, suggested, invite }: { token: string; suggested: boolean | null; invite: Rsvp }) {
  const t = useT();
  const { lang } = useLang();
  const [going, setGoing] = useState(invite.going ?? null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // The choice clicked in the mail wins over the stored answer, so changing one's mind takes one press.
  const [highlighted, setHighlighted] = useState(suggested ?? invite.going);

  const weekday = t.badminton.days[(new Date(`${invite.playDate}T00:00:00Z`).getUTCDay() + 6) % 7];

  async function answer(next: boolean) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await answerRsvp(token, next);
      setGoing(next);
      setHighlighted(next);
    } catch (failure) {
      setError(`${t.fieldErrorLabel}: ${errorText(t, failure)}`);
    }
    setBusy(false);
  }

  return (
    <Panel title={t.rsvp.title(invite.name)}>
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
        <p role="status">
          {going === null ? t.rsvp.confirm : `${going ? t.rsvp.answeredYes : t.rsvp.answeredNo} ${t.rsvp.change}`}
        </p>
        <FormError message={error} />
        <div className="p5r-button-row">
          {[true, false].map((choice) => (
            <Button key={String(choice)} variant={highlighted === choice ? 'primary' : 'light'} aria-pressed={going === choice} disabled={busy}
              onClick={() => void answer(choice)}>
              {choice ? t.rsvp.yes : t.rsvp.no}
            </Button>
          ))}
        </div>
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
