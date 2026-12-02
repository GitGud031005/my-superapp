import { Button, Dialog, Tag, TextField } from '@superapp/p5r-ds';
import { useId, useState, type ComponentProps, type KeyboardEvent, type SyntheticEvent } from 'react';
import type { Member } from './api';
import { useT } from './i18nContext';
import { formatMoney } from './money';
import { searchName, sortByActivity, startsAWord, type BalanceChange } from './view';

export function ConfirmationDialog(props: ComponentProps<typeof Dialog>) {
  // React bubbles nested dialog events through the parent dialog.
  const stop = (event: SyntheticEvent) => event.stopPropagation();
  const dialogEvents = { onClose: stop, onCancel: stop };
  return (
    <div className="phantom-ledger__confirmation" {...dialogEvents}>
      <Dialog {...props} />
    </div>
  );
}

export function Stepper({
  label,
  fewer,
  more,
  value,
  min,
  max = 1000,
  onChange,
}: {
  label: string;
  fewer: string;
  more: string;
  value: number;
  min: number;
  max?: number;
  onChange: (next: number) => void;
}) {
  return (
    <div role="group" aria-label={label} className="phantom-ledger__stepper">
      <Button variant="light" size="sm" aria-label={fewer} disabled={value <= min} onClick={() => onChange(value - 1)}>
        −
      </Button>
      <output aria-label={label} className="phantom-ledger__stepper-value">
        {value}
      </output>
      <Button variant="light" size="sm" aria-label={more} disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </Button>
    </div>
  );
}

export function MemberPicker({
  legend,
  members,
  picked,
  error,
  onToggle,
}: {
  legend: string;
  members: Member[];
  picked: (id: string) => boolean;
  error?: string;
  onToggle: (member: Member) => void;
}) {
  const t = useT();
  const errorId = useId();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState('');
  const query = searchName(search);
  const visible = sortByActivity(members).filter((member) => picked(member.id) || searchName(member.name).includes(query));

  function pickFirstMatch(event: KeyboardEvent) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    // Enter that only commits an input-method composition must not pick anyone.
    if (event.nativeEvent.isComposing || !query) return;
    const candidates = visible.filter((member) => !picked(member.id));
    const match = candidates.find((member) => startsAWord(member.name, query)) ?? candidates[0];
    if (!match) return;
    onToggle(match);
    setSearch('');
    setSelected(match.name);
  }

  return (
    <fieldset className="phantom-ledger__fieldset" tabIndex={-1} aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined}>
      <legend className="phantom-ledger__legend">{legend}</legend>
      <TextField
        label={t.memberSearch}
        type="search"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setSelected('');
        }}
        onKeyDown={pickFirstMatch}
      />
      <p role="status" className="p5r-sr-only">
        {selected && t.memberSelected(selected)}
      </p>
      <div className="phantom-ledger__toggles">
        {visible.map((member) => {
          const on = picked(member.id);
          return (
            <button key={member.id} type="button" className="phantom-ledger__toggle" aria-pressed={on} onClick={() => onToggle(member)}>
              <Tag tone={on ? 'cyan' : 'white'}>
                {on && <span aria-hidden="true">✓ </span>}
                {member.name}
              </Tag>
            </button>
          );
        })}
      </div>
      {visible.length === 0 && query && <p role="status">{t.noMatchingMembers}</p>}
      {error && <p id={errorId} className="phantom-ledger__error">{error}</p>}
    </fieldset>
  );
}

export function BalanceChanges({ changes, shares }: { changes: BalanceChange[]; shares?: Record<string, number> }) {
  const t = useT();
  return (
    <ul className="phantom-ledger__balance-changes">
      {changes.map(({ id, name, before, change, after }) => (
        <li key={id}>
          <p className="phantom-ledger__row-title">{name}{shares?.[id] ? ` ${t.group.personLine(shares[id])}` : ''}</p>
          <dl>
            <div><dt>{t.balancePreview.before}</dt><dd>{formatMoney(before)}</dd></div>
            <div><dt>{t.balancePreview.change}</dt><dd>{change > 0 ? '+' : ''}{formatMoney(change)}</dd></div>
            <div><dt>{t.balancePreview.after}</dt><dd>{formatMoney(after)}</dd></div>
          </dl>
        </li>
      ))}
    </ul>
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="phantom-ledger__error">
      {message}
    </p>
  );
}
