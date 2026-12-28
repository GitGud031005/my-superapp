import 'fake-indexeddb/auto';
import { webcrypto } from 'node:crypto';
import { database, readSource } from './database';
import { openDiary as unlockDiary } from './diaryFile';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Editor } from '@tiptap/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Journal from './index';
import { DailyDrawing } from './DailyDrawing';
import { colors, dateKey, shift } from './journal';

// jsdom exposes HTMLDialogElement without its native open/close methods.
HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
HTMLDialogElement.prototype.close ??= function () { this.open = false; };

const passphrase = 'demo password';
const password = { target: { value: passphrase } };

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
});

async function onDisk() {
  return unlockDiary(await readSource(), passphrase);
}

async function createDiary() {
  fireEvent.change(await screen.findByLabelText('Mật khẩu mới'), password);
  fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu'), password);
  fireEvent.click(screen.getByText(/^(Tạo|Mã hóa) nhật ký$/));
}

async function openDiary() {
  const source = await readSource();
  const view = render(<Journal />);
  if (source.mode === 'local') {
    fireEvent.change(await screen.findByLabelText('Mật khẩu'), password);
    fireEvent.click(screen.getByText('Mở nhật ký'));
  } else await createDiary();
  await screen.findByLabelText('Tiêu đề', {}, { timeout: 5000 });
  return view;
}

async function saved() {
  await waitFor(() => expect(screen.queryByText('Đang lưu…')).not.toBeInTheDocument(), { timeout: 5000 });
}

