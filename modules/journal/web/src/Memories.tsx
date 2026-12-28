import { useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { Face } from './Artwork';
import { colors, localDate, moods, plainText, written, type Entries } from './journal';
import { anniversaries, highlights, memoryTitles, monthDays } from './lookback';

interface Props {
  day: string;
  today: string;
  entries: Entries;
  labels: string[];
  setLabels: (labels: string[]) => void;
  select: (day: string) => void;
}

const format = (day: string) => day.split('-').reverse().join('/');

export type MemoryKind = keyof typeof memoryTitles;

export function MemoryMark({ kind }: { kind: MemoryKind }) {
  return <svg className="jr-mark" viewBox="0 0 36 36" fill="none" stroke="#292724" strokeWidth="1.6"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === 'memories' ? <g transform="rotate(-9 18 18)">
      <path d="M3 15 17 4q1-1 3 0l13 11v14q0 2-2 2H5q-2 0-2-2Z" fill="#ffdfa2" />
      <path d="M8 20V9h20v12l-10 6Z" fill="#fffdf8" />
      <path d="M3 15 18 25 33 15M4 30l10-8m18 8-10-8" />
      <path d="M18 20c-10-6-2-10 0-6 2-4 10 0 0 6" fill="#ffb5a7" strokeWidth="1.2" />
    </g> : kind === 'year' ? <g transform="rotate(8 18 18)">
      <path d="M5 30C-2 18 11 2 23 5c11 2 14 14 6 18-3 2-10-3-10 3 1 8-10 9-14 4Z" fill="#fff6e7" />
      {colors.map((c, i) => <circle key={c} cx={[9, 12, 19, 26, 12][i]} cy={[21, 14, 10, 15, 28][i]} r="2.8" fill={c} strokeWidth="1.1" />)}
      <ellipse cx="20" cy="19" rx="2.5" ry="2" fill="white" />
    </g> : <g transform="rotate(-6 18 18)">
      <path d="M6 5h21v19l-7 7H6Z" fill="#e6ddff" />
      <path d="M20 31v-7h7M11 12h10m-10 5h7m-7 5h4" />
      <path d="m17 22 3-6L30 5q3-2 4 3L23 20Z" fill="#ffe6a8" />
      <path d="m20 16 3 4m5-13 4 4" />
    </g>}
  </svg>;
}

export function Throwback({ entries, day, select }: Pick<Props, 'entries' | 'day' | 'select'>) {
  const days = anniversaries(entries, day);
  const [index, setIndex] = useState(0);
  const key = days[index] ?? day;
  const entry = days.length ? entries[key] : undefined;
  const years = Number(day.slice(0, 4)) - Number(key.slice(0, 4));
  const months = years * 12 + Number(day.slice(5, 7)) - Number(key.slice(5, 7));
  const ago = day.slice(8) !== key.slice(8) ? '1 tuần' :
    months % 12 ? `${months} tháng` : `${years} năm`;
  const text = plainText(entry?.content).trim();
  return (
    <>
      <article className="jr-postcard" key={key} aria-live="polite">
        <div className="jr-postmark"><time>{format(key)}</time>
          <svg viewBox="0 0 104 54" fill="none" stroke="currentColor" aria-hidden="true">
            <circle cx="76" cy="27" r="24" /><circle cx="76" cy="27" r="20" strokeDasharray="2 3" />
            {[17, 23, 29, 35].map(y => <path key={y} transform={`translate(0 ${y})`} d="M3 0q8-5 17 0t17 0t17 0t9 1" />)}
            <path d="M78 16q1 10 10 11-9 1-10 11-1-10-10-11 9-1 10-11Z" fill="#ffdf90" />
          </svg>
        </div>
        <svg className="jr-landscape" viewBox="0 0 320 112" fill="none" stroke="#37352d"
          strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.65" aria-hidden="true">
          <circle cx="119" cy="43" r="31" fill="#ffe6a5" stroke="none" />
          <path d="M34 54q4-10 18-8c2-16 24-20 34-10q15-7 24 9 11-2 16 9Z" fill="#fff" />
          <path d="M22 60h35m5 0h9m7 0h25m155 22h40m-57 5h34" />
          <path d="M222 76q4-10 17-8 7-24 30-8 12-3 16 8 8-2 13 8Z" fill="#dceefa" />
          <path d="M19 85c57 32 124-19 92-20-26 0 11 61 72-1" strokeDasharray="4 5" />
          <path d="m142 46 114-33-55 61-18-17Z" fill="#fffbf4" />
          <path d="m183 57 4 19 11-5m-15-14 73-44-81 41Z" fill="#bde8cb" />
          <path d="m187 76 1-14 10 9Z" fill="#8bb5a0" />
          <path d="M145 72l20-10m-10 15 11-6M44 20v11m-5-6h10m221 14v10m-5-5h10" />
          <path d="M217 86q0 8-7 10 7 0 7 9 1-8 8-9-8-2-8-10Z" fill="#ffcebf" />
        </svg>
        {entry ? <>
          <div className="jr-ago">{entry.mood !== undefined && <Face mood={entry.mood} />}{ago} trước</div>
          <button className="jr-read" onClick={() => select(key)}>
            <strong>{entry.title.trim() || (text ? text : 'Ảnh nhật ký')}</strong>
            {entry.title && text && <em>{text}</em>}
            <span>Đọc lại trang này <ChevronRight /></span>
          </button>
        </> : <>
          <strong>Hẹn bạn ở những ngày sau</strong>
          <p>Chưa có kỷ niệm trùng ngày. Trang bạn viết hôm nay sẽ trở lại sau một tuần, rồi vào cùng ngày mỗi tháng và mỗi năm.</p>
        </>}
      </article>
      {days.length > 1 && <div className="jr-pager">
        <button title="Kỷ niệm trước" disabled={!index} onClick={() => setIndex(index - 1)}><ChevronLeft /></button>
        {index + 1} / {days.length}
        <button title="Kỷ niệm tiếp theo" disabled={index + 1 === days.length} onClick={() => setIndex(index + 1)}><ChevronRight /></button>
      </div>}
    </>
  );
}

