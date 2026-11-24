import { Button, TextField } from '@superapp/p5r-ds';
import { useRef, useState, type ReactNode } from 'react';
import type { Line } from './api';
import { History } from './History';
import { useT } from './i18nContext';

type HistoryType = 'ALL' | 'EXPENSE' | 'SENT' | 'RECEIVED';

export function FilteredHistory({ lines, actions, empty }: { lines: Line[]; actions?: (line: Line) => ReactNode; empty?: ReactNode }) {
  const t = useT();
  const [type, setType] = useState<HistoryType>('ALL');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const typeSelect = useRef<HTMLSelectElement>(null);
  const invalid = Boolean(from && to && from > to);
  const filtered = lines.filter((line) => {
    if (invalid || (from && line.date < from) || (to && line.date > to)) return false;
    if (type === 'ALL') return true;
    if (type === 'EXPENSE') return line.kind === 'EXPENSE';
    return line.kind === 'PAYMENT' && (line.direction ?? 'RECEIVED') === type;
  });
  const active = type !== 'ALL' || from !== '' || to !== '';

  function clearFilters() {
    setType('ALL');
    setFrom('');
    setTo('');
    typeSelect.current?.focus();
  }

  return (
    <div className="phantom-ledger__stack">
      <div className="phantom-ledger__history-filters" role="group" aria-label={t.historyFilters.label}>
        <label className="p5r-field">
          <span className="p5r-field__label">{t.historyFilters.type}</span>
          <select className="p5r-field__control" ref={typeSelect} value={type} onChange={(event) => setType(event.target.value as HistoryType)}>
            <option value="ALL">{t.historyFilters.all}</option>
            <option value="EXPENSE">{t.historyFilters.expenses}</option>
            <option value="SENT">{t.historyFilters.sent}</option>
            <option value="RECEIVED">{t.historyFilters.received}</option>
          </select>
        </label>
        <TextField label={t.historyFilters.from} type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
        <TextField label={t.historyFilters.to} type="date" value={to} onChange={(event) => setTo(event.target.value)} error={invalid ? t.historyFilters.invalidRange : undefined} errorPrefix={t.fieldErrorLabel} />
        {active && <div className="p5r-button-row"><Button variant="light" size="sm" onClick={clearFilters}>{t.historyFilters.clear}</Button></div>}
      </div>
      {!invalid && (filtered.length > 0
        ? <History lines={filtered} actions={actions} />
        : <p role="status">{active ? t.historyFilters.noResults : empty ?? t.history.empty}</p>)}
    </div>
  );
}
