import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  Bookmark, Download, Ellipsis, LayoutGrid, LockKeyhole, Maximize2, Minimize2,
  Search, Trash2, X, CalendarDays, FileLock2, Settings2, type LucideIcon,
} from 'lucide-react';
import { Face, Moon } from './Artwork';
import { DailyDrawing } from './DailyDrawing';
import { Calendar, Week } from './Calendar';
import { Writer } from './Writer';
import { MemoryMark, Year, Lines, Throwback } from './Memories';
import { anniversaries, memoryTitles } from './lookback';
import { FileAccess } from './Password';
import { blank, dateKey, hasPhoto, localDate, moods, plainText, weekdays, type Entries } from './journal';
import { download, useJournal } from './storage';
import '@fontsource-variable/lora';
import '@fontsource-variable/manrope';
import './journal.css';
import './details.css';

function Modal({ kind, close, children, dialog, action }: {
  action?: ReactNode;
  kind: keyof typeof modals; close: () => void; children: ReactNode; dialog: RefObject<HTMLDialogElement | null>;
}) {
  const title = modals[kind];
  const Icon = icons[kind];
  // Close before React removes the dialog so the browser can restore focus.
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, [dialog]);
  useLayoutEffect(() => {
    const element = dialog.current!;
    const search = element.querySelector<HTMLInputElement>('input[type=search]');
    (search ?? element.querySelector('button'))?.focus({ preventScroll: true });
  }, [kind, dialog]);
  return (
    <dialog ref={dialog} onCancel={event => { event.preventDefault(); close(); }} aria-label={title}
      data-kind={kind}
      onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="jr-modal" key={kind} data-kind={kind}>
        <div className="jr-row jr-modal-heading">
          {Icon ? <span className="jr-medallion"><Icon /></span> : <MemoryMark kind={kind === 'year' || kind === 'lines' ? kind : 'memories'} />}
          <h2>{title}</h2>
          {action}
          <button title="Đóng" onClick={close}><X /></button>
        </div>
        <div className="jr-modal-body">{children}</div>
      </div>
    </dialog>
  );
}

function searchKey(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd');
}

function Library({ entries, bookmarks, select }: {
  entries: Entries; bookmarks: boolean; select: (key: string) => void;
}) {
  const [query, setQuery] = useState('');
  const keyword = searchKey(query.trim());
  const matches = Object.keys(entries).sort().reverse().filter(day => {
    const entry = entries[day];
    if (bookmarks && !entry.bookmarked) return false;
    return !keyword || searchKey([entry.title, plainText(entry.content), day.split('-').reverse().join('/')].join(' ')).includes(keyword);
  });
  return (
    <>
      <input type="search" value={query} onChange={e => setQuery(e.target.value)}
        placeholder="Ngày hoặc từ khóa…" aria-label="Từ khóa" />
      <div className="jr-results" role="region" aria-label="Kết quả tìm kiếm">
        {!matches.length && <p role="status">{keyword ? 'Không tìm thấy trang phù hợp.' :
          bookmarks ? 'Bạn chưa đánh dấu trang nào.' : 'Bạn chưa có trang nhật ký nào.'}</p>}
        {matches.map(day => {
          const entry = entries[day];
          return (
            <button key={day} onClick={() => select(day)}>
              {entry.mood !== undefined && <Face mood={entry.mood} />}
              <span>
                {day.split('-').reverse().join('/')}
                <strong>{entry.title.trim() || plainText(entry.content) || (hasPhoto(entry.content) ? 'Ảnh nhật ký' : 'Không có tiêu đề')}</strong>
              </span>
              {entry.bookmarked && <Bookmark fill="currentColor" />}
            </button>
          );
        })}
      </div>
    </>
  );
}

const modals = {
  ...memoryTitles,
  search: 'Tìm kiếm nhật ký', bookmarks: 'Đã đánh dấu',
  dates: 'Chọn ngày', options: 'Tùy chọn nhật ký', remove: 'Xóa trang nhật ký?',
};

const icons: Partial<Record<keyof typeof modals, LucideIcon>> = {
  search: Search, bookmarks: Bookmark, dates: CalendarDays, options: Settings2, remove: Trash2,
};

const reminderKey = 'journal.lastMemoryDay';
function firstVisit(entries: Entries, today: string) {
  if (!anniversaries(entries, today).length) return null;
  return localStorage.getItem(reminderKey) === today ? null : 'memories';
}

