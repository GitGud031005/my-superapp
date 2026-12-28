import { useLayoutEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { AlignCenter, AlignLeft, AlignRight, Check, Crop, RotateCcw, Trash2, X } from 'lucide-react';
import './photo.css';

const clamp = (v: number, max: number, min = 0) => Math.max(min, Math.min(max, v));
const alignments = [
  ['left', 'Căn trái', AlignLeft], ['center', 'Căn giữa', AlignCenter], ['right', 'Căn phải', AlignRight],
] as const;

export function PhotoTools({ editor, pos, attrs, dismiss }: {
  editor: Editor; pos: number; attrs: Record<string, unknown>; dismiss: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [cropping, setCropping] = useState(false);
  const { src, align, wrap } = attrs;
  const handles = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const sliding = useRef(false);
  const reposition = useRef<() => void>(() => {});
  const label = useRef<HTMLOutputElement>(null);
  const drag = useRef<{ x: number; width: number; factor: number } | null>(null);
  const beside = wrap === true;
  const limit = beside ? align === 'center' ? 56 : 76 : 100;
  function resize(width: number) {
    const value = clamp(Math.round(width), limit, 10);
    if (attrs.width !== value) update({ width: value });
  }
  function resumeWriting() {
    const next = editor.state.doc.resolve(pos + 1).nodeAfter;
    if (next?.isTextblock) editor.commands.setTextSelection(pos + 2);
    else editor.commands.setTextSelection(pos + 1);
    editor.commands.focus(undefined, { scrollIntoView: false });
    dismiss();
  }

  useLayoutEffect(() => {
    const box = panel.current;
    const image = editor.view.nodeDOM(pos);
    if (!box || !(image instanceof HTMLImageElement)) return;
    const place = () => {
      const r = image.getBoundingClientRect();
      const parentWidth = image.parentElement?.clientWidth || 0;
      const percent = parentWidth ? Math.round(100 * r.width / parentWidth) : Number(attrs.width) || 42;
      if (label.current) label.current.value = percent + '%';
      if (slider.current) slider.current.value = String(percent);
      if (handles.current) Object.assign(handles.current.style, {
        left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px',
      });
      // Don't move the slider out from under the pointer while the photo grows.
      if (sliding.current) return;
      const w = box.offsetWidth, h = box.offsetHeight;
      const centered = beside && align === 'center';
      const side = centered ? null : r.right + w + 32 <= innerWidth ? r.right + 20 : r.left > w + 32 ? r.left - w - 20 : null;
      const x = side ?? (r.left + r.right - w) / 2;
      const above = r.top > h + 32 || (centered && innerHeight - r.bottom < h + 32 && r.top > innerHeight - r.bottom);
      const y = side !== null ? r.top : above ? r.top - h - 20 : r.bottom + 20;
      Object.assign(box.style, {
        left: clamp(x, innerWidth - w - 10, 10) + 'px',
        top: clamp(y, innerHeight - h - 10, 10) + 'px',
        visibility: r.bottom < 0 || r.top > innerHeight ? 'hidden' : 'visible',
      });
    };
    const outside = (event: PointerEvent) => {
      if (event.target !== image && !handles.current?.contains(event.target as Node) && !box.contains(event.target as Node)) dismiss();
    };
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.stopPropagation(); resumeWriting(); }
    }
    reposition.current = place;
    place();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
    observer?.observe(image);
    observer?.observe(box);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape, true);
    };
  });

  function update(patch: Record<string, unknown>) {
    if (editor.state.doc.nodeAt(pos)?.attrs.src !== src) return;
    editor.chain().setNodeSelection(pos).updateAttributes('photo', patch).run();
  }

  if (cropping) return <CropDialog src={String(src)} close={() => setCropping(false)}
    apply={value => { update({ src: value }); setCropping(false); }} />;
  return <>
  <div ref={handles} className="jr-resize">
    {Object.entries(corners).map(([corner, name]) =>
      <button key={corner} data-corner={corner} aria-label={'Đổi kích thước từ góc ' + name}
        onPointerDown={event => {
          event.preventDefault();
          const image = editor.view.nodeDOM(pos) as HTMLImageElement;
          const parent = image.parentElement!.clientWidth;
          if (!parent) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = {
            x: event.clientX, width: 100 * image.getBoundingClientRect().width / parent,
            factor: (corner.endsWith('w') ? -1 : 1) * (align === 'center' ? 200 : 100) / parent,
          };
        }}
        onPointerMove={event => {
          const d = drag.current;
          if (d) resize(d.width + (event.clientX - d.x) * d.factor);
        }}
        onLostPointerCapture={() => { drag.current = null; }}
        onKeyDown={event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            resize(Number(slider.current?.value) + (event.key === 'ArrowLeft' ? -1 : 1));
          }
        }} />)}
  </div>
  <div ref={panel} className="jr-photo-tools" role="group" aria-label="Bố cục ảnh"
    onMouseDown={e => e.preventDefault()}>
    <div className="jr-photo-row">
      {alignments.map(([value, label, Icon]) => <button key={value} title={label} aria-label={label}
        aria-pressed={align === value} onClick={() => update({ align: value })}>
        <Icon />
      </button>)}
      <span className="jr-divider" />
      <button title="Cắt ảnh" onClick={() => setCropping(true)}><Crop /> Cắt</button>
      <button title="Bỏ ảnh đã chọn" aria-label="Bỏ ảnh đã chọn" onClick={() => editor.chain().focus().deleteSelection().run()}>
        <Trash2 />
      </button>
      <button title="Đóng bảng ảnh" onClick={resumeWriting}><X /></button>
    </div>
    <div className="jr-photo-row jr-flow">
      <button aria-pressed={!beside} onClick={() => update({ wrap: false })}>Dòng riêng</button>
      <button aria-pressed={beside} onClick={() => update({ wrap: true })}>
        Chữ bên cạnh
      </button>
    </div>
    <label className="jr-photo-row jr-size" onMouseDown={e => e.stopPropagation()}>
      <span>Kích thước</span>
      <input ref={slider} aria-label="Kích thước ảnh" type="range" min="10" max={limit}
        onPointerDown={event => {
          event.currentTarget.setPointerCapture(event.pointerId);
          sliding.current = true;
        }}
        onLostPointerCapture={() => { sliding.current = false; reposition.current(); }}
        onChange={e => resize(Number(e.target.value))} />
      <output ref={label} />
    </label>
  </div>
  </>;
}

