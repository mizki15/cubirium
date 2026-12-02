import { describe, expect, it } from 'vitest';
import { UndoStack } from './undoStack';

describe('場所選びの取り消し・やり直し', () => {
  it('記録した前の姿に戻り、やり直せる', () => {
    const u = new UndoStack<number[]>();
    let cur = [1];
    u.record(cur); cur = [1, 2];
    u.record(cur); cur = [1, 2, 3];
    cur = u.undo(cur)!; expect(cur).toEqual([1, 2]);
    cur = u.undo(cur)!; expect(cur).toEqual([1]);
    expect(u.undo(cur)).toBeNull();
    cur = u.redo(cur)!; expect(cur).toEqual([1, 2]);
    cur = u.redo(cur)!; expect(cur).toEqual([1, 2, 3]);
    expect(u.redo(cur)).toBeNull();
  });
  it('新しく記録すると、やり直しは消える', () => {
    const u = new UndoStack<string>();
    u.record('a');
    const back = u.undo('b')!;
    u.record(back);
    expect(u.redo('c')).toBeNull();
  });
  it('clear で全部忘れる', () => {
    const u = new UndoStack<string>();
    u.record('a'); u.clear();
    expect(u.undo('b')).toBeNull();
  });
});
