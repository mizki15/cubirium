/**
 * 開発用のデバッグ画面（今の版のデバッグウィンドウにならったもの）。F3 か、設定の「デバッグ画面」で出す。
 * 出すかどうかは端末に覚える（kai:debug）。中身：速さ・描画の数・地形の作り直し・置いた物の数、
 * 時間の速さ、アンチエイリアスと後処理、生き物を呼ぶ・帰す、区画をすべて開く
 */
import { AA_MODES, AA_NAMES, type AAMode } from '../../render/antialias';
import type { KaiScene } from '../scene';
import type { GardenState } from '../state';

export const DEBUG_KEY = 'kai:debug';

export interface DebugDeps {
  scene: KaiScene;
  garden: () => GardenState;
  terrain: { ms: number; chunks: number; builds: number };
  life: () => { residents: string[]; visitors: string[]; env: object };
  callVisitor: () => void;
  allVisitors: () => void;
  clearVisitors: () => void;
  openAllPlots: () => void;
  rebuild: () => void;
  backend: string;
  /** デスクランプの明るさの倍率（読む・変える） */
  lamp: { get: () => number; set: (v: number) => void };
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...kids);
  return e;
}

export class DebugPanel {
  readonly root = el('div', { className: 'debug panel' });
  /** 時刻の進む速さ（1 が設計どおり：1 日 20 分） */
  timeScale = 1;
  private stats = el('pre');
  private lifeText = el('pre');
  private frames = 0;
  private acc = 0;
  private worst = 0;
  private fps = 0;
  private ms = 0;
  /** 1 フレームぶんの描画の数（後処理の分も足す。three の自動の数え直しは止めて、ここで毎フレーム数え直す） */
  private calls = 0;
  private tris = 0;

  constructor(private d: DebugDeps, private store: Storage = localStorage) {
    const row = (...kids: (Node | string)[]) => el('div', { className: 'row' }, ...kids);
    const btn = (label: string, f: () => void, title = '') => el('button', { textContent: label, onclick: f, title });
    const check = (label: string, on: boolean, f: (v: boolean) => void) => {
      const c = el('input', { type: 'checkbox', checked: on });
      c.onchange = () => f(c.checked);
      return el('label', {}, c, label);
    };
    const select = <T extends string>(opts: [T, string][], now: T, f: (v: T) => void) => {
      const s = el('select');
      for (const [v, name] of opts) s.append(el('option', { value: v, textContent: name, selected: v === now }));
      s.onchange = () => f(s.value as T);
      return s;
    };
    const post = d.scene.post;
    const speed = select([['1', '×1'], ['10', '×10'], ['60', '×60'], ['360', '×360']], '1', (v) => { this.timeScale = Number(v); });
    const aa = select(AA_MODES.map((m) => [m, AA_NAMES[m]] as [AAMode, string]), post.aaMode, (m) => post.setAntialias(m));
    const scale = select([['1', '100%'], ['0.75', '75%'], ['0.5', '50%']], String(post.renderScale) as '1', (v) => post.setAntialias(post.aaMode, Number(v)));
    const fx = (k: 'ao' | 'dof' | 'bloom', name: string) => check(name, post.effects[k], (v) => { post.effects[k] = v; post.update(); });
    const shadow = select([['1', '毎フレーム'], ['2', '2 に 1 回'], ['4', '4 に 1 回'], ['8', '8 に 1 回']], String(d.scene.shadows.schedule.interval) as '1', (v) => { d.scene.shadows.schedule.interval = Number(v); });
    this.root.append(
      el('div', { className: 'title' }, 'Cubirium ', el('small', {}, 'デバッグ（F3 で閉じる）')),
      this.stats,
      row('時間の速さ', speed),
      row('アンチエイリアス', aa, '解像度', scale),
      row(fx('ao', 'AO'), fx('dof', '被写界深度'), fx('bloom', 'ブルーム'), '影', shadow),
      row('ランプの明るさ', this.lampSlider()),
      row(btn('🐾 生き物を呼ぶ', d.callVisitor, '来るかどうかの判定を、すぐ 1 回行う'), btn('🦊 全種類', d.allVisitors, '訪問者を条件を見ずに全種類出す'), btn('帰す', d.clearVisitors, '訪問者をみんな帰す')),
      row(btn('全区画を開く', d.openAllPlots), btn('地形を作り直す', d.rebuild)),
      this.lifeText,
    );
    this.root.hidden = store.getItem(DEBUG_KEY) !== '1';
  }

  /** デスクランプの明るさ（0〜3 倍） */
  private lampSlider() {
    const out = el('span', { textContent: `×${this.d.lamp.get().toFixed(1)}` });
    const r = el('input', { type: 'range', min: '0', max: '3', step: '0.1', value: String(this.d.lamp.get()) });
    r.oninput = () => { this.d.lamp.set(Number(r.value)); out.textContent = `×${Number(r.value).toFixed(1)}`; };
    return el('span', {}, r, out);
  }

  get shown() { return !this.root.hidden; }

  set(on: boolean) {
    this.root.hidden = !on;
    this.store.setItem(DEBUG_KEY, on ? '1' : '0');
  }

  toggle() { this.set(!this.shown); }

  /** 毎フレーム呼ぶ（表示は 0.5 秒ごと） */
  update(dt: number) {
    const info = this.d.scene.renderer.info;
    info.autoReset = false;
    this.calls = info.render.drawCalls; this.tris = info.render.triangles;
    info.reset();
    this.frames++;
    this.acc += dt;
    this.worst = Math.max(this.worst, dt);
    if (this.acc < 0.5) return;
    this.fps = this.frames / this.acc;
    this.ms = (this.acc / this.frames) * 1000;
    const worst = this.worst * 1000;
    this.frames = 0; this.acc = 0; this.worst = 0;
    if (this.root.hidden) return;
    const { scene, terrain } = this.d, g = this.d.garden();
    const t = scene.controls.target, dist = scene.camera.position.distanceTo(t);
    const plots = g.plots.toString(2).split('').filter((b) => b === '1').length;
    this.stats.textContent = [
      `${this.fps.toFixed(0)} fps  ${this.ms.toFixed(1)} ms（遅い時 ${worst.toFixed(0)} ms）  ${this.d.backend}`,
      `描画 ${this.calls} 回  三角形 ${Math.round(this.tris / 1000)} 千`,
      `地形の作り直し ${terrain.ms.toFixed(0)} ms（区画 ${terrain.chunks} 個を作り直し・${terrain.builds} 回目）`,
      `注視点 ${t.x.toFixed(0)}, ${t.y.toFixed(0)}, ${t.z.toFixed(0)}  距離 ${dist.toFixed(0)}`,
      `区画 ${plots}  形 ${g.shapes.length}  木と花 ${g.plants.length}  道 ${g.paths.length}  建物 ${g.buildings.length}  整地 ${g.levels.length}  伐採 ${g.cleared.length}`,
      `時刻 ${g.time.hour.toFixed(2)}  季節 ${g.time.season}`,
    ].join('\n');
    const life = this.d.life();
    this.lifeText.textContent = `住人 ${life.residents.join('・') || 'なし'}\n訪問者 ${life.visitors.join('・') || 'なし'}\n${JSON.stringify(life.env)}`;
  }
}
