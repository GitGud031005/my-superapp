import { useRef, useState } from 'react';
import { Download, FileLock2, FolderOpen, LockKeyhole } from 'lucide-react';
import type { Source } from './database';
import { backupBeforeMigration, fileMessage } from './diaryFile';
import { written } from './journal';
import { downloadBackup } from './storage';

type Connect = (password: string, file?: File) => Promise<void>;

export function FileAccess({ source, access, saving, failed }: {
  source: Source;
  access: Connect;
  saving: boolean;
  failed: boolean;
}) {
  const [chosen, setChosen] = useState<File>();
  const picker = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [exported, setExported] = useState(false);
  const [busy, setBusy] = useState(false);
  const target = chosen ?? (source.mode === 'file' ? source.header.handle : undefined);
  const legacy = source.mode === 'migrate' ? Object.values(source.entries) : null;
  const setup = !target && (source.mode === 'create' || source.mode === 'migrate');
  const canChoose = !failed && (source.mode === 'create' || source.mode === 'file');
  if (!window.crypto?.subtle) return <p role="alert">Hãy mở trang qua HTTPS hoặc localhost để mã hóa nhật ký.</p>;

  return <>
    {target && <div className="jr-file-name"><FileLock2 /><strong>{target.name}</strong></div>}
    {target && <p>Nhật ký sẽ được nhập vào trình duyệt này. Tệp gốc vẫn giữ nguyên.</p>}
    {source.mode === 'local' && <p className="jr-unlock-hint">Nhật ký đã được mã hóa trên máy này.</p>}
    <form className="jr-password" key={target?.name ?? source.mode} onSubmit={async e => {
      e.preventDefault();
      if (busy || saving) return;
      const form = e.currentTarget;
      const backupOnly = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'backup';
      const fields = new FormData(form);
      setExported(false);
      const password = String(fields.get('password'));
      if (setup && password.trim().length < 8) return setError('Cần ít nhất 8 ký tự.');
      if (setup && password !== fields.get('repeat')) return setError('Hai mật khẩu chưa khớp.');
      setBusy(true);
      setError('');
      try {
        if (backupOnly) {
          downloadBackup(await backupBeforeMigration(source, password));
          form.reset();
          setExported(true);
        } else await access(password, chosen);
      } catch (reason) {
        setError(fileMessage(reason));
      } finally {
        setBusy(false);
      }
    }}>
      {setup && <div className="jr-notice">
        {legacy && <p><strong>Tìm thấy {legacy.length} ngày đã lưu, trong đó có {legacy.filter(written).length} ngày có bài viết hoặc ảnh.</strong></p>}
        <p>{legacy
          ? 'Đặt mật khẩu để tiếp tục viết trên máy này hoặc tải bản sao mã hóa. Tải bản sao sẽ giữ nguyên dữ liệu cũ.'
          : 'Nhật ký và ảnh được mã hóa và tự lưu trong trình duyệt trên máy này.'}</p>
        <p><strong>Không thể lấy lại mật khẩu.</strong> Hãy sao lưu trước khi xóa dữ liệu trang web hoặc đổi trình duyệt.</p>
      </div>}
      <label>{setup ? 'Mật khẩu mới' : 'Mật khẩu'}
        <input type="password" name="password" autoComplete={setup ? 'new-password' : 'current-password'}
          placeholder={setup ? 'Ít nhất 8 ký tự' : 'Nhập mật khẩu'} required />
      </label>
      {setup && <label>Nhập lại mật khẩu<input type="password" name="repeat" autoComplete="new-password" required /></label>}
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="jr-primary" disabled={busy || saving}>
        <LockKeyhole />{saving ? 'Đang lưu…' : busy ? 'Đang xử lý…' : target ? 'Nhập nhật ký' :
          setup ? source.mode === 'migrate' ? 'Mã hóa nhật ký' : 'Tạo nhật ký' : 'Mở nhật ký'}
      </button>
      {legacy && <button type="submit" value="backup" className="jr-secondary" disabled={busy || saving}>
        <Download /> Tải bản sao .dream
      </button>}
      {exported && <p role="status">Đã tạo bản sao mã hóa. Hãy kiểm tra thư mục tải xuống. Bản gốc vẫn ở đây.</p>}
    </form>
    {canChoose && <>
      <input hidden ref={picker} type="file" accept=".dream" aria-label="Chọn bản sao .dream" onChange={event => {
        const file = event.target.files?.[0];
        if (file) { setChosen(file); setError(''); }
        event.target.value = '';
      }} />
      <button type="button" disabled={busy || saving} className="jr-secondary" onClick={() => picker.current?.click()}>
        <FolderOpen />{target ? 'Chọn lại tệp .dream' : 'Khôi phục từ bản sao .dream'}
      </button>
    </>}
    {chosen && <button type="button" className="jr-secondary" disabled={busy}
      onClick={() => { setChosen(undefined); setError(''); }}>Quay lại</button>}
  </>;
}