const compactYear = '(max-width: 760px), (pointer: coarse)';
function watchYearLayout(update: () => void) {
  const media = window.matchMedia?.(compactYear);
  media?.addEventListener('change', update);
  return () => media?.removeEventListener('change', update);
}
function showMonths() {
  return window.matchMedia?.(compactYear).matches ?? false;
}

// The annual chart is one Tab stop. Arrow keys move by day or by month.
function moveInYear(event: KeyboardEvent<HTMLButtonElement>) {
  const cell = event.currentTarget;
  const row = cell.parentElement!;
  const column = Array.from(row.children).indexOf(cell);
  const adjacent = event.key === 'ArrowUp' ? row.previousElementSibling :
    event.key === 'ArrowDown' ? row.nextElementSibling : null;
  const target = adjacent ? adjacent.children[Math.min(column, adjacent.children.length - 1)] :
    event.key === 'ArrowLeft' ? cell.previousElementSibling :
    event.key === 'ArrowRight' ? cell.nextElementSibling : null;
  if (!event.key.startsWith('Arrow')) return;
  event.preventDefault();
  if (target instanceof HTMLButtonElement && !target.disabled) target.focus();
}

export function Year({ entries, day, today, select, month, openMonth }: Pick<Props, 'entries' | 'day' | 'today' | 'select'> & {
  month: string;
  openMonth: (month: string) => void;
}) {
  const compact = useSyncExternalStore(watchYearLayout, showMonths);
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const start = day.startsWith(year + '-') ? day : year + '-01-01';
  const months = Array.from({ length: 12 }, (_, i) => monthDays(year, i + 1));
  const yearPages = Object.keys(entries).filter(key => key.startsWith(year + '-'));
  return (
    <>
      <div className="jr-row jr-year-nav">
        <button title="Năm trước" onClick={() => setYear(year - 1)} disabled={year <= 1000}><ChevronLeft /></button>
        <strong>{year}</strong>
        <button title="Năm sau" disabled={year >= Number(today.slice(0, 4))} onClick={() => setYear(year + 1)}><ChevronRight /></button>
        <span>{yearPages.filter(key => written(entries[key])).length} ngày đã viết</span>
      </div>
      {compact ? <div className="jr-months" key={year}>
        {months.map((days, i) => {
          const month = days[0].slice(0, 7);
          const firstColumn = (localDate(days[0]).getDay() + 6) % 7 + 1;
          return <button key={month} disabled={days[0] > today}
            aria-label={`Tháng ${i + 1}, ${year}`} onClick={() => openMonth(month)}>
            <b>Tháng {i + 1} <ChevronRight /></b>
            <span aria-hidden="true">
              {days.map((key, j) => {
                const mood = entries[key]?.mood;
                return <i key={key} aria-current={key === day ? 'date' : undefined}
                  style={{ gridColumn: j === 0 ? firstColumn : undefined,
                    backgroundColor: mood !== undefined ? colors[mood] : key > today ? '#f7f7f5' : undefined }} />;
              })}
            </span>
          </button>;
        })}
      </div> : <div className="jr-year" key={year} role="group" aria-label="Dùng phím mũi tên để chọn ngày">
        <div className="jr-year-days" aria-hidden="true">
          <span />
          {Array.from({ length: 31 }, (_, i) => <span key={i}>{i + 1}</span>)}
        </div>
        {months.map((days, i) => (
          <div key={i}><b>T{i + 1}</b>
            {days.map(key => {
              const mood = entries[key]?.mood;
              const caption = mood === undefined ? format(key) : `${format(key)} · ${moods[mood]}`;
              return (
                <button key={key} title={caption} aria-label={caption} disabled={key > today}
                  tabIndex={key === start ? 0 : -1} onKeyDown={moveInYear}
                  aria-current={key === day ? 'date' : undefined}
                  style={{ backgroundColor: mood === undefined ? undefined : colors[mood] }}
                  onClick={() => select(key)} />
              );
            })}
          </div>
        ))}
      </div>}
      <div className="jr-legend">
        {moods.map((m, i) => <span key={m}><Face mood={i} />{m}</span>)}
      </div>
    </>
  );
}

