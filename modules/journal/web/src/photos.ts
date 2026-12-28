import { Node, type Editor } from '@tiptap/react';

export const Photo = Node.create({
  name: 'photo',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes: () => ({ src: { default: '' } }),
  parseHTML: () => [{ tag: 'img[src^="data:image/webp;base64,"],img[src^="data:image/png;base64,"],img[src^="data:image/jpeg;base64,"]' }],
  renderHTML({ HTMLAttributes }) {
    const src = HTMLAttributes.src;
    if (typeof src !== 'string' || !/^data:image\/(?:webp|png|jpeg);base64,/.test(src)) return ['span', {}, 'Ảnh không hợp lệ'];
    return ['img', { src, alt: 'Ảnh nhật ký', loading: 'lazy' }];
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
    editor.chain().focus().insertContent({ type: 'photo', attrs: { src } }).run();
  }
}
