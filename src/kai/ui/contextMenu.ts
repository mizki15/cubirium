/** 右クリックでブラウザのメニューを出してよい所か：文字を書く欄（1 行・複数行・編集できる要素）だけ */
const TEXT_TYPES = new Set(['', 'text', 'search', 'email', 'url', 'tel', 'password', 'number']);

/** 要素として見る所だけ（テストでは同じ形の物を渡す） */
interface ElLike { tagName: string; getAttribute(n: string): string | null; closest(sel: string): unknown }

export function allowsContextMenu(target: unknown): boolean {
  const t = target as Partial<ElLike> | null;
  if (!t || typeof t.tagName !== 'string' || typeof t.getAttribute !== 'function') return false;
  const tag = t.tagName.toUpperCase();
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') return TEXT_TYPES.has((t.getAttribute('type') ?? '').toLowerCase());
  return typeof t.closest === 'function' && !!t.closest('[contenteditable=""],[contenteditable="true"]');
}
