import { describe, expect, it } from 'vitest';
import { allowsContextMenu } from './contextMenu';

/** 要素の代わり（tagName・属性・祖先に contenteditable があるか） */
const el = (tagName: string, attrs: Record<string, string> = {}, editableAncestor = false) => ({
  tagName,
  getAttribute: (n: string) => attrs[n] ?? null,
  closest: () => (editableAncestor ? {} : null),
});

describe('右クリックのメニュー', () => {
  it('文字を書く欄では出してよい', () => {
    expect(allowsContextMenu(el('TEXTAREA'))).toBe(true);
    expect(allowsContextMenu(el('INPUT'))).toBe(true);
    expect(allowsContextMenu(el('INPUT', { type: 'text' }))).toBe(true);
    expect(allowsContextMenu(el('B', {}, true))).toBe(true);
  });
  it('ボタン・つまみ・箱・絵の上では出さない', () => {
    expect(allowsContextMenu(el('BUTTON'))).toBe(false);
    expect(allowsContextMenu(el('INPUT', { type: 'range' }))).toBe(false);
    expect(allowsContextMenu(el('INPUT', { type: 'checkbox' }))).toBe(false);
    expect(allowsContextMenu(el('DIV'))).toBe(false);
    expect(allowsContextMenu(el('CANVAS'))).toBe(false);
    expect(allowsContextMenu(null)).toBe(false);
  });
});
