import { ChevronLeft, ChevronRight } from 'lucide-react';
import { calendarDays, colors, monday, moods, nextMonth, shift, written, type Entries } from './journal';

interface CalendarProps {
  today: string;
  day: string;
  entries: Entries;
  select: (key: string) => void;
}

function Dates({ today, day, entries, select, dates, month }: CalendarProps & { dates: string[]; month?: string }) {
  return (
    <div className="jr-grid">
      {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(label => <span key={label}>{label}</span>)}
      {dates.map(key => {
        const entry = entries[key];
        const mood = entry?.mood;
        const text = key.split('-').reverse().join('/');
        const hasText = entry && written(entry);
        const label = [text, hasText && 'Đã viết', mood !== undefined && moods[mood]].filter(Boolean).join(' · ');
        const selected = key === day;
        return (
          <button key={key} aria-label={label} title={label} disabled={key > today}
            className={month && !key.startsWith(month) ? 'jr-outside' : ''}
            aria-current={key === today ? 'date' : undefined} aria-pressed={selected}
            onClick={() => select(key)}>
            <span style={selected || mood === undefined ? undefined : { background: colors[mood] }}>
              {Number(key.slice(-2))}
              {(hasText || (selected && mood !== undefined)) && (
                <i style={{ background: selected && mood !== undefined ? colors[mood] : undefined }} />
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Calendar({ month, setMonth, ...props }: CalendarProps & {
  month: string;
  setMonth: (month: string) => void;
}) {
  const { day, today, select } = props;
  return (
    <section className="jr-calendar" aria-label="Lịch nhật ký">
      <div className="jr-row">
        <h2 aria-live="polite">Tháng {Number(month.slice(-2))}, {month.slice(0, 4)}</h2>
        <button title="Tháng trước" onClick={() => setMonth(nextMonth(month, -1))}><ChevronLeft /></button>
        <button title="Tháng sau" disabled={month >= today.slice(0, 7)}
          onClick={() => setMonth(nextMonth(month, 1))}><ChevronRight /></button>
      </div>
      <Dates key={month} {...props} month={month} dates={calendarDays(month)} />
      {(month !== today.slice(0, 7) || day !== today) &&
        <button className="jr-today" onClick={() => select(today)}>Về hôm nay</button>}
    </section>
  );
}

function CalendarDrawing() {
  return <svg className="jr-desk-calendar" viewBox="0 0 62 62" fill="none" stroke="#292925"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.65" aria-hidden="true">
    <ellipse cx="30" cy="54" rx="27" ry="3" fill="#eeeae0" stroke="none" />
    <g transform="rotate(-5 30 31)">
      <path d="M11 12h39q3 0 3 3l4 35H12Z" fill="#e8dfc9" />
      <path d="M10 14q0-3 4-3h36q3 0 3 3l-4 35q0 3-3 3H8q-3 0-3-3Z" fill="#fffdf8" />
      <path d="M9 22l1-8q0-3 4-3h36q3 0 3 3l-1 8Z" fill="#ffe7ac" />
      {[18, 31, 44].map(x => <g key={x}>
        <circle cx={x} cy="16" r="1.5" fill="#fff" />
        <path d={`M${x} 16c-2-12 5-13 5-6`} />
      </g>)}
      <g transform="skewX(-6)" stroke="none">
        {[null, '#f7c7c0', null, null, '#bce7ce', null, null, '#c3dcf7', null, '#d9cef2', '#ffe199', null].map((fill, i) =>
          <rect key={i} x={16 + i % 4 * 9} y={26 + Math.floor(i / 4) * 8} width="5.7" height="5.3" rx="1.6" fill={fill ?? '#e6e4dd'} />)}
      </g>
      <path d="M5 49h20m3 0h7" strokeWidth="1" />
    </g>
    <path d="M53 32q.5 7 6 7-6 .5-6 7-.5-6-6-7 6 0 6-7Z" fill="#ffdc80" strokeWidth="1.25" />
  </svg>;
}

interface WeekProps extends CalendarProps {
  openCalendar: () => void;
}

export function Week({ openCalendar, ...props }: WeekProps) {
  const { today, day, select } = props;
  const start = monday(day);
  const next = shift(day, 7);
  return (
    <section className="jr-week" aria-label="Lịch tuần">
      <button className="jr-month" title="Mở lịch tháng" aria-haspopup="dialog" onClick={openCalendar}>
        <CalendarDrawing />Tháng {Number(day.slice(5, 7))}
      </button>
      <div className="jr-days">
        <Dates {...props} dates={Array.from({ length: 7 }, (_, i) => shift(start, i))} />
      </div>
      <div className="jr-week-nav jr-row">
        <button title="Tuần trước" onClick={() => select(shift(day, -7))}><ChevronLeft /></button>
        <button title="Tuần sau" disabled={shift(start, 7) > today}
          onClick={() => select(next > today ? today : next)}><ChevronRight /></button>
      </div>
    </section>
  );
}
