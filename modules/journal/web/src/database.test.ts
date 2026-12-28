// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { database, defaultLabels, derive, readSource, StaleSession } from './database';
import { hasPhoto, written } from './journal';
import { backupBeforeMigration, encryptedBackup, openDiary, saveDiary, verifyDraft } from './diaryFile';

const day = '2024-02-29';
const entry = {
  title: 'Đêm nhiều sao', bookmarked: true, mood: 2,
  content: { type: 'doc', content: [{ type: 'photo', attrs: { src: 'data:image/webp;base64,AAAA' } }] },
};

beforeEach(() => {
  const local = { ['journal.v1.day.' + day]: JSON.stringify(entry), 'journal.v1.goal': '3', other: 'keep' };
  vi.stubGlobal('localStorage', Object.assign(local, {
    getItem: (id: string) => Reflect.get(local, id) ?? null,
    removeItem: (id: string) => Reflect.deleteProperty(local, id),
  }));
});

afterEach(async () => {
  vi.unstubAllGlobals();
  const db = await database();
  await db.clear('pages');
  await db.clear('header');
});

async function migration(password?: string) {
  const source = await readSource(password);
  if (source.mode !== 'migrate') throw new Error('Expected legacy journal');
  return source;
}

it('reads the old journal without creating a browser copy or deleting the original', async () => {
  const data = await migration();
  expect(data.entries[day]).toEqual(entry);
  expect(data.settings.goal).toBe(3);
  expect(localStorage.getItem('journal.v1.day.' + day)).toBe(JSON.stringify(entry));
  expect(written({ ...entry, title: '' })).toBe(true);
  expect(hasPhoto(entry.content)).toBe(true);
  const db = await database();
  expect(await db.count('pages')).toBe(0);
  expect(await db.count('header')).toBe(0);
});

it('preserves an encrypted legacy database until its password is verified and keeps that password', async () => {
  localStorage.removeItem('journal.v1.day.' + day);
  localStorage.removeItem('journal.v1.goal');
  const db = await database();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await derive('old password', salt);
  const encoder = new TextEncoder();
  await db.put('header', { revision: 4, salt }, 'state');
  const labels = ['Gia đình', ...defaultLabels.slice(1)];
  for (const [id, record] of Object.entries({ settings: { goal: 4, labels }, [day]: entry })) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(id) },
      key, encoder.encode(JSON.stringify(record)));
    await db.put('pages', { iv, bytes }, id);
  }
  expect((await readSource()).mode).toBe('unlock');
  await expect(readSource('incorrect password')).rejects.toThrow();
  expect(await db.count('pages')).toBe(2);
  const moved = await openDiary(await readSource(), 'old password');
  expect(await db.getAllKeys('pages')).toEqual(['diary']);
  expect(moved.header.revision).toBe(5);
  const reopened = await openDiary(await readSource(), 'old password');
  expect(reopened.settings.labels).toEqual(labels);
  expect(reopened.entries[day]).toEqual(entry);
});

it('does not discard invalid legacy data', async () => {
  const key = 'journal.v1.day.' + day;
  Reflect.set(localStorage, key, '{broken');
  await expect(readSource()).rejects.toThrow();
  expect(localStorage.getItem(key)).toBe('{broken');
  expect(await (await database()).get('header', 'state')).toBeUndefined();
});

it('persists only one encrypted record and rejects stale writes', async () => {
  const password = 'sample password';
  const first = await openDiary(await migration(), password);
  const db = await database();
  expect(await db.getAllKeys('pages')).toEqual(['diary']);
  const record = await db.get('pages', 'diary');
  if (!record || !('ciphertext' in record)) throw new Error('Missing ciphertext');
  const raw = new TextDecoder().decode(record.ciphertext);
  expect(raw.startsWith('DREAM001')).toBe(true);
  for (const secret of [day, entry.title, 'data:image', password, defaultLabels[0]]) expect(raw).not.toContain(secret);
  expect(await db.get('header', 'state')).toEqual({ revision: 1, vaultId: expect.any(String) });
  expect(localStorage.getItem('journal.v1.day.' + day)).toBeNull();
  expect(localStorage.getItem('journal.v1.goal')).toBeNull();
  expect(localStorage.getItem('other')).toBe('keep');
  const source = await readSource();
  expect(source.mode).toBe('local');
  await expect(openDiary(source, 'wrong password')).rejects.toThrow();
  const reopened = await openDiary(source, password);
  expect(reopened.entries[day]).toEqual(entry);
  expect(reopened.settings.goal).toBe(3);
  reopened.entries[day].title = 'Ảnh mới';
  reopened.header = await saveDiary(reopened);
  await expect(saveDiary(first)).rejects.toBeInstanceOf(StaleSession);
  expect((await openDiary(await readSource(), password)).entries[day].title).toBe('Ảnh mới');
  await expect(verifyDraft(reopened, 'wrong password')).rejects.toThrow();
  await verifyDraft(reopened, password);
  await db.clear('pages');
  await db.clear('header');
  await expect(saveDiary(reopened)).rejects.toBeInstanceOf(StaleSession);
}, 30000);

