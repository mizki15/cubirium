/** 取り消し・やり直しの小さな記録（場所選びのように、箱庭の記録とは別に戻したい時に使う）。姿は丸ごと覚える */
export class UndoStack<T> {
  private past: T[] = [];
  private future: T[] = [];
  constructor(private limit = 100) {}

  /** 変える前の姿を覚える（やり直しは消える） */
  record(before: T) {
    this.past.push(before);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }
  /** 1 つ前の姿（無ければ null）。今の姿はやり直しに回す */
  undo(now: T): T | null {
    const p = this.past.pop();
    if (p === undefined) return null;
    this.future.push(now);
    return p;
  }
  redo(now: T): T | null {
    const f = this.future.pop();
    if (f === undefined) return null;
    this.past.push(now);
    return f;
  }
  clear() { this.past = []; this.future = []; }
}
