/**
 * UI なしモードとキャプチャモード。
 * - UI なし（H・右上の ⛶）：画面を全画面にして、ボタンや棚をすべて隠す。眺めるだけ。H か Esc で戻る
 * - キャプチャ（P・右上の 📷）：UI を隠し、下に撮るための小さな帯を出す。比率（画面・16:9・3:2・1:1・9:16）の枠、
 *   三分割の線、大きさ（等倍・2 倍）を選んで「撮る」（Space）。PNG で保存する。Esc で戻る
 * どちらの間もカメラは今まで通り動かせる
 */
import { icon } from './icon';

export const ASPECTS: { name: string; ratio: number | null }[] = [
  { name: '画面', ratio: null },
  { name: '16:9', ratio: 16 / 9 },
  { name: '3:2', ratio: 3 / 2 },
  { name: '1:1', ratio: 1 },
  { name: '9:16', ratio: 9 / 16 },
];

/** w×h の画面から、比率 ratio（幅/高さ。null は画面のまま）の真ん中を切り抜く */
export function cropRect(w: number, h: number, ratio: number | null): { x: number; y: number; w: number; h: number } {
  if (!ratio) return { x: 0, y: 0, w, h };
  if (w / h > ratio) {
    const cw = Math.round(h * ratio);
    return { x: Math.floor((w - cw) / 2), y: 0, w: cw, h };
  }
  const ch = Math.round(w / ratio);
  return { x: 0, y: Math.floor((h - ch) / 2), w, h: ch };
}

const two = (n: number) => String(n).padStart(2, '0');
export function photoName(d: Date): string {
  return `Cubirium-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.png`;
}

export interface PhotoDeps {
  canvas: HTMLCanvasElement;
  uiRoot: HTMLElement;
  /** 1 枚描く（今のカメラで） */
  render: () => void;
  /** 描く解像度の倍率を変える（戻す時は 1） */
  setScale: (k: number) => void;
  /** 入る時（眺めるモードにする等）・出る時 */
  onEnter: () => void;
  onExit: () => void;
}

export class Photo {
  private mode: 'none' | 'bare' | 'capture' = 'none';
  private aspect = 0;
  private grid = true;
  private big = false;
  private readonly bar = document.createElement('div');
  private readonly frame = document.createElement('div');
  private readonly note = document.createElement('div');
  private readonly flash = document.createElement('div');
  private noteTimer = 0;

  constructor(private d: PhotoDeps) {
    this.bar.className = 'captureBar panel captureUi';
    this.frame.className = 'captureFrame captureUi';
    this.note.className = 'bareNote';
    this.flash.className = 'shotFlash';
    this.bar.hidden = this.frame.hidden = this.note.hidden = true;
    d.uiRoot.append(this.frame, this.bar, this.note, this.flash);
    document.addEventListener('fullscreenchange', () => {
      // 全画面を Esc で抜けたら、UI なしも終える
      if (!document.fullscreenElement && this.mode === 'bare') this.exit();
    });
    window.addEventListener('resize', () => this.layoutFrame());
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.closest?.('input, textarea, select')) return;
      if (this.mode === 'none') return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.exit(); return; }
      if (this.mode === 'capture' && (e.code === 'Space' || e.key === 'Enter')) { e.preventDefault(); e.stopImmediatePropagation(); void this.shoot(); }
    }, { capture: true });
  }

  get active() { return this.mode !== 'none'; }
  get current() { return this.mode; }

  /** UI なし（全画面） */
  bare() {
    if (this.mode === 'bare') { this.exit(); return; }
    this.enter('bare');
    void document.documentElement.requestFullscreen?.().catch(() => {});
    this.note.textContent = 'H か Esc で戻ります';
    this.note.hidden = false;
    clearTimeout(this.noteTimer);
    this.note.classList.remove('fade');
    this.noteTimer = window.setTimeout(() => this.note.classList.add('fade'), 1800);
  }

  /** キャプチャ */
  capture() {
    if (this.mode === 'capture') { this.exit(); return; }
    this.enter('capture');
    this.bar.hidden = this.frame.hidden = false;
    this.renderBar();
    this.layoutFrame();
  }

  exit() {
    if (this.mode === 'none') return;
    if (this.mode === 'bare' && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    this.mode = 'none';
    document.body.classList.remove('bare', 'capture');
    this.bar.hidden = this.frame.hidden = this.note.hidden = true;
    this.d.onExit();
  }

  private enter(m: 'bare' | 'capture') {
    if (this.mode !== 'none') this.exit();
    this.mode = m;
    document.body.classList.add(m);
    this.d.onEnter();
  }

  private renderBar() {
    const b = this.bar;
    b.replaceChildren();
    const btn = (label: string, on: boolean, f: () => void, title = '') => {
      const x = document.createElement('button');
      x.textContent = label;
      x.title = title;
      if (on) x.classList.add('on');
      x.onclick = f;
      return x;
    };
    const group = (...kids: HTMLElement[]) => { const s = document.createElement('span'); s.className = 'group'; s.append(...kids); return s; };
    b.append(
      group(...ASPECTS.map((a, i) => btn(a.name, i === this.aspect, () => { this.aspect = i; this.renderBar(); this.layoutFrame(); }))),
      group(btn('三分割の線', this.grid, () => { this.grid = !this.grid; this.renderBar(); this.layoutFrame(); }, '写真には写りません')),
      group(btn('等倍', !this.big, () => { this.big = false; this.renderBar(); }), btn('2 倍', this.big, () => { this.big = true; this.renderBar(); }, '細かいところまで大きく撮ります')),
      (() => { const x = btn('撮る', false, () => void this.shoot(), 'Space'); x.prepend(icon('camera')); return x; })(),
      btn('戻る', false, () => this.exit(), 'Esc'),
    );
    b.lastElementChild!.previousElementSibling!.classList.add('primary');
  }

  /** 切り抜く枠（外は暗く）と三分割の線 */
  private layoutFrame() {
    if (this.mode !== 'capture') return;
    const r = cropRect(window.innerWidth, window.innerHeight, ASPECTS[this.aspect].ratio);
    Object.assign(this.frame.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    this.frame.classList.toggle('grid', this.grid);
  }

  /** 撮る：今の画面を描き（2 倍なら解像度を上げて）、比率で切り抜いて PNG で保存 */
  async shoot() {
    if (this.mode !== 'capture') return;
    const cv = this.d.canvas;
    const k = this.big ? 2 : 1;
    this.frame.hidden = true;
    if (k !== 1) this.d.setScale(k);
    this.d.render();
    // WebGPU の絵は描いた直後のこの時にしか読めないので、すぐ写す
    const snap = document.createElement('canvas');
    snap.width = cv.width; snap.height = cv.height;
    snap.getContext('2d')!.drawImage(cv, 0, 0);
    if (k !== 1) this.d.setScale(1);
    this.frame.hidden = false;
    const r = cropRect(snap.width, snap.height, ASPECTS[this.aspect].ratio);
    const out = document.createElement('canvas');
    out.width = r.w; out.height = r.h;
    out.getContext('2d')!.drawImage(snap, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    this.flash.classList.remove('go');
    void this.flash.offsetWidth;
    this.flash.classList.add('go');
    const blob = await new Promise<Blob | null>((res) => out.toBlob(res, 'image/png'));
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = photoName(new Date());
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
}
