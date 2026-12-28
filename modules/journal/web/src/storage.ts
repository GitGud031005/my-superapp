import { useCallback, useEffect, useRef, useState } from 'react';
import { readSource, StaleSession, type Source, type Session, type Settings } from './database';
import { encryptedBackup, fileMessage, openDiary, saveDiary, verifyDraft } from './diaryFile';
import { blank, moods, plainText, written, type Entries, type Entry } from './journal';

const idleTime = 5 * 60 * 1000;

export function useJournal() {
  const [session, setSession] = useState<Session | null>();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState('');
  const [persistent, setPersistent] = useState<boolean>();
  const [backupError, setBackupError] = useState('');
  const [version, setVersion] = useState(0);
  const [source, setSource] = useState<Source>();
  const delay = useRef<number | undefined>(undefined);
  const flushNow = useRef<() => void>(() => {});
  const connecting = useRef(false);
  const current = useRef<Session | null>(null);
  const dirty = useRef(false);
  const pending = useRef<Promise<void> | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const locked = useRef(false);

  const display = useCallback((value: Session | null) => {
    current.current = value;
    locked.current = value === null;
    setSession(value);
    setBackupError('');
    if (value) setSource({ mode: 'local', header: value.header });
    setStatus('ready');
    setVersion(n => n + 1);
  }, []);

  const lock = useCallback((broadcast = true) => {
    if (!current.current) return;
    // Hide immediately, even if storage is full. Preserve unsaved edits for retry.
    if (dirty.current || pending.current) {
      locked.current = true;
      setSession(null);
      flushNow.current();
    } else display(null);
    if (broadcast) channel.current?.postMessage('lock');
  }, [display]);

  useEffect(() => {
    let active = true;
    let request = 0;
    async function refresh() {
      const token = ++request;
      try {
        const value = await readSource();
        if (active && request === token && !dirty.current && !pending.current && !connecting.current) {
          setSource(value);
          display(null);
        }
      } catch {
        if (active && !current.current) setStatus('error');
      }
    }
    void refresh();
    const bus = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('dream-diary');
    channel.current = bus;
    if (bus) bus.onmessage = ({ data }) => {
      if (connecting.current) return;
      if (data === 'lock') {
        if (current.current) lock(false);
        else void refresh();
      } else if (data === 'refresh' && !dirty.current && !pending.current) void refresh();
    };
    function warn(event: BeforeUnloadEvent) {
      if (pending.current || dirty.current || connecting.current) event.preventDefault();
    }
    function onHidden() {
      if (document.hidden) flushNow.current();
    }
    window.addEventListener('beforeunload', warn);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      active = false;
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('visibilitychange', onHidden);
      flushNow.current();
      bus?.close();
      channel.current = null;
    };
  }, [display, lock]);

  const protectedJournal = !!session;
  useEffect(() => {
    if (!protectedJournal) return;
    let timer: number;
    let deadline = Date.now() + idleTime;
    const hide = () => lock();
    function reset() {
      if (Date.now() >= deadline) return lock();
      deadline = Date.now() + idleTime;
      window.clearTimeout(timer);
      timer = window.setTimeout(hide, idleTime);
    }
    function check() {
      if (Date.now() >= deadline) lock();
    }
    reset();
    window.addEventListener('pointerdown', reset);
    window.addEventListener('keydown', reset);
    window.addEventListener('focus', check);
    window.addEventListener('pagehide', hide);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', reset);
      window.removeEventListener('keydown', reset);
      window.removeEventListener('focus', check);
      window.removeEventListener('pagehide', hide);
      document.removeEventListener('visibilitychange', check);
    };
  }, [protectedJournal, lock]);

  // Coalesce edits while a write is in flight. Failed changes stay in memory for retry.
  async function flush() {
    while (current.current && dirty.current) {
      dirty.current = false;
      try {
        const header = await saveDiary(current.current);
        current.current = { ...current.current, header };
        setSource({ mode: 'local', header });
      } catch (error) {
        dirty.current = true;
        setFailed(fileMessage(error));
        break;
      }
    }
    pending.current = null;
    setSaving(false);
    if (dirty.current) return;
    channel.current?.postMessage('refresh');
    if (locked.current) display(null);
  }

  function retry() {
    window.clearTimeout(delay.current);
    delay.current = undefined;
    if (pending.current || !dirty.current) return;
    setFailed('');
    setSaving(true);
    pending.current = flush();
  }

  function update(value: Session) {
    current.current = value;
    setSession(value);
    dirty.current = true;
    if (!pending.current) {
      setSaving(true);
      window.clearTimeout(delay.current);
      delay.current = window.setTimeout(retry, 600);
      flushNow.current = () => { if (delay.current !== undefined) retry(); };
    }
  }

  function change(day: string, patch: Partial<Entry>) {
    const data = current.current;
    if (!data) return;
    const entry = { ...(data.entries[day] ?? blank), ...patch };
    const entries = { ...data.entries };
    if (written(entry) || entry.mood !== undefined || entry.bookmarked) entries[day] = entry;
    else delete entries[day];
    update({ ...data, entries });
  }

  function configure(patch: Partial<Settings>) {
    const data = current.current;
    if (data) update({ ...data, settings: { ...data.settings, ...patch } });
  }

  async function access(password: string, file?: File) {
    if (!source || connecting.current || pending.current) throw new StaleSession();
    connecting.current = true;
    try {
      if (dirty.current) {
        const draft = current.current;
        if (!draft || file) throw new StaleSession();
        await verifyDraft(draft, password);
        display(draft);
        return;
      }
      display(await openDiary(source, password, file));
      if (source.mode !== 'local') channel.current?.postMessage('refresh');
      void requestPersistence().then(setPersistent);
    } finally {
      connecting.current = false;
    }
  }

  async function backup() {
    const draft = current.current;
    if (!draft || locked.current) return;
    setBackupError('');
    try {
      const bytes = await encryptedBackup(draft);
      if (!locked.current) downloadBackup(bytes);
    } catch {
      setBackupError('Không tạo được bản sao. Hãy thử lại trước khi đóng trang.');
    }
  }

  return { session, status, persistent, backupError, backup, saving, failed, retry, version, change, configure, lock, source, access };
}

async function requestPersistence() {
  try {
    return !!(await navigator.storage?.persisted?.() || await navigator.storage?.persist?.());
  } catch {
    return false;
  }
}

export function download(entries: Entries) {
  const pages = Object.keys(entries).sort().map(day => {
    const entry = entries[day];
    const mood = entry.mood === undefined ? '' : moods[entry.mood];
    return [day, mood, entry.title, plainText(entry.content)].filter(Boolean).join('\n');
  });
  downloadBlob(new Blob([pages.join('\n\n———\n\n')], { type: 'text/plain;charset=utf-8' }), 'Dream Diary 2.0.txt');
}

export function downloadBackup(bytes: Uint8Array<ArrayBuffer>) {
  downloadBlob(new Blob([bytes], { type: 'application/octet-stream' }), 'Dream Diary.dream');
}

function downloadBlob(blob: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
