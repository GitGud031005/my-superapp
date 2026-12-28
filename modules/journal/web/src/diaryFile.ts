import { derive, readSource, readVault, StaleSession, writeVault, type DiaryData, type Session, type Source } from './database';
import { colors } from './journal';

export class DiaryFileError extends Error {}

const encoder = new TextEncoder();
const magic = encoder.encode('DREAM001');
const saltEnd = magic.length + 16;
const ivEnd = saltEnd + 12;

// Format v1: magic, 16-byte salt, 12-byte IV, then authenticated ciphertext
// of a single UTF-8 JSON document including dates, settings and embedded photos.
async function encode(data: DiaryData, key: CryptoKey, salt: Uint8Array<ArrayBuffer>) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const json = JSON.stringify({ entries: data.entries, settings: data.settings });
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: magic }, key, encoder.encode(json),
  );
  const bytes = new Uint8Array(ivEnd + encrypted.byteLength);
  bytes.set(magic);
  bytes.set(salt, magic.length);
  bytes.set(iv, saltEnd);
  bytes.set(new Uint8Array(encrypted), ivEnd);
  return bytes;
}

async function decode(bytes: Uint8Array<ArrayBuffer>, password: string) {
  if (bytes.length <= ivEnd + 16 || !magic.every((value, i) => bytes[i] === value)) {
    throw new DiaryFileError('Tệp này không phải nhật ký Dream Diary hoặc đã bị hỏng.');
  }
  const salt = bytes.slice(magic.length, saltEnd);
  const key = await derive(password, salt);
  const clear = await crypto.subtle.decrypt({
    name: 'AES-GCM', iv: bytes.subarray(saltEnd, ivEnd), additionalData: magic,
  }, key, bytes.subarray(ivEnd));
  const { entries, settings } = JSON.parse(new TextDecoder().decode(clear)) as DiaryData;
  if (!entries || typeof entries !== 'object' || Array.isArray(entries) ||
      Object.entries(entries).some(([day, page]) => !/^\d{4}-\d\d-\d\d$/.test(day) ||
        typeof page?.title !== 'string' || (page.content && page.content.type !== 'doc')) ||
      !Number.isInteger(settings?.goal) || settings.goal < 1 || settings.goal > 7 ||
      !Array.isArray(settings.labels) || settings.labels.length !== colors.length ||
      settings.labels.some(label => typeof label !== 'string')) {
    throw new DiaryFileError('Dữ liệu trong tệp không hợp lệ.');
  }
  return { key, settings, entries, salt };
}

async function previousFile(handle: FileSystemFileHandle) {
  const file = handle as FileSystemFileHandle & { requestPermission(options: { mode: 'read' }): Promise<PermissionState> };
  if (await file.requestPermission({ mode: 'read' }) !== 'granted') {
    throw new DiaryFileError('Hãy cho phép đọc tệp cũ hoặc chọn lại bản sao .dream.');
  }
  return file.getFile();
}

export async function openDiary(source: Source, password: string, backup?: File): Promise<Session> {
  if (!password || (backup && source.mode !== 'create' && source.mode !== 'file')) throw new StaleSession();
  if (source.mode === 'local') {
    const data = await decode(await readVault(source.header), password);
    return { ...data, header: source.header };
  }

  if (backup || source.mode === 'file') {
    const file = backup ?? await previousFile(source.header.handle!);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const data = await decode(bytes, password);
    const header = await writeVault(source.header, bytes);
    return { ...data, header };
  }

  // A protected browser diary keeps its existing password during migration.
  const original = source.mode === 'unlock' ? await readSource(password) : source;
  if (original.mode !== 'migrate' && original.mode !== 'create') throw new StaleSession();
  if (source.mode === 'unlock') {
    if (!original.header.salt || original.header.revision !== source.header.revision) throw new StaleSession();
  } else if (password.trim().length < 8) throw new DiaryFileError('Cần ít nhất 8 ký tự.');
  const { bytes, key, salt } = await encryptInitial(original, password);
  if (original.mode === 'migrate') await decode(bytes, password);
  const header = await writeVault(original.header, bytes, original.legacy);
  return { entries: original.entries, settings: original.settings, header, key, salt };
}

async function encryptInitial(data: DiaryData, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(password, salt);
  return { bytes: await encode(data, key, salt), salt, key };
}

// Export the old unprotected journal without committing a migration or deleting anything.
export async function backupBeforeMigration(source: Source, password: string) {
  if (source.mode !== 'migrate' || source.header.salt) throw new StaleSession();
  if (password.trim().length < 8) throw new DiaryFileError('Cần ít nhất 8 ký tự.');
  const { bytes } = await encryptInitial(source, password);
  await decode(bytes, password);
  return bytes;
}

export function encryptedBackup(data: Session) {
  return encode(data, data.key, data.salt);
}

export async function verifyDraft(data: Session, password: string) {
  const bytes = await encode({ ...data, entries: {} }, data.key, data.salt);
  await decode(bytes, password);
}

export async function saveDiary(data: Session) {
  return writeVault(data.header, await encryptedBackup(data));
}

export function fileMessage(reason: unknown) {
  if (reason instanceof DiaryFileError) return reason.message;
  if (reason instanceof StaleSession) return 'Nhật ký đã thay đổi ở nơi khác. Hãy sao lưu bản nháp trước khi tải lại trang.';
  switch ((reason as Error)?.name) {
    case 'OperationError': return 'Sai mật khẩu hoặc dữ liệu đã bị hỏng.';
    case 'NotFoundError': return 'Không tìm thấy tệp cũ. Hãy chọn lại bản sao .dream.';
    case 'QuotaExceededError': return 'Không đủ dung lượng để lưu nhật ký trên máy.';
    case 'NotAllowedError':
    case 'SecurityError': return 'Hãy kiểm tra quyền truy cập dữ liệu của trang web.';
    default: return 'Không thể mở hoặc lưu nhật ký. Hãy kiểm tra dung lượng và quyền lưu trữ của trình duyệt.';
  }
}
