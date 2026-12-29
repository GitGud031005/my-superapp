import { Button, Tabs, Tag, TextField } from '@superapp/p5r-ds';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { getInvites, saveInviteSchedule, setReceivesInvites, type InvitePerson, type Invites, type InviteSchedule } from './api';
import { errorText, focusInvalidField } from './errors';
import { FormError } from './FormParts';
import { useLoad } from './hooks';
import { useLang, useT } from './i18nContext';
import { Loaded } from './Loaded';
import { formatDate } from './money';

function DaySelect({ label, value, onChange }: { label: string; value: number; onChange: (day: number) => void }) {
  const t = useT();
  return (
    <label className="p5r-field">
      <span className="p5r-field__label">{label}</span>
      <select className="p5r-field__control" value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {t.badminton.days.map((day, index) => (
          <option key={day} value={index + 1}>
            {day}
          </option>
        ))}
      </select>
    </label>
  );
}

function ScheduleForm({ saved, onSaved }: { saved: InviteSchedule; onSaved: () => void }) {
  const t = useT();
  const [schedule, setSchedule] = useState(saved);
  const [venueError, setVenueError] = useState('');
  const [startError, setStartError] = useState('');
  const [timeError, setTimeError] = useState('');
  const [mapError, setMapError] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(false), 3000);
    return () => window.clearTimeout(timer);
  }, [done]);

  function change(next: Partial<InviteSchedule>) {
    setSchedule((current) => ({ ...current, ...next }));
    setDone(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setDone(false);
    const noVenue = schedule.enabled && !schedule.venue.trim();
    const noStart = !schedule.startTime;
    const noEnd = !schedule.endTime;
    const badTime = !noStart && !noEnd && schedule.endTime <= schedule.startTime;
    const mapUrl = schedule.mapUrl.trim();
    const badMap = mapUrl !== '' && !/^https:\/\/\S+$/.test(mapUrl);
    setVenueError(noVenue ? t.badminton.venueRequired : '');
    setStartError(noStart ? t.badminton.timeRequired : '');
    setTimeError(noEnd ? t.badminton.timeRequired : badTime ? t.badminton.endBeforeStart : '');
    setMapError(badMap ? t.badminton.mapUrlInvalid : '');
    if (noVenue || noStart || noEnd || badTime || badMap) {
      focusInvalidField(event.currentTarget);
      return;
    }
    setError('');
    setBusy(true);
    try {
      await saveInviteSchedule({ ...schedule, venue: schedule.venue.trim(), courtNumber: schedule.courtNumber?.trim(), mapUrl });
      setDone(true);
      onSaved();
    } catch (failure) {
      setError(`${t.fieldErrorLabel}: ${errorText(t, failure)}`);
    }
    setBusy(false);
  }

  return (
    <form className="phantom-ledger__fieldset" onSubmit={(event) => void submit(event)} noValidate>
      <div className="phantom-ledger__schedule">
        <DaySelect label={t.badminton.playDay} value={schedule.playDay} onChange={(playDay) => change({ playDay })} />
        <DaySelect label={t.badminton.sendDay} value={schedule.sendDay} onChange={(sendDay) => change({ sendDay })} />
        <p className="phantom-ledger__row-sub phantom-ledger__schedule-wide">{t.badminton.sendHint}</p>
        <TextField label={t.badminton.startTime} type="time" value={schedule.startTime} onChange={(event) => change({ startTime: event.target.value })}
          error={startError || undefined} errorPrefix={`${t.fieldErrorLabel}:`} />
        <TextField label={t.badminton.endTime} type="time" value={schedule.endTime} onChange={(event) => change({ endTime: event.target.value })}
          error={timeError || undefined} errorPrefix={`${t.fieldErrorLabel}:`} />
        <TextField label={t.badminton.venue} value={schedule.venue} onChange={(event) => change({ venue: event.target.value })}
          error={venueError || undefined} errorPrefix={`${t.fieldErrorLabel}:`} maxLength={200} />
        <TextField label={t.badminton.courtNumber} value={schedule.courtNumber ?? ''} maxLength={12}
          onChange={(event) => change({ courtNumber: event.target.value })} />
        <div className="phantom-ledger__schedule-wide">
          <TextField label={t.badminton.mapUrl} type="url" hint={t.badminton.mapUrlHint} value={schedule.mapUrl}
            onChange={(event) => change({ mapUrl: event.target.value })} error={mapError || undefined} errorPrefix={`${t.fieldErrorLabel}:`}
            maxLength={500} />
        </div>
      </div>
      <FormError message={error} />
      <div className="phantom-ledger__schedule-actions">
        <div role="status" className="phantom-ledger__schedule-toast">
          {done && <strong>{t.badminton.saved}</strong>}
        </div>
        <Button type="submit" variant="light" disabled={busy}>
          {t.badminton.save}
        </Button>
        <button type="button" className="phantom-ledger__toggle" aria-pressed={schedule.enabled} onClick={() => change({ enabled: !schedule.enabled })}>
          <Tag tone={schedule.enabled ? 'cyan' : 'white'}>
            {schedule.enabled && <span aria-hidden="true">✓ </span>}
            {t.badminton.enabled}
          </Tag>
        </button>
      </div>
    </form>
  );
}

