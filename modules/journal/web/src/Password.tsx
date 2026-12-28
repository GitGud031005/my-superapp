import { useRef, useState } from 'react';
import { FileLock2, FolderOpen, LockKeyhole } from 'lucide-react';
import type { Source } from './database';
import { fileMessage } from './diaryFile';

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
  const [busy, setBusy] = useState(false);
  const target = chosen ?? (source.mode === 'file' ? source.header.handle : undefined);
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
      const fields = new FormData(e.currentTarget);
      const password = String(fields.get('password'));
      if (setup && password.trim().length < 8) return setError('Cần ít nhất 8 ký tự.');
      if (setup && password !== fields.get('repeat')) return setError('Hai mật khẩu chưa khớp.');
      setBusy(true);
      setError('');
      try {
        await access(password, chosen);
      } catch (reason) {
        setError(fileMessage(reason));
      } finally {
        setBusy(false);
      }
    }}>
      {setup && <div className="jr-notice">
        <p>{source.mode === 'migrate'
          ? 'Đặt mật khẩu để mã hóa nhật ký cũ và tiếp tục viết trên máy này.'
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
