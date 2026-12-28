import { Node, type Editor } from '@tiptap/react';

export const Photo = Node.create({
  name: 'photo',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes: () => ({
    src: { default: '' },
    align: { default: 'center', parseHTML: el => el.dataset.align || 'center' },
    wrap: { default: false, parseHTML: el => el.dataset.wrap === 'true' },
    width: { default: null, parseHTML: el => Number(el.dataset.width) || null },
    size: { default: 'auto', parseHTML: el => el.dataset.size || 'auto' },
  }),
  parseHTML: () => [{ tag: 'img[src^="data:image/webp;base64,"],img[src^="data:image/png;base64,"],img[src^="data:image/jpeg;base64,"]' }],
  renderHTML({ HTMLAttributes }) {
    const src = HTMLAttributes.src;
    if (typeof src !== 'string' || !/^data:image\/(?:webp|png|jpeg);base64,/.test(src)) return ['span', {}, 'Ảnh không hợp lệ'];
    const { align, wrap, size, width } = HTMLAttributes;
    return ['img', {
      src, alt: 'Ảnh nhật ký', loading: 'lazy',
      ...(Number.isInteger(width) && width >= 10 && width <= 100
        ? { 'data-width': width, style: `width: ${width}%` } : {}),
      'data-align': align, 'data-wrap': wrap === true, 'data-size': size,
    }];
  },
});

export async function insertPhoto(editor: Editor, file: File) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Chọn ảnh JPG, PNG hoặc WebP.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Hãy chọn ảnh nhỏ hơn 20 MB.');
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }
  const src = canvas.toDataURL('image/webp', 0.85);
  if (!src.startsWith('data:image/')) throw new Error('Không thể đọc ảnh này.');
  if (!editor.isDestroyed) {
    const { from, to } = editor.state.selection;
    // The last inserted photo is selected automatically. Keep it on the next insert.
    const start = to === from + 1 && editor.state.doc.nodeAt(from)?.type.name === 'photo' ? to : from;
    editor.chain().focus().insertContentAt({ from: start, to }, { type: 'photo', attrs: { src } })
      .command(({ tr, commands }) => {
        // Inserting a block can split the paragraph or replace an empty one.
        let position = -1;
        tr.doc.nodesBetween(tr.mapping.map(start, -1), tr.mapping.map(start, 1), (node, pos) => {
          if (node.type.name === 'photo' && node.attrs.src === src) position = pos;
        });
        return position >= 0 && commands.setNodeSelection(position);
      }).run();
  }
}