afterEach(async () => {
  await saved();
  const db = await database();
  await db.clear('pages');
  await db.clear('header');
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('journal', () => {
  it('creates a local diary without a picker and requests persistent storage', async () => {
    const persist = vi.fn().mockResolvedValue(false);
    Object.defineProperty(navigator, 'storage', { configurable: true, value: { persist } });
    try {
      render(<Journal />);
      await screen.findByText('Tạo nhật ký');
      expect(screen.queryByText('Chọn nơi lưu tệp')).toBeNull();
      expect(screen.queryByLabelText('Tiêu đề')).toBeNull();
      await createDiary();
      await screen.findByLabelText('Tiêu đề', {}, { timeout: 5000 });
      expect(persist).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByTitle('Tùy chọn'));
      expect(await screen.findByText(/chưa đảm bảo lưu lâu dài/)).toBeInTheDocument();
      expect(screen.getByText('Sao lưu mã hóa (.dream)')).toBeEnabled();
    } finally { Reflect.deleteProperty(navigator, 'storage'); }
  });

  it('makes a copy before migration without replacing or showing the old entries', async () => {
    const key = 'journal.v1.day.2026-02-01';
    const raw = JSON.stringify({ title: 'Riêng tư', bookmarked: false });
    localStorage.setItem(key, raw);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = vi.fn().mockReturnValue('blob:backup');
      static revokeObjectURL = vi.fn();
    });
    render(<Journal />);
    expect(await screen.findByText(/Tìm thấy 1 ngày đã lưu/)).toBeInTheDocument();
    expect(screen.queryByText('Riêng tư')).toBeNull();
    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), password);
    fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu'), password);
    fireEvent.click(screen.getByText('Tải bản sao .dream'));
    expect(await screen.findByRole('status', {}, { timeout: 5000 })).toHaveTextContent('Bản gốc vẫn ở đây');
    expect(click).toHaveBeenCalledOnce();
    expect(screen.getByLabelText('Mật khẩu mới')).toHaveValue('');
    expect(localStorage.getItem(key)).toBe(raw);
    expect(await (await database()).count('pages')).toBe(0);
  });

  it('keeps old entries on failed migration and only opens after a successful retry', async () => {
    const id = 'journal.v1.day.' + dateKey(new Date());
    const raw = JSON.stringify({ title: 'Kỷ niệm', bookmarked: false });
    localStorage.setItem(id, raw);
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => { throw new DOMException('Full', 'QuotaExceededError'); });
    render(<Journal />);
    await createDiary();
    expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toHaveTextContent('Không đủ dung lượng');
    expect(screen.queryByText('Khôi phục từ bản sao .dream')).toBeNull();
    expect(screen.queryByLabelText('Tiêu đề')).toBeNull();
    expect(localStorage.getItem(id)).toBe(raw);
    fireEvent.click(screen.getByText('Mã hóa nhật ký'));
    expect(await screen.findByLabelText('Tiêu đề', {}, { timeout: 5000 })).toHaveValue('Kỷ niệm');
    expect(localStorage.getItem(id)).toBeNull();
    expect(await (await database()).getAllKeys('pages')).toEqual(['diary']);
  });

  it('exports and restores a password-protected backup after clearing site data', async () => {
    const first = await openDiary();
    fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Ngày mới' } });
    await saved();
    const createObjectURL = vi.fn().mockReturnValue('blob:backup');
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = vi.fn();
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    fireEvent.click(screen.getByTitle('Tùy chọn'));
    fireEvent.click(screen.getByText('Sao lưu mã hóa (.dream)'));
    await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
    const blob = createObjectURL.mock.calls[0][0] as Blob;
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = reject;
      reader.readAsArrayBuffer(blob);
    });
    expect(new TextDecoder().decode(bytes)).not.toContain('Ngày mới');
    first.unmount();
    const db = await database();
    await db.clear('header');
    await db.clear('pages');
    render(<Journal />);
    const input = await screen.findByLabelText('Chọn bản sao .dream');
    fireEvent.change(input, { target: { files: [{ name: 'Test.dream', arrayBuffer: async () => bytes }] } });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), password);
    fireEvent.click(screen.getByText('Nhập nhật ký'));
    expect(await screen.findByLabelText('Tiêu đề', {}, { timeout: 5000 })).toHaveValue('Ngày mới');
  });

  it('renders 31 distinct illustrations with a consistent frame', () => {
    const scenes = Array.from({ length: 31 }, (_, i) => {
      const svg = renderToStaticMarkup(<DailyDrawing day={i + 1} />);
      expect(svg).toContain('viewBox="0 0 320 135"');
      expect(svg).toContain('<path');
      return svg;
    });
    expect(new Set(scenes).size).toBe(31);
  });

  it('follows the selected date and restarts the cycle after a leap February', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2024, 2, 1, 12));
    const { container } = await openDiary();
    const drawing = () => container.querySelector('.jr-landscape')!.innerHTML;
    const first = drawing();
    fireEvent.click(screen.getByTitle('29/02/2024'));
    expect(drawing()).not.toEqual(first);
    fireEvent.click(screen.getByTitle('Mở lịch tháng'));
    fireEvent.click(screen.getByTitle('01/02/2024'));
    expect(drawing()).toEqual(first);
  });

  it('paints only selected text, changes colors, and toggles off via swatch or pen', async () => {
    await openDiary();
    const body = screen.getByLabelText('Nội dung nhật ký') as HTMLElement & { editor: Editor };
    const pen = screen.getByLabelText('Bút đánh dấu');
    const green = screen.getByTitle('Xanh lá');
    expect(pen).toBeDisabled();
    fireEvent.click(green);
    act(() => {
      body.editor.commands.setContent('<p>Nắng qua cửa</p>');
      body.editor.commands.setTextSelection({ from: 6, to: 9 });
    });
    expect(body.querySelector('mark')).toBeNull();
    fireEvent.click(pen);
    expect(body.querySelector('mark')).toHaveTextContent('qua');
    expect(body.querySelector('mark')).toHaveAttribute('data-color', colors[1]);
    fireEvent.click(screen.getByTitle('Tím'));
    expect(body.querySelector('mark')).toHaveAttribute('data-color', colors[2]);
    fireEvent.click(screen.getByTitle('Tím'));
    expect(body.querySelector('mark')).toBeNull();

    fireEvent.click(green);
    act(() => { body.editor.commands.setTextSelection({ from: 1, to: 9 }); });
    expect(green).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(green);
    expect(body.querySelector('mark')).toHaveTextContent('Nắng qua');
    fireEvent.click(pen);
    expect(body.querySelector('mark')).toBeNull();
    expect(body).toHaveTextContent('Nắng qua cửa');
  });

  it('shows one week inline and opens the full calendar on demand', async () => {
    await openDiary();
    const week = screen.getByRole('region', { name: 'Lịch tuần' });
    expect(within(week).getAllByTitle(/^\d{2}\/\d{2}\//)).toHaveLength(7);
    expect(screen.getByTitle('Tuần sau')).toBeDisabled();
    fireEvent.click(screen.getByTitle('Tuần trước'));
    fireEvent.click(screen.getByTitle('Mở lịch tháng'));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByTitle('Tháng trước')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByText('Về hôm nay'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTitle('Tuần sau')).toBeDisabled();
  });

  it('saves editing in the writing area and restores it after reopening', async () => {
    const first = await openDiary();
    const body = screen.getByRole('textbox', { name: 'Nội dung nhật ký' });
    const paragraph = body.querySelector('p')!;
    paragraph.textContent = 'Một buổi sáng yên tĩnh';
    fireEvent.input(body);
    await waitFor(() => expect(screen.getByText('5 từ')).toBeInTheDocument());
    await saved();
    first.unmount();
    await openDiary();
    expect(screen.getByLabelText('Nội dung nhật ký')).toHaveTextContent('Một buổi sáng yên tĩnh');
    expect(screen.queryAllByTitle(/· Đã viết/)).toHaveLength(1);
  });

  it('saves each day separately and restores moods, text and bookmarks', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 7, 12));
    const today = dateKey(new Date());
    const yesterday = shift(today, -1);
    const label = yesterday.split('-').reverse().join('/');
    const first = await openDiary();
    fireEvent.click(screen.getByTitle('Vui'));
    expect(screen.queryAllByTitle(/· Đã viết/)).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Một ngày vui' } });
    fireEvent.click(screen.getByTitle('Đánh dấu trang'));
    expect(screen.queryAllByTitle(/· Đã viết/)).toHaveLength(1);

    if (!screen.queryByTitle(label)) fireEvent.click(screen.getByTitle('Tuần trước'));
    fireEvent.click(screen.getByTitle(label));
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Tối qua' } });
    expect(screen.queryAllByTitle(/· Đã viết/)).toHaveLength(2);
    await saved();
    first.unmount();

    await openDiary();
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Một ngày vui');
    expect(screen.getByTitle('Vui')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTitle('Bỏ đánh dấu')).toBeInTheDocument();
    expect(screen.queryAllByTitle(/· Đã viết/)).toHaveLength(2);
    fireEvent.click(screen.getByTitle('Tìm kiếm'));
    expect(screen.getByLabelText('Từ khóa')).toHaveFocus();
    fireEvent.change(screen.getByLabelText('Từ khóa'), { target: { value: 'toi' } });
    expect(screen.queryByText('Một ngày vui')).toBeNull();
    fireEvent.click(screen.getByText('Tối qua'));
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Tối qua');
  });

  it('restores rich text in the editor and requires confirmation before removing it', async () => {
    localStorage.setItem('journal.v1.day.' + dateKey(new Date()), JSON.stringify({
      title: '', bookmarked: false, content: { type: 'doc', content: [
        { type: 'paragraph', content: [
          { type: 'text', text: 'Buổi sáng', marks: [{ type: 'highlight', attrs: { color: '#ffe299' } }] },
        ] },
      ] },
    }));
    await openDiary();
    expect(screen.getByText('Buổi sáng').tagName).toBe('MARK');
    expect(screen.getByText('2 từ')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Tùy chọn'));
    fireEvent.click(screen.getByText('Xóa trang này'));
    expect(screen.getByText('Buổi sáng')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Xóa trang'));
    expect(screen.queryByText('Buổi sáng')).not.toBeInTheDocument();
    expect(screen.queryAllByTitle(/· Đã viết/)).toHaveLength(0);
    await saved();
    expect((await onDisk()).entries).toEqual({});
    expect(localStorage.length).toBe(0);
  });

  it('places each dialog next to the controls it relates to', async () => {
    const { container } = await openDiary();
    const week = screen.getByRole('region', { name: 'Lịch tuần' });
    expect(screen.queryByRole('button', { name: 'Bảng màu' })).toBeNull();
    const highlights = screen.getByRole('group', { name: 'Tô màu và lưu bút' });
    const weekday = container.querySelector<HTMLElement>('.jr-weekday')!;
    expect(within(week).getByTitle('Mở lịch tháng')).toBeInTheDocument();
    expect(within(highlights).getByLabelText('Bút đánh dấu')).toBeInTheDocument();
    expect(week).not.toHaveTextContent(/Kỷ lục|\d+ ngày|Lưu bút|Ngày này năm xưa/);
    expect(screen.queryByTitle('Chuỗi viết liên tiếp')).toBeNull();
    expect(weekday).not.toHaveTextContent('Hôm nay');
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByTitle('Chỉnh mục tiêu tuần')).toBeNull();
    const groups = [['Lưu bút', highlights], ['Ngày này năm xưa', weekday]] as const;
    for (const [name, group] of groups) {
      const button = within(group).getByRole('button', { name });
      expect(button).toHaveAttribute('aria-haspopup', 'dialog');
      fireEvent.click(button);
      const popup = screen.getByRole('dialog', { name });
      expect(container.querySelector('article')).not.toContainElement(popup);
      expect(container.querySelector('.jr-panel')).toBeNull();
      fireEvent.click(within(popup).getByTitle('Đóng'));
      expect(screen.queryByRole('dialog')).toBeNull();
    }
    fireEvent.click(screen.getByTitle('Chế độ tập trung'));
    for (const [name] of groups) expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it('opens the mood chart for the browsed year and restores the month in the same dialog', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 12, 12));
    await openDiary();
    fireEvent.click(screen.getByTitle('Mở lịch tháng'));
    const popup = screen.getByRole('dialog', { name: 'Chọn ngày' });
    fireEvent.click(within(popup).getByTitle('Tháng trước'));
    fireEvent.click(within(popup).getByRole('button', { name: 'Bảng màu' }));
    expect(screen.getByRole('dialog', { name: 'Bảng màu' })).toBe(popup);
    expect(within(popup).getByText('2025')).toBeInTheDocument();
    fireEvent.click(within(popup).getByText('Lịch tháng'));
    expect(within(popup).getByText('Tháng 12, 2025')).toBeInTheDocument();
    fireEvent.click(within(popup).getByTitle('Đóng'));
    expect(screen.getByText('12 tháng 1, 2026')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Mở lịch tháng'));
    expect(screen.getByText('Tháng 1, 2026')).toBeInTheDocument();
  });

  it('opens anniversaries and leap day pages from the yearly mood calendar', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 2, 1, 12));
    localStorage.setItem('journal.v1.day.2024-03-01', JSON.stringify({ title: 'Tháng Ba', bookmarked: false }));
    localStorage.setItem('journal.v1.day.2024-02-29', JSON.stringify({ title: 'Ngày nhuận', mood: 1, bookmarked: false }));
    const first = await openDiary();
    expect(screen.getByRole('dialog', { name: 'Ngày này năm xưa' })).toBeInTheDocument();
    expect(screen.queryByText('Ngày nhuận')).toBeNull();
    fireEvent.click(screen.getByTitle('Đóng'));
    first.unmount();
    await openDiary();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByText('Ngày này năm xưa'));
    fireEvent.click(screen.getByText('Tháng Ba'));
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Tháng Ba');
    expect(screen.queryByText('Về hôm nay')).toBeNull();
    fireEvent.click(screen.getByTitle('Mở lịch tháng'));
    fireEvent.click(screen.getByRole('button', { name: 'Bảng màu' }));
    expect(screen.getByText('2 ngày đã viết')).toBeInTheDocument();
    const year = within(screen.getByRole('dialog', { name: 'Bảng màu' }));
    expect(year.queryByText(/• Đã viết/)).toBeNull();
    const leap = year.getByTitle('29/02/2024 · Vui');
    expect(leap).toBeEmptyDOMElement();
    expect(leap).toHaveStyle({ backgroundColor: colors[1] });
    expect(year.getByTitle('01/03/2024')).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(year.getByTitle('31/01/2024'), { key: 'ArrowDown' });
    expect(leap).toHaveFocus();
    fireEvent.click(leap);
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Ngày nhuận');
  });

  it('opens a touch-sized month from Bảng màu and returns to the correct page', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 2, 1, 12));
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    await openDiary();
    fireEvent.click(screen.getByTitle('Mở lịch tháng'));
    fireEvent.click(screen.getByRole('button', { name: 'Bảng màu' }));
    const year = within(screen.getByRole('dialog', { name: 'Bảng màu' }));
    expect(year.getByLabelText('Tháng 4, 2025')).toBeDisabled();
    fireEvent.click(year.getByTitle('Năm trước'));
    fireEvent.click(year.getByLabelText('Tháng 2, 2024'));
    expect(screen.getByRole('heading', { name: 'Tháng 2, 2024' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Bảng màu' }));
    expect(year.getByLabelText('Tháng 2, 2024')).toBeEnabled();
    fireEvent.click(year.getByLabelText('Tháng 2, 2024'));
    fireEvent.click(screen.getByTitle('29/02/2024'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { name: '29 tháng 2, 2024' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bảng màu' })).toBeNull();
  });

  it('groups adjacent highlighted words, filters by color and saves custom labels', async () => {
    localStorage.setItem('journal.v1.day.2023-01-01', JSON.stringify({
      title: 'Năm mới', bookmarked: false, content: { type: 'doc', content: [
        { type: 'paragraph', content: [
          { type: 'text', text: 'Nắng ', marks: [{ type: 'highlight', attrs: { color: colors[0] } }] },
          { type: 'text', text: 'sớm', marks: [{ type: 'bold' }, { type: 'highlight', attrs: { color: colors[0] } }] },
        ] },
      ] },
    }));
    await openDiary();
    fireEvent.click(screen.getByText('Lưu bút'));
    expect(screen.getByText('Nắng sớm')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Điều biết ơn'));
    expect(screen.queryByText('Nắng sớm')).toBeNull();
    fireEvent.click(screen.getByTitle('Đặt tên màu'));
    fireEvent.change(screen.getByLabelText('Điều đáng nhớ'), { target: { value: 'Mùa hè' } });
    fireEvent.click(screen.getByText('Lưu tên màu'));
    fireEvent.click(screen.getByText('Mùa hè'));
    fireEvent.click(screen.getByText('Nắng sớm'));
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Năm mới');
    await saved();
    expect((await onDisk()).settings.labels[0]).toBe('Mùa hè');
  });

  it('selects the inserted photo between paragraphs and resumes writing beside it', async () => {
    await openDiary();
    vi.stubGlobal('createImageBitmap', async () => ({ width: 800, height: 400, close: vi.fn() }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/webp;base64,AAAA');
    const body = screen.getByLabelText('Nội dung nhật ký') as HTMLElement & { editor: Editor };
    act(() => {
      body.editor.commands.setContent('<p>TrướcSau</p>');
      body.editor.commands.setTextSelection(6);
    });
    const file = new File(['photo'], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Chọn ảnh'), { target: { files: [file] } });
    await screen.findByTitle('Căn trái');
    expect(body.editor.state.doc.nodeAt(body.editor.state.selection.from)?.type.name).toBe('photo');
    fireEvent.click(screen.getByText('Chữ bên cạnh'));
    expect(screen.getByAltText('Ảnh nhật ký')).toHaveAttribute('data-align', 'center');
    fireEvent.click(screen.getByTitle('Căn trái'));
    expect(screen.getByAltText('Ảnh nhật ký')).toHaveAttribute('data-wrap', 'true');
    fireEvent.click(screen.getByTitle('Đóng bảng ảnh'));
    act(() => { body.editor.commands.insertContent('Viết tiếp '); });
    expect(body.querySelectorAll('p')[1]).toHaveTextContent('Viết tiếp Sau');
    fireEvent.contextMenu(screen.getByAltText('Ảnh nhật ký'));
    fireEvent.click(screen.getByTitle('Căn giữa'));
    expect(screen.getByAltText('Ảnh nhật ký')).toHaveAttribute('data-wrap', 'true');
    fireEvent.click(screen.getByText('Dòng riêng'));
    expect(screen.getByAltText('Ảnh nhật ký')).toHaveAttribute('data-align', 'center');
    expect(screen.getByAltText('Ảnh nhật ký')).toHaveAttribute('data-wrap', 'false');
    fireEvent.click(screen.getByTitle('Cắt ảnh'));
    fireEvent.click(screen.getByText('Hủy'));
    expect(screen.getByAltText('Ảnh nhật ký')).toHaveAttribute('src', 'data:image/webp;base64,AAAA');
    fireEvent.change(screen.getByLabelText('Chọn ảnh'), { target: { files: [file] } });
    await waitFor(() => expect(screen.getAllByAltText('Ảnh nhật ký')).toHaveLength(2));
    expect(body.editor.view.nodeDOM(body.editor.state.selection.from)).toBe(screen.getAllByAltText('Ảnh nhật ký')[1]);
    fireEvent.contextMenu(screen.getAllByAltText('Ảnh nhật ký')[0]);
    fireEvent.click(screen.getByTitle('Căn phải'));
    expect(screen.getAllByAltText('Ảnh nhật ký')[0]).toHaveAttribute('data-align', 'right');
    expect(screen.getAllByAltText('Ảnh nhật ký')[1]).toHaveAttribute('data-align', 'center');
  });

  it('resizes and persists a photo-only page, then removes the selected photo', async () => {
    const first = await openDiary();
    const drawImage = vi.fn();
    const bitmap = { width: 4000, height: 3000, close: vi.fn() };
    vi.stubGlobal('createImageBitmap', async () => bitmap);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/webp;base64,AAAA');
    const file = new File(['photo'], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Chọn ảnh'), { target: { files: [file] } });
    await screen.findByAltText('Ảnh nhật ký');
    await screen.findByRole('group', { name: 'Bố cục ảnh' });
    fireEvent.click(screen.getByTitle('Căn phải'));
    fireEvent.click(screen.getByText('Chữ bên cạnh'));
    fireEvent.change(screen.getByLabelText('Kích thước ảnh'), { target: { value: '37' } });
    expect(screen.getByAltText('Ảnh nhật ký')).toHaveStyle({ width: '37%' });
    const handle = screen.getByLabelText('Đổi kích thước từ góc dưới trái');
    const image = screen.getByAltText('Ảnh nhật ký');
    Object.defineProperty(image.parentElement!, 'clientWidth', { value: 800, configurable: true });
    vi.spyOn(image, 'getBoundingClientRect').mockReturnValue(new DOMRect(504, 0, 296, 222));
    handle.setPointerCapture = vi.fn();
    fireEvent.pointerDown(handle, { clientX: 504, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 464, pointerId: 1 });
    fireEvent.lostPointerCapture(handle);
    expect(screen.getByAltText('Ảnh nhật ký')).toHaveStyle({ width: '42%' });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTitle('Cắt ảnh')).toBeNull();
    fireEvent.contextMenu(screen.getByAltText('Ảnh nhật ký'));
    fireEvent.click(screen.getByTitle('Cắt ảnh'));
    const preview = screen.getByAltText('Ảnh trước khi cắt');
    const mask = () => preview.parentElement!.querySelector('.jr-crop-mask');
    expect(mask()).toBeNull();
    fireEvent.keyDown(screen.getByLabelText('Góc dưới phải'), { key: 'ArrowLeft' });
    expect(mask()).not.toBeNull();
    fireEvent.click(screen.getByText('Đặt lại'));
    expect(mask()).toBeNull();
    Object.defineProperties(preview, { naturalWidth: { value: 1600 }, naturalHeight: { value: 1200 } });
    fireEvent.keyDown(screen.getByLabelText('Góc trên trái'), { key: 'ArrowRight' });
    fireEvent.click(screen.getByText('Áp dụng'));
    expect(drawImage).toHaveBeenCalledWith(preview, 32, 0, 1568, 1200, 0, 0, 1568, 1200);
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 1600, 1200);
    expect(screen.queryAllByTitle(/· Đã viết/)).toHaveLength(1);
    await saved();
    first.unmount();
    await openDiary();
    expect(screen.getByAltText('Ảnh nhật ký')).toHaveAttribute('src', 'data:image/webp;base64,AAAA');
    const body = screen.getByLabelText('Nội dung nhật ký') as HTMLElement & { editor: Editor };
    act(() => { body.editor.commands.setNodeSelection(0); });
    const photo = screen.getByAltText('Ảnh nhật ký');
    expect(photo).toHaveAttribute('data-align', 'right');
    expect(photo).toHaveAttribute('data-wrap', 'true');
    expect(photo).toHaveAttribute('data-width', '42');
    fireEvent.click(screen.getByTitle('Bỏ ảnh đã chọn'));
    expect(screen.queryByAltText('Ảnh nhật ký')).toBeNull();
    expect(screen.queryAllByTitle(/· Đã viết/)).toHaveLength(0);
  });

  it('locks, validates a password, and hides failed saves until unlocked', async () => {
    await openDiary();
    fireEvent.click(screen.getByTitle('Khóa ngay'));
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByText('Mở nhật ký'));
    expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toHaveTextContent('Sai mật khẩu');
    expect(screen.queryByLabelText('Tiêu đề')).toBeNull();
    const unlock = async () => {
      fireEvent.change(await screen.findByLabelText('Mật khẩu', {}, { timeout: 3000 }), password);
      fireEvent.click(screen.getByText('Mở nhật ký'));
      return screen.findByLabelText('Tiêu đề', {}, { timeout: 3000 });
    };
    const title = await unlock();
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => { throw new DOMException('Full', 'QuotaExceededError'); });
    fireEvent.change(title, { target: { value: 'Bản nháp' } });
    await screen.findByRole('alert', {}, { timeout: 5000 });
    fireEvent.click(screen.getByTitle('Khóa ngay'));
    expect(screen.queryByLabelText('Tiêu đề')).toBeNull();
    expect(await unlock()).toHaveValue('Bản nháp');
    fireEvent.click(screen.getByText('Thử lại'));
    await saved();
    expect(screen.queryByRole('alert')).toBeNull();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 4 * 60000);
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    vi.setSystemTime(Date.now() + 4 * 60000);
    fireEvent.focus(window);
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Bản nháp');
    vi.setSystemTime(Date.now() + 60000);
    fireEvent.focus(window);
    expect(screen.getByText('Mở nhật ký')).toBeInTheDocument();
    expect(screen.queryByLabelText('Tiêu đề')).toBeNull();
  }, 15000);

  it('keeps unsaved work visible and retains the last saved ciphertext if storage is full', async () => {
    await openDiary();
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => { throw new DOMException('Full', 'QuotaExceededError'); });
    fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Chưa lưu' } });
    expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toHaveTextContent('Không đủ dung lượng');
    expect((await onDisk()).entries).toEqual({});
    expect(localStorage.length).toBe(0);
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Chưa lưu');
  });
});