export default function Journal() {
  const journal = useJournal();
  if (!journal.session) return (
    <div className="jr jr-locked" lang="vi">
      <title>Dream Diary 2.0</title>
      <section>
        <div className="jr-brand"><Moon />Dream Diary 2.0</div>
        <DailyDrawing day={new Date().getDate()} />
        {journal.failed && <p role="alert">Có thay đổi chưa lưu. Hãy mở khóa và thử lưu lại trước khi đóng trang.</p>}
        {journal.status === 'loading' ? <p>Đang mở nhật ký…</p> :
          journal.status === 'error' ? <p role="alert">Không thể mở dữ liệu. Hãy kiểm tra quyền lưu trữ của trình duyệt rồi tải lại trang.</p> :
            journal.source && <FileAccess key={`${journal.source.mode}-${journal.source.header.revision}`}
              source={journal.source} access={journal.access} saving={journal.saving} failed={!!journal.failed} />}
        <a href="/">Trang chủ</a>
      </section>
    </div>
  );
  return <OpenDiary key={journal.session.header.vaultId} journal={journal} />;
}

function OpenDiary({ journal }: { journal: ReturnType<typeof useJournal> }) {
  const { version, change, configure, failed, saving, retry, lock } = journal;
  const { entries, settings: { labels } } = journal.session!;
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [today, setToday] = useState(() => dateKey(new Date()));
  const [day, setDay] = useState(today);
  const [calendarMonth, setCalendarMonth] = useState(today.slice(0, 7));
  const [modal, setModal] = useState<keyof typeof modals | null>(() => firstVisit(entries, today));
  useEffect(() => {
    if (modal === 'memories' && day === today) {
      try { localStorage.setItem(reminderKey, today); } catch { /* A full store cannot remember dismissal. */ }
    }
  }, [modal, day, today]);
  function openMonth(month: string) {
    setCalendarMonth(month);
    setModal('dates');
  }
  const [focus, setFocus] = useState(false);
  const [reset, setReset] = useState(0);
  const entry = entries[day] ?? blank;
  const date = localDate(day);
  const count = plainText(entry.content).match(/\S+/g)?.length ?? 0;

  useEffect(() => {
    const update = () => setToday(dateKey(new Date()));
    const timer = window.setInterval(update, 60000);
    window.addEventListener('focus', update);
    function shortcut(event: KeyboardEvent) {
      if (event.key === 'Escape' && !modal) setFocus(false);
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (!modal) setModal('search');
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
      window.removeEventListener('keydown', shortcut);
    };
  }, [modal]);

  function dismiss(after?: () => void) {
    const element = dialog.current;
    if (element?.hasAttribute('data-exit')) return;
    const finish = () => { setModal(null); after?.(); };
    if (!element?.getAnimations) return finish();
    element.setAttribute('data-exit', '');
    const motion = element.getAnimations();
    if (!motion.length) return finish();
    void Promise.allSettled(motion.map(animation => animation.finished)).then(finish);
  }

  function selectMemory(target: string) {
    dismiss(() => {
      setDay(target);
      requestAnimationFrame(() => {
        heading.current?.focus({ preventScroll: true });
        heading.current?.scrollIntoView?.({ block: 'nearest' });
      });
    });
  }
  const expandLabel = focus ? 'Thoát chế độ tập trung' : 'Chế độ tập trung';

  return (
    <div className={focus ? 'jr jr-focus' : 'jr'} lang="vi">
      <title>Dream Diary 2.0</title>
      <header className="jr-top">
        <div className="jr-wrap jr-row">
          <div className="jr-brand"><Moon />Dream Diary 2.0</div>
          <nav aria-label="Dream Diary 2.0" className="jr-utilities">
            <button title="Tìm kiếm" onClick={() => setModal('search')}><Search /></button>
            <button title="Đã đánh dấu" onClick={() => setModal('bookmarks')}>
              <Bookmark />
            </button>
            <span className="jr-divider" />
            <button title="Khóa ngay" onClick={() => lock()}><LockKeyhole /></button>
            <a href="/" title="Trang chủ" aria-label="Trang chủ"><LayoutGrid /></a>
          </nav>
        </div>
      </header>
      <article className="jr-wrap jr-paper">
        {!focus && <Week day={day} today={today} entries={entries} select={setDay} openCalendar={() => openMonth(day.slice(0, 7))} />}
        <div className="jr-heading">
          <div key={day}>
            <div className="jr-weekday">
              {weekdays[(date.getDay() + 6) % 7]}
              {!focus && <button className="jr-post-link" aria-haspopup="dialog" aria-label={memoryTitles.memories}
                title={memoryTitles.memories} onClick={() => setModal('memories')}>
                <svg className="jr-trail" viewBox="0 0 46 20" aria-hidden="true" fill="none">
                  <path d="M2 12C12 20 29 9 23 5S15 20 43 8" stroke="currentColor" strokeWidth="1.2"
                    strokeDasharray="2 3" strokeLinecap="round" />
                </svg>
                <MemoryMark kind="memories" /><span>{memoryTitles.memories}</span>
              </button>}
            </div>
            <h1 ref={heading} tabIndex={-1}>{date.getDate()} tháng {date.getMonth() + 1}, {date.getFullYear()}</h1>
          </div>
          <DailyDrawing key={`drawing-${day}`} day={date.getDate()} />
        </div>
        <div className="jr-row jr-meta">
          <span>Cảm xúc</span>
          <div className="jr-faces" role="group" aria-label="Cảm xúc">
            {moods.map((mood, i) => (
              <button key={mood} title={mood} aria-pressed={entry.mood === i}
                onClick={() => change(day, { mood: entry.mood === i ? undefined : i })}>
                <Face mood={i} />
              </button>
            ))}
          </div>
          <button title={entry.bookmarked ? 'Bỏ đánh dấu' : 'Đánh dấu trang'} aria-pressed={entry.bookmarked}
            onClick={() => change(day, { bookmarked: !entry.bookmarked })}>
            <Bookmark fill={entry.bookmarked ? 'currentColor' : 'none'} />
          </button>
          <button title={expandLabel} onClick={() => setFocus(!focus)}>{focus ? <Minimize2 /> : <Maximize2 />}</button>
          <button title="Tùy chọn" onClick={() => setModal('options')}><Ellipsis /></button>
        </div>
        <Writer key={`${day}:${version}:${reset}`} entry={entry} change={patch => change(day, patch)}
          openLines={focus ? undefined : () => setModal('lines')} />
        <footer className="jr-foot">
          <span className="jr-count">{count} từ</span>
          <div className="jr-save">
          {failed ? <span role="alert">{failed} <button onClick={retry}>Thử lại</button>
            <button onClick={journal.backup}>Sao lưu bản nháp</button>{journal.backupError}</span> :
            saving ? <span>Đang lưu…</span> :
            <span title="Đã lưu trên máy này" aria-label="Đã lưu và mã hóa trên máy"><FileLock2 />Đã mã hóa</span>}
          </div>
        </footer>
      </article>
      {modal && (
        <Modal kind={modal} dialog={dialog} close={() => dismiss()} action={
          modal === 'dates' ? <button className="jr-calendar-switch" onClick={() => setModal('year')}>
            <MemoryMark kind="year" />{memoryTitles.year}
          </button> : modal === 'year' && <button className="jr-calendar-switch" onClick={() => setModal('dates')}>
            <CalendarDays />Lịch tháng
          </button>
        }>
          {modal === 'year' && <Year day={day} today={today} entries={entries} select={selectMemory}
            month={calendarMonth} openMonth={openMonth} />}
          {modal === 'lines' && <Lines entries={entries} labels={labels} setLabels={labels => configure({ labels })} select={selectMemory} />}
          {modal === 'memories' && <Throwback day={day} entries={entries} select={selectMemory} />}
          {modal === 'dates' && <Calendar day={day} today={today} entries={entries} select={selectMemory}
            month={calendarMonth} setMonth={setCalendarMonth} />}
          {(modal === 'search' || modal === 'bookmarks') &&
            <Library entries={entries} bookmarks={modal === 'bookmarks'} select={selectMemory} />}
          {modal === 'options' && <>
            <div className="jr-file-name"><FileLock2 /><strong>Đã mã hóa trên máy này</strong></div>
            <p>Nhật ký tự khóa sau 5 phút không hoạt động.</p>
            <button className="jr-action" onClick={() => { setModal(null); lock(); }}><LockKeyhole /> Khóa ngay</button>
            <button className="jr-action" onClick={journal.backup}><Download /> Sao lưu mã hóa (.dream)</button>
            <small>{journal.persistent === false && 'Trình duyệt chưa đảm bảo lưu lâu dài. '}
              Sao lưu cả ảnh và bài viết trước khi xóa dữ liệu trang web hoặc đổi trình duyệt. Dùng mật khẩu hiện tại để khôi phục.</small>
            {journal.backupError && <p role="alert">{journal.backupError}</p>}
            <button className="jr-action" disabled={!Object.keys(entries).length} onClick={() => download(entries)}>
              <Download /> Tải văn bản (.txt)
            </button>
            <small>Tệp văn bản không chứa ảnh và không được mã hóa.</small>
            <button className="jr-action jr-danger" disabled={!entries[day]} onClick={() => setModal('remove')}>
              <Trash2 /> Xóa trang này
            </button>
          </>}
          {modal === 'remove' && <>
            <p>Toàn bộ nội dung ngày {day.split('-').reverse().join('/')} sẽ bị xóa. Bạn sẽ không thể hoàn tác.</p>
            <div className="jr-row">
              <button className="jr-action" onClick={() => dismiss()}>Hủy</button>
              <button className="jr-action jr-danger" onClick={() => {
                change(day, { ...blank, mood: undefined, content: undefined });
                setReset(reset + 1);
                dismiss();
              }}>Xóa trang</button>
            </div>
          </>}
        </Modal>
      )}
    </div>
  );
}
