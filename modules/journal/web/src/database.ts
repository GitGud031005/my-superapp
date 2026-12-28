import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Entries, Entry } from './journal';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const iterations = 600_000;
const legacyPrefix = 'journal.v1.day.';
const legacyGoal = 'journal.v1.goal';
export const defaultLabels = ['Điều đáng nhớ', 'Điều biết ơn', 'Suy nghĩ', 'Bài học', 'Yêu thương'];

export interface Settings {
  goal: number;
  labels: string[];
}

export interface Header {
  revision: number;
  vaultId?: string;
  salt?: Uint8Array<ArrayBuffer>;
  handle?: FileSystemFileHandle;
}

interface Sealed {
  iv: Uint8Array<ArrayBuffer>;
  bytes: ArrayBuffer;
}

interface DiaryDB extends DBSchema {
  header: { key: 'state'; value: Header };
  pages: { key: string; value: Entry | Settings | Sealed | { ciphertext: Uint8Array<ArrayBuffer> } };
}

export interface DiaryData {
  entries: Entries;
  settings: Settings;
}

export type LocalHeader = { revision: number; vaultId: string };
export type Setup = DiaryData & { header: Header; mode: 'create' | 'migrate'; legacy: Map<string, string> };
export type Source = Setup | { mode: 'unlock'; header: Header }
  | { mode: 'file'; header: Header & { handle: FileSystemFileHandle } }
  | { mode: 'local'; header: LocalHeader };

export interface Session extends DiaryData {
  header: LocalHeader;
  key: CryptoKey;
  salt: Uint8Array<ArrayBuffer>;
}

let connection: Promise<IDBPDatabase<DiaryDB>> | undefined;

export function database() {
  return connection ??= openDB<DiaryDB>('dream-diary', 1, {
    upgrade(db) {
      db.createObjectStore('header');
      db.createObjectStore('pages');
    },
    terminated() { connection = undefined; },
  });
}

export async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

async function read(id: string, record: DiaryDB['pages']['value'], key?: CryptoKey) {
  if (!record || 'ciphertext' in record) throw new Error('Invalid legacy journal');
  if (!key && !('bytes' in record)) return record;
  if (!key || !('bytes' in record)) throw new Error('Invalid journal record');
  const bytes = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: record.iv, additionalData: encoder.encode(id) }, key, record.bytes,
  );
  return JSON.parse(decoder.decode(bytes)) as Settings | Entry;
}

// Older versions stored one page per day. Read these only for migration.
function legacyData() {
  const keys = Object.keys(localStorage).filter(k => k.startsWith(legacyPrefix) || k === legacyGoal);
  return new Map(keys.map(k => [k, localStorage.getItem(k)!]));
}

export async function readSource(password?: string): Promise<Source> {
  const db = await database();
  const tx = db.transaction(['header', 'pages']);
  const header = await tx.objectStore('header').get('state');
  const legacy = legacyData();
  if (header && legacy.size) throw new Error('Conflicting legacy diaries');
  if (header?.vaultId) return { mode: 'local', header: { revision: header.revision, vaultId: header.vaultId } };
  if (header?.handle) return { mode: 'file', header: { ...header, handle: header.handle } };
  if (header?.salt && !password) return { mode: 'unlock', header };
  const entries: Entries = {};
  if (!header) {
    if (await tx.objectStore('pages').count()) throw new Error('Missing journal header');
    for (const [name, raw] of legacy) {
      if (name === legacyGoal) continue;
      const entry = JSON.parse(raw) as Entry;
      const day = name.slice(legacyPrefix.length);
      if (!/^\d{4}-\d\d-\d\d$/.test(day) || typeof entry?.title !== 'string' ||
          (entry.content && entry.content.type !== 'doc')) throw new Error('Invalid legacy page');
      entries[day] = entry;
    }
    const goal = Number(legacy.get(legacyGoal));
    const settings = { goal: Number.isInteger(goal) && goal >= 1 && goal <= 7 ? goal : 5, labels: defaultLabels };
    return { mode: legacy.size ? 'migrate' : 'create', header: { revision: 0 }, entries, settings, legacy };
  }

  const pages = tx.objectStore('pages');
  const [ids, values] = await Promise.all([pages.getAllKeys(), pages.getAll(), tx.done]);
  const key = header.salt ? await derive(password!, header.salt) : undefined;
  const settings = await read('settings', values[ids.indexOf('settings')], key) as Settings;
  for (const [index, id] of ids.entries()) {
    if (id !== 'settings') entries[id] = await read(id, values[index], key) as Entry;
  }
  const hasDiary = key || Object.keys(entries).length || settings.goal !== 5 ||
    settings.labels.some((label, i) => label !== defaultLabels[i]);
  return { mode: hasDiary ? 'migrate' : 'create', entries, header, settings, legacy };
}

export class StaleSession extends Error {}

export async function readVault(header: LocalHeader) {
  const tx = (await database()).transaction(['header', 'pages']);
  const [state, record] = await Promise.all([
    tx.objectStore('header').get('state'), tx.objectStore('pages').get('diary'), tx.done,
  ]);
  if (state?.vaultId !== header.vaultId || state.revision !== header.revision) throw new StaleSession();
  if (!record || !('ciphertext' in record)) throw new Error('Missing encrypted diary');
  return record.ciphertext;
}

// Compare and replace in one transaction, so another tab can never silently
// overwrite newer edits or recreate a diary after site data was cleared.
export async function writeVault(previous: Header, ciphertext: Uint8Array<ArrayBuffer>, legacy = new Map<string, string>()) {
  const db = await database();
  const tx = db.transaction(['header', 'pages'], 'readwrite', { durability: 'strict' });
  const meta = tx.objectStore('header');
  const pages = tx.objectStore('pages');
  const stored = await meta.get('state');
  if ((stored?.revision ?? 0) !== previous.revision || stored?.vaultId !== previous.vaultId) throw new StaleSession();
  if (!previous.vaultId) {
    const snapshot = legacyData();
    if (snapshot.size !== legacy.size || [...legacy].some(([key, raw]) => snapshot.get(key) !== raw)) throw new StaleSession();
  }
  const header = { vaultId: previous.vaultId ?? crypto.randomUUID(), revision: previous.revision + 1 };
  try {
    // Queue the replacement before removing any old records.
    await pages.put({ ciphertext }, 'diary');
    if (!previous.vaultId) {
      for (const id of await pages.getAllKeys()) if (id !== 'diary') await pages.delete(id);
    }
    await meta.put(header, 'state');
    await tx.done;
  } catch (error) {
    try { tx.abort(); } catch { /* The failed request may already have aborted it. */ }
    await tx.done.catch(() => {});
    throw error;
  }
  for (const [name, raw] of legacy) {
    if (localStorage.getItem(name) === raw) localStorage.removeItem(name);
  }
  return header;
}