const full = { x: 0, y: 0, right: 1, bottom: 1 };
const corners = { nw: 'trên trái', ne: 'trên phải', sw: 'dưới trái', se: 'dưới phải' };

function adjust(r: typeof full, handle: string, dx: number, dy: number) {
  if (handle === 'move') {
    dx = clamp(dx, 1 - r.right, -r.x);
    dy = clamp(dy, 1 - r.bottom, -r.y);
    return { x: r.x + dx, y: r.y + dy, right: r.right + dx, bottom: r.bottom + dy };
  }
  return {
    x: handle.includes('w') ? clamp(r.x + dx, r.right - .1) : r.x,
    y: handle.includes('n') ? clamp(r.y + dy, r.bottom - .1) : r.y,
    right: handle.includes('e') ? clamp(r.right + dx, 1, r.x + .1) : r.right,
    bottom: handle.includes('s') ? clamp(r.bottom + dy, 1, r.y + .1) : r.bottom,
  };
}

function CropDialog({ src, close, apply }: { src: string; close: () => void; apply: (src: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const [rect, setRect] = useState(full);
  const isFull = rect.x === 0 && rect.y === 0 && rect.bottom === 1 && rect.right === 1;
  const inset = [rect.y, 1 - rect.right, 1 - rect.bottom, rect.x].map(v => v * 100 + '%').join(' ');
  const [error, setError] = useState(false);
  const drag = useRef<{ handle: string; x: number; y: number; start: typeof full } | null>(null);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  function crop() {
    if (isFull) return close();
    const img = photo.current!;
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return setError(true);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((rect.right - rect.x) * w));
    canvas.height = Math.max(1, Math.round((rect.bottom - rect.y) * h));
    try {
      canvas.getContext('2d')!.drawImage(img, Math.round(rect.x * w), Math.round(rect.y * h),
        canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL('image/webp', .92);
      if (result.startsWith('data:image/')) apply(result);
      else setError(true);
    } catch { setError(true); }
  }
  return <dialog className="jr-crop" ref={dialog} aria-label="Cắt ảnh" onCancel={close}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div>
      <div className="jr-photo-row"><h2>Cắt ảnh</h2><button onClick={close} title="Đóng"><X /></button></div>
      <div className="jr-canvas">
        <img ref={photo} src={src} alt="Ảnh trước khi cắt" draggable={false} />
        {!isFull && <div aria-hidden="true" className="jr-crop-mask"><div style={{ inset }} /></div>}
        <div className="jr-frame" tabIndex={0} aria-label="Di chuyển vùng cắt"
          style={{ inset }}
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { handle: (e.target as HTMLElement).dataset.corner || 'move', x: e.clientX, y: e.clientY, start: rect };
          }}
          onLostPointerCapture={() => { drag.current = null; }}
          onPointerMove={e => {
            const d = drag.current;
            if (!d) return;
            const bounds = photo.current!.getBoundingClientRect();
            setRect(adjust(d.start, d.handle, (e.clientX - d.x) / bounds.width, (e.clientY - d.y) / bounds.height));
          }}
          onKeyDown={e => {
            if (!e.key.startsWith('Arrow')) return;
            e.preventDefault();
            setRect(adjust(rect, (e.target as HTMLElement).dataset.corner || 'move',
              e.key === 'ArrowLeft' ? -.02 : e.key === 'ArrowRight' ? .02 : 0,
              e.key === 'ArrowUp' ? -.02 : e.key === 'ArrowDown' ? .02 : 0));
          }}>
          {Object.entries(corners).map(([key, label]) =>
            <button key={key} data-corner={key} aria-label={'Góc ' + label} />)}
        </div>
      </div>
      <p>{error ? 'Không cắt được ảnh. Hãy thử lại.' : 'Kéo góc để đổi khung, kéo bên trong để di chuyển.'}</p>
      <div className="jr-photo-row">
        <button onClick={() => setRect(full)}><RotateCcw /> Đặt lại</button>
        <button onClick={close}>Hủy</button>
        <button className="jr-primary" onClick={crop}><Check /> Áp dụng</button>
      </div>
    </div>
  </dialog>;
}