function Answers({ invites, onSplit }: { invites: Invites; onSplit?: () => void }) {
  const t = useT();
  const { lang } = useLang();
  const { members } = invites;
  const groups = [
    { label: t.badminton.going, people: members.filter((person) => person.going === true) },
    { label: t.badminton.notGoing, people: members.filter((person) => person.going === false) },
    { label: t.badminton.waiting, people: members.filter((person) => person.going === null && person.receives) },
  ];
  const title = t.badminton.answers(formatDate(invites.playDate, lang));
  return (
    <section className="phantom-ledger__attendance-view" aria-label={title}>
      {onSplit && (
        <div><Button variant="light" size="sm" onClick={onSplit}>{t.split.latest}</Button></div>
      )}
      <h3 className="phantom-ledger__legend">{title}</h3>
      <ul className="phantom-ledger__attendance">
        {groups.map((group) => (
          <li key={group.label}>
            <h4>
              <span>{group.label}</span> <span className="phantom-ledger__attendance-count">{group.people.length}</span>
            </h4>
            {group.people.length ? (
              <ul>
                {group.people.map((person) => (
                  <li key={person.id}>
                    <Tag tone="white">{person.name}</Tag>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{t.badminton.nobody}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Recipients({ members, onChanged }: { members: InvitePerson[]; onChanged: () => void }) {
  const t = useT();
  const { lang } = useLang();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function toggle(person: InvitePerson) {
    if (busy) return;
    setBusy(person.id);
    setError('');
    try {
      await setReceivesInvites(person.id, !person.receives);
      onChanged();
    } catch (failure) {
      setError(`${t.fieldErrorLabel}: ${errorText(t, failure)}`);
    }
    setBusy('');
  }

  return (
    <div className="phantom-ledger__stack">
      <FormError message={error} />
      <ul className="phantom-ledger__list">
        {members.map((person) => (
          <li key={person.id} className="phantom-ledger__row">
            <div className="phantom-ledger__row-main">
              <p className="phantom-ledger__row-title">{person.name}</p>
              <p className="phantom-ledger__row-sub phantom-ledger__email">{person.email ?? t.badminton.noEmail}</p>
              {person.lastSentOn && <p className="phantom-ledger__row-sub">{t.badminton.lastSent(formatDate(person.lastSentOn, lang))}</p>}
            </div>
            {person.email && (
              <button type="button" className="phantom-ledger__toggle" aria-pressed={person.receives} aria-label={t.badminton.receivesFor(person.name)}
                disabled={busy === person.id} onClick={() => void toggle(person)}>
                <Tag tone={person.receives ? 'cyan' : 'white'}>
                  {person.receives && <span aria-hidden="true">✓ </span>}
                  {t.badminton.receives}
                </Tag>
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

type InviteTab = 'schedule' | 'attendance' | 'recipients';

export function BadmintonInvites({ onSplit }: { onSplit?: () => void }) {
  const t = useT();
  const { load, stale, reload, refresh } = useLoad(getInvites);
  const [tab, setTab] = useState<InviteTab>('schedule');
  const uid = useId();
  const tabs = (['schedule', 'attendance', 'recipients'] as const).map((id) => ({ id, label: t.badminton[id], panelId: `${uid}-${id}` }));

  return (
    <div className="phantom-ledger__invite-popup">
      <Loaded load={load} onRetry={reload}>
        {(invites) => (
          <div className="phantom-ledger__stack">
            {!invites.configured && <p className="phantom-ledger__error">{t.badminton.notConfigured}</p>}
            {stale && (
              <div role="alert" className="phantom-ledger__stale">
                <p>{t.badminton.stale}</p>
                <Button variant="light" size="sm" onClick={refresh}>
                  {t.tryAgain}
                </Button>
              </div>
            )}
            <Tabs label={t.badminton.sections} items={tabs} value={tab} onChange={(next) => setTab(next as InviteTab)} />
            {/* Hidden rather than unmounted, so unsaved schedule edits survive a switch. The schedule stays first: CSS sizes the dialog by it. */}
            <div className="phantom-ledger__invite-panels">
              {tabs.map(({ id, panelId }) => (
                <section key={id} id={panelId} role="tabpanel" aria-labelledby={`${panelId}-tab`} hidden={tab !== id}
                  tabIndex={id === 'attendance' ? 0 : undefined}>
                  {id === 'schedule' && <ScheduleForm saved={invites.schedule} onSaved={refresh} />}
                  {id === 'attendance' && <Answers invites={invites} onSplit={onSplit} />}
                  {id === 'recipients' && <Recipients members={invites.members} onChanged={refresh} />}
                </section>
              ))}
            </div>
          </div>
        )}
      </Loaded>
    </div>
  );
}
