/** 箱庭を開く間だけ表示し、地形を描いた最初のフレームで閉じる。 */
export class Loading {
  private bar: HTMLElement | null;
  private label: HTMLElement | null;
  private icon: HTMLElement | null;
  private finished = false;
  private error = false;

  constructor(private root: HTMLElement | null) {
    this.bar = root?.querySelector('.bar > i') ?? null;
    this.label = root?.querySelector('.label') ?? null;
    this.icon = root?.querySelector('.loading-icon') ?? null;
  }

  get done() { return this.finished; }
  get failed() { return this.error; }

  show() {
    if (this.root) this.root.hidden = false;
    this.draw(10, '読み込んでいます');
  }

  preparingGraphics() { this.draw(20, 'グラフィックを準備しています'); }
  gpuReady() { this.draw(35, '箱庭を組み立てています'); }
  terrainReady() { this.draw(85, '最初の景色を描いています'); }

  private draw(percent: number, text: string) {
    if (this.finished || this.error) return;
    if (this.bar) this.bar.style.width = `${percent}%`;
    if (this.label) this.label.textContent = text;
  }

  finish(afterFade: () => void) {
    if (this.finished || this.error) return;
    this.finished = true;
    if (this.icon) this.icon.hidden = true;
    if (this.bar) this.bar.style.width = '100%';
    this.root?.classList.add('out');
    setTimeout(() => { this.root?.remove(); afterFade(); }, 700);
  }

  fail(msg: string) {
    if (this.finished || this.error) return;
    this.error = true;
    if (this.icon) this.icon.hidden = true;
    if (this.label) this.label.textContent = msg;
    const retry = document.createElement('button');
    retry.textContent = '読み直す';
    retry.onclick = () => location.reload();
    this.root?.append(retry);
  }
}