it('imports the linked file once with read access and never writes to the original', async () => {
  const password = 'old password';
  const data = await openDiary(await migration(), password);
  const file = new File([await encryptedBackup(data)], 'Test.dream');
  const db = await database();
  await db.clear('pages');
  await db.clear('header');
  const requestPermission = vi.fn().mockResolvedValueOnce('denied').mockResolvedValue('granted');
  const handle = { requestPermission, getFile: async () => file } as unknown as FileSystemFileHandle;
  const source = { mode: 'file' as const, header: { revision: 0, handle } };
  await expect(openDiary(source, password)).rejects.toThrow(/cho phép/);
  await expect(openDiary(source, 'wrong password')).rejects.toThrow();
  expect(await db.count('pages')).toBe(0);
  const imported = await openDiary(source, password);
  expect(requestPermission).toHaveBeenCalledWith({ mode: 'read' });
  expect(imported.entries[day]).toEqual(entry);
  expect((await readSource()).mode).toBe('local');
  expect(await db.get('header', 'state')).not.toHaveProperty('handle');
  expect((await openDiary(await readSource(), password)).entries[day]).toEqual(entry);
  await expect(openDiary(await readSource(), password, file)).rejects.toBeInstanceOf(StaleSession);
});

it('does not delete an entry changed during migration', async () => {
  const data = await migration();
  const updated = JSON.stringify({ ...entry, title: 'Mới hơn' });
  Reflect.set(localStorage, 'journal.v1.day.' + day, updated);
  await expect(openDiary(data, 'file password')).rejects.toBeInstanceOf(StaleSession);
  expect(localStorage.getItem('journal.v1.day.' + day)).toBe(updated);
  expect(await (await database()).count('header')).toBe(0);
});

it('rolls back the entire migration if writing the header fails', async () => {
  const data = await migration();
  const put = IDBObjectStore.prototype.put;
  const mock = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value, key) {
    if (this.name === 'header') throw new DOMException('Full', 'QuotaExceededError');
    return put.call(this, value, key);
  });
  try {
    await expect(openDiary(data, 'file password')).rejects.toHaveProperty('name', 'QuotaExceededError');
    expect(await (await database()).count('pages')).toBe(0);
    expect((await migration()).entries[day]).toEqual(entry);
  } finally { mock.mockRestore(); }
});

it('returns a restorable encrypted copy of unprotected entries without changing the original', async () => {
  const source = await migration();
  const password = 'recovery test';
  await expect(backupBeforeMigration(source, 'short')).rejects.toThrow();
  const bytes = await backupBeforeMigration(source, password);
  expect(new TextDecoder().decode(bytes)).not.toContain(entry.title);
  const db = await database();
  expect(await db.count('header')).toBe(0);
  expect(await db.count('pages')).toBe(0);
  expect(await migration()).toEqual(source);
  // Simulate restoring on a separate empty origin.
  localStorage.removeItem('journal.v1.day.' + day);
  localStorage.removeItem('journal.v1.goal');
  const file = new File([bytes], 'Dream Diary.dream');
  const restored = await openDiary(await readSource(), password, file);
  expect(restored.entries[day]).toEqual(entry);
  expect(restored.settings.goal).toBe(3);
  await expect(backupBeforeMigration(await readSource(), password)).rejects.toBeInstanceOf(StaleSession);
});