export function Lines({ labels, setLabels, entries, select }: Pick<Props, 'entries' | 'labels' | 'setLabels' | 'select'>) {
  const [filter, setFilter] = useState('');
  const [edit, setEdit] = useState(false);
  const [visible, setVisible] = useState(6);
  const editButton = useRef<HTMLButtonElement>(null);
  const firstLabel = useRef<HTMLInputElement>(null);
  const editing = useRef(false);
  useLayoutEffect(() => {
    if (edit) firstLabel.current?.focus();
    else if (editing.current) editButton.current?.focus();
    editing.current = edit;
  }, [edit]);
  const lines = highlights(entries).filter(line => !filter || filter === line.color);
  if (edit) return (
    <form className="jr-labels" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      setLabels(colors.map((color, i) => String(data.get(color)).trim() || labels[i]));
      setEdit(false);
    }}>
      {colors.map((color, i) => <label key={color}>
        <i style={{ background: color }} />
        <input ref={i === 0 ? firstLabel : undefined} name={color} maxLength={32} defaultValue={labels[i]} aria-label={labels[i]} required />
      </label>)}
      <button type="button" onClick={() => setEdit(false)}>Hủy</button>
      <button type="submit" className="jr-primary">Lưu tên màu</button>
    </form>
  );
  return (
    <>
      <button className="jr-edit-labels" title="Đặt tên màu" ref={editButton} onClick={() => setEdit(true)}>
        <Pencil /><span>Đặt tên màu</span>
      </button>
      <div className="jr-legend">
        <button aria-pressed={!filter} onClick={() => { setFilter(''); setVisible(6); }}>Tất cả</button>
        {colors.map((color, i) => <button key={color} aria-pressed={filter === color}
          onClick={() => { setFilter(filter === color ? '' : color); setVisible(6); }}>
          <i style={{ background: color }} />{labels[i]}
        </button>)}
      </div>
      <div className="jr-lines" key={filter}>
        {!lines.length && <div className="jr-blank">
          <svg viewBox="0 0 210 106" width="210" fill="none" stroke="#323228" strokeWidth="1.6"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 92q89-2 180 0m-142 5h26m5 0h67" />
            <path d="m41 81 12-64 104 14-10 59Z" fill="#e3dbfc" />
            <path d="M53 28 154 13l9 61-20 12-81 6Z" fill="#fffcf4" />
            <path d="m143 86-1-11 21-1" fill="#f6e6c9" />
            <path d="m71 57 62-8" stroke={filter || colors[0]} strokeWidth="10" />
            <path d="m69 43 57-8M71 57l62-8M73 72l32-4" />
            <path d="m116 69 8-13 46-44q8-1 9 9l-45 44Z" fill="#bde8cb" />
            <path d="m124 56 10 9m30-47 9 9m-54 36 4 4M27 40q1 9 8 10-7 1-8 10-1-9-8-10 7-1 8-10ZM183 56v13m-6-6h12" fill="#ffe299" />
          </svg>
          <p>{filter ? 'Chưa có đoạn nào mang màu này.' :
            'Chọn một câu trong nhật ký rồi tô màu để lưu câu ấy ở đây.'}</p>
        </div>}
        {lines.slice(0, visible).map(({ day, color, text }, index) => (
          <button key={day + '-' + index} onClick={() => select(day)} style={{ '--paper': color } as CSSProperties}>
            <strong>{text}</strong>
            <span>{format(day)} · {labels[colors.indexOf(color)]}</span>
          </button>
        ))}
      </div>
      {lines.length > visible &&
        <button className="jr-secondary" onClick={() => setVisible(visible + 6)}>Xem thêm <ChevronDown /></button>}
    </>
  );
}
