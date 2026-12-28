import Highlight from '@tiptap/extension-highlight';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Bold, BookMarked, Highlighter, ImagePlus, Italic, List, Quote, Redo2, Underline, Undo2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { colors, type Entry } from './journal';
import { insertPhoto, Photo } from './photos';
import { PhotoTools } from './PhotoTools';
import { memoryTitles } from './lookback';

// Keep sizing outside ProseMirror's editable DOM. Each photo controls only its
// own following paragraph, including after a paste, undo or view redraw.
const centerGaps = Array.from({ length: 91 }, (_, index) => {
  const width = index + 10;
  return `.jr .tiptap img[data-wrap=true][data-align=center][data-width="${width}"] + p { --gap: ${Math.min(width, 56)}%; }`;
}).join('\n');

const colorNames = ['Vàng', 'Xanh lá', 'Tím', 'Xanh dương', 'Hồng'];

// A highlight ends at the selection boundary, including when typing after it.
const SelectionHighlight = Highlight.extend({
  inclusive: false,
  addKeyboardShortcuts: () => ({}),
}).configure({ multicolor: true });

function paint(editor: Editor, color: string, swatch = false) {
  if (editor.state.selection.empty) return;
  const chain = editor.chain().focus(undefined, { scrollIntoView: false });
  // A swatch toggles its own color. The pen also clears a fully colored, mixed selection.
  if (swatch) chain.toggleHighlight({ color }).run();
  else if (editor.isActive('highlight')) chain.unsetHighlight().run();
  else chain.setHighlight({ color }).run();
}

interface Props {
  entry: Entry;
  openLines?: () => void;
  change: (patch: Partial<Entry>) => void;
}

export function Writer({ entry, change, openLines }: Props) {
  const [color, setColor] = useState(colors[0]);
  const picker = useRef<HTMLInputElement>(null);
  const [hidden, setHidden] = useState(false);
  const [photoStatus, setPhotoStatus] = useState('');
  async function addImage(target: Editor, file: File) {
    setPhotoStatus('Đang chèn ảnh…');
    try {
      await insertPhoto(target, file);
      setHidden(false);
      setPhotoStatus('');
    } catch (error) {
      setPhotoStatus(error instanceof Error && error.name === 'Error' ? error.message : 'Không đọc được ảnh này.');
    }
  }
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        code: false, codeBlock: false, link: false, heading: false, horizontalRule: false,
      }),
      SelectionHighlight,
      Photo,
    ],
    content: entry.content,
    editorProps: {
      attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Nội dung nhật ký' },
      handlePaste(view, event) {
        const file = event.clipboardData?.files[0];
        if (!file?.type.startsWith('image/')) return false;
        const target = (view.dom as HTMLElement & { editor: Editor }).editor;
        void addImage(target, file);
        return true;
      },
    },
    onSelectionUpdate: () => setHidden(false),
    onUpdate: ({ editor }) => change({ content: editor.getJSON() }),
  });
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => e && ({
      bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'),
      bullet: e.isActive('bulletList'), quote: e.isActive('blockquote'),
      photo: e.isActive('photo') && e.state.selection.to === e.state.selection.from + 1
        ? { pos: e.state.selection.from, attrs: e.getAttributes('photo') } : null,
      selected: !e.state.selection.empty && !e.isActive('photo'),
      highlighted: !e.state.selection.empty && e.isActive('highlight'),
      activeColor: !e.state.selection.empty && colors.find(value => e.isActive('highlight', { color: value })),
      undo: e.can().undo(), redo: e.can().redo(), empty: e.isEmpty,
    }),
  });

  if (!editor || !state) return null;
  const chain = () => editor.chain().focus();

  return (
    <>
      <div className="jr-tools" role="group" aria-label="Định dạng văn bản" onMouseDown={e => {
        if (!(e.target as Element).closest('[aria-haspopup="dialog"]')) e.preventDefault();
      }}>
        <button title="In đậm" aria-pressed={state.bold} onClick={() => chain().toggleBold().run()}><Bold /></button>
        <button title="In nghiêng" aria-pressed={state.italic} onClick={() => chain().toggleItalic().run()}><Italic /></button>
        <button title="Gạch chân" aria-pressed={state.underline} onClick={() => chain().toggleUnderline().run()}><Underline /></button>
        <span className="jr-divider" />
        <button title="Danh sách" aria-pressed={state.bullet} onClick={() => chain().toggleBulletList().run()}><List /></button>
        <button title="Trích dẫn" aria-pressed={state.quote} onClick={() => chain().toggleBlockquote().run()}><Quote /></button>
        <button title="Chèn ảnh" onClick={() => picker.current?.click()}><ImagePlus /></button>
        <div className="jr-highlights jr-row" role="group" aria-label="Tô màu và lưu bút">
          <div className="jr-colors">
            <button className="jr-pen" aria-label="Bút đánh dấu" disabled={!state.selected}
              title={!state.selected ? 'Chọn chữ để tô màu' : state.highlighted ? 'Bỏ tô màu' : 'Tô màu'}
              aria-pressed={state.highlighted} onClick={() => paint(editor, color)}>
              <Highlighter />
              <i style={{ background: state.activeColor || color }} />
            </button>
            {colors.map((value, i) => (
              <button key={value} title={colorNames[i]} aria-pressed={state.activeColor === value}
                onClick={() => { setColor(value); paint(editor, value, true); }}>
                <svg className="jr-stroke" viewBox="0 0 27 24" aria-hidden="true">
                  <path d="M6 3 24 1l-1 3 2-.2L20 20l-9 1-9 1 1-4-2 1Z" fill={value} />
                  <path d="M5 5 25 3 20 18 2 21Z" fill={value} opacity=".55" />
                  {state.activeColor === value && <path d="m8 12 3 3 7-8" fill="none" stroke="currentColor" strokeWidth="2"
                    strokeLinecap="round" strokeLinejoin="round" />}
                </svg>
              </button>
            ))}
          </div>
          {openLines && <button className="jr-open-lines" title="Những dòng muốn nhớ" aria-haspopup="dialog" onClick={openLines}>
            <BookMarked />{memoryTitles.lines}
          </button>}
        </div>
        <div className="jr-undo">
          <button title="Hoàn tác" disabled={!state.undo} onClick={() => chain().undo().run()}><Undo2 /></button>
          <button title="Làm lại" disabled={!state.redo} onClick={() => chain().redo().run()}><Redo2 /></button>
        </div>
      </div>
      <input hidden ref={picker} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Chọn ảnh"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void addImage(editor, file);
        }} />
      {photoStatus && <p role="status">{photoStatus}</p>}
      {state.photo && !hidden && <PhotoTools key={state.photo.pos} editor={editor} {...state.photo}
        dismiss={() => setHidden(true)} />}
      <input className="jr-title" placeholder="Tiêu đề" aria-label="Tiêu đề" value={entry.title}
        onFocus={() => {
          if (!editor.state.selection.empty) editor.commands.setTextSelection(editor.state.selection.to);
        }}
        onChange={e => change({ title: e.target.value })}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) editor.commands.focus('start');
        }} />
      <style>{centerGaps}</style>
      <EditorContent
        onContextMenu={event => {
          const image = event.target;
          if (!(image instanceof HTMLImageElement) || !image.parentNode) return;
          event.preventDefault();
          const index = Array.from(image.parentNode.childNodes).indexOf(image);
          editor.commands.setNodeSelection(editor.view.posAtDOM(image.parentNode, index));
          setHidden(false);
        }}
        onClick={event => { if (event.target instanceof HTMLImageElement) setHidden(false); }}
        className={state.empty ? 'jr-body jr-empty' : 'jr-body'} editor={editor}
        onKeyDown={event => {
          if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'h') {
            event.preventDefault();
            paint(editor, color);
          }
        }} />
    </>
  );
}
