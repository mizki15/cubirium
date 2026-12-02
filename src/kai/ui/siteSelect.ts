/**
 * 建てる場所を選んで AI に頼む（コレクションの「AIと建物を作る」）。Ctrl+Z / Ctrl+Y で選んだ場所・高さを戻せる。
 * ① 場所：右ドラッグで領域を足す（長方形・楕円・塗る・消す。何回でも。離れた領域は 1 つの建物の足場になる）
 * ② 高さ：右ボタンを押したまま上下に動かす（選んだ場所の上に、高さの見本の箱が伸びる）
 * ③ 「ここに何を作りますか？」に書いて頼む → AI の窓が開き、場所の説明つきで 3 案を作る（できた案は棚に入れる）
 * 計算（選ぶ形・地図・プロンプト）は site.ts
 */
import * as THREE from 'three/webgpu';
import { FRAME } from '../../world/plots';
import type { WorldData } from '../../world/terrain';
import type { KaiScene } from '../scene';
import { SITE_HEIGHT, brushCells, components, ellipseCells, heightFromDrag, rectCells, type Site } from '../site';
import { Ghost } from './ghost';
import type { ToolHandler } from './interact';
import { icon, type IconName } from './icon';
import { UndoStack } from './undoStack';

type Shape = 'rect' | 'ellipse' | 'brush' | 'erase';
const SHAPES: [Shape, IconName, string, string][] = [
  ['rect', 'rect', '長方形', '右ドラッグで角から角まで'],
  ['ellipse', 'ellipse', '楕円', '右ドラッグで囲む四角に収まる楕円'],
  ['brush', 'brush', '塗る', '右ドラッグで塗った所'],
  ['erase', 'eraser', '消す', '右ドラッグで塗った所を外す'],
];

/** 戻せる姿：選んだマス・高さ・どの段か */
interface Snap { cells: number[]; height: number; step: 'select' | 'height' | 'ask' }
const EXAMPLES = ['石造りの橋', '赤い屋根のパン屋', '見晴らしの塔', '木の東屋', '鳥居のような門'];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...kids);
  return e;
}

export interface SiteSelectDeps {
  scene: KaiScene;
  world: () => WorldData | null;
  uiRoot: HTMLElement;
  /** 「AI に頼む」：選んだ場所と、作りたいもの */
  request: (site: Site, idea: string) => void;
  /** 道具を手放す（頼んだ後・やめる時） */
  done: () => void;
}

export class SiteSelector {
  readonly handler: ToolHandler;
  private cells = new Set<number>();
  private shape: Shape = 'rect';
  private step: 'select' | 'height' | 'ask' = 'select';
  private height = SITE_HEIGHT.start;
  private active = false;
  private ghost = new Ghost();
  private box: THREE.LineSegments;
  /** 高さの見本の箱（うっすら色の付いた面） */
  private fill: THREE.Mesh;
  private bar = el('div', { className: 'siteBar panel' });
  private drag: { y: number; h0: number } | null = null;
  private undo = new UndoStack<Snap>();
  /** 塗っている途中（1 回のドラッグを 1 つの取り消しにまとめる） */
  private painting = false;

  private snap(): Snap { return { cells: [...this.cells], height: this.height, step: this.step }; }
  private restore(s: Snap) { this.cells = new Set(s.cells); this.height = s.height; this.step = s.step; this.redraw(); }
  /** 変える前に今の姿を覚える */
  private remember() { this.undo.record(this.snap()); }

  constructor(private d: SiteSelectDeps) {
    d.scene.scene.add(this.ghost.mesh);
    this.box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x2f8fff }));
    this.fill = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x6fb7ff, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
    this.fill.renderOrder = 6;
    this.box.add(this.fill);
    this.box.visible = false;
    d.scene.scene.add(this.box);
    this.bar.hidden = true;
    d.uiRoot.append(this.bar);
    const land = (cs: number[]) => { const w = this.d.world(); return w ? cs.filter((c) => w.heights[c] > 0) : []; };
    const shapeCells = (a: { x: number; z: number }, b: { x: number; z: number }) => (this.shape === 'ellipse' ? ellipseCells(a, b) : rectCells(a, b));
    this.handler = {
      drag: true,
      preview: (_t, x, z, _r, _g, _w, start) => {
        if (this.step !== 'select') return { cols: [], ok: true };
        if (this.shape === 'brush' || this.shape === 'erase') return { cols: land(brushCells({ x, z }, 1)), ok: this.shape === 'brush' };
        return { cols: land(start ? shapeCells(start, { x, z }) : [x + z * FRAME]), ok: true };
      },
      place: (_t, x, z) => {
        if (this.step !== 'select') return null;
        if ((this.shape === 'brush' || this.shape === 'erase') && !this.painting) { this.painting = true; this.remember(); }
        if (this.shape === 'brush') for (const c of land(brushCells({ x, z }, 1))) this.cells.add(c);
        else if (this.shape === 'erase') for (const c of brushCells({ x, z }, 1)) this.cells.delete(c);
        this.redraw();
        return null; // 箱庭は変えない（選ぶだけ）
      },
      strokeEnd: (_t, a, b) => {
        this.painting = false;
        if (this.step !== 'select' || this.shape === 'brush' || this.shape === 'erase') return;
        this.remember();
        for (const c of land(shapeCells(a, b))) this.cells.add(c);
        this.redraw();
      },
    };
    // 高さ：右ボタンを押したまま上下に動かす（この間は、ほかの右ドラッグの操作に渡さない）
    const el2 = d.scene.renderer.domElement;
    el2.addEventListener('pointerdown', (e) => {
      if (!this.active || this.step !== 'height' || e.button !== 2) return;
      this.drag = { y: e.clientY, h0: this.height };
      this.remember();
      el2.setPointerCapture?.(e.pointerId);
      e.stopImmediatePropagation();
    }, { capture: true });
    el2.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      this.height = heightFromDrag(this.drag.h0, e.clientY - this.drag.y);
      this.redraw();
      e.stopImmediatePropagation();
    }, { capture: true });
    window.addEventListener('pointerup', (e) => { if (this.drag && e.button === 2) { this.drag = null; e.stopImmediatePropagation(); } }, { capture: true });
    // 選んでいる間の Ctrl+Z / Ctrl+Y は、場所選びを戻す（箱庭の取り消しには渡さない）。文字を書いている所では文字の取り消し
    window.addEventListener('keydown', (e) => {
      if (!this.active || !(e.ctrlKey || e.metaKey)) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT')) return;
      const k = e.key.toLowerCase();
      const back = k === 'z' && !e.shiftKey, fwd = k === 'y' || (k === 'z' && e.shiftKey);
      if (!back && !fwd) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const s = back ? this.undo.undo(this.snap()) : this.undo.redo(this.snap());
      if (s) this.restore(s);
    }, { capture: true });
  }

  /** 道具を持った・手放した */
  setActive(on: boolean) {
    if (on === this.active) return;
    this.active = on;
    if (on) { this.step = 'select'; this.cells.clear(); this.height = SITE_HEIGHT.start; this.undo.clear(); this.painting = false; this.idea = ''; }
    this.redraw();
  }

  /** AI の窓の「戻る」：選んだ場所・高さ・言葉のまま ③ に戻る（道具を持たせた後に呼ぶ） */
  resume(site: Site, idea: string) {
    this.cells = new Set(site.cells);
    this.height = site.height;
    this.step = 'ask';
    this.idea = idea;
    this.undo.clear();
    this.redraw();
  }
  /** ③ の欄に入れておく言葉 */
  private idea = '';

  /** 選んだ場所。水の上のマスは足を着けられないので外す（地図には水として出る。足場の数にも数えない） */
  get site(): Site {
    const w = this.d.world();
    const cells = [...this.cells].filter((c) => !w || w.heights[c] >= w.waterLevel).sort((a, b) => a - b);
    return { cells, height: this.height };
  }

  /** 選んだ場所の見本（青い板）・高さの箱・操作の帯を合わせる */
  redraw() {
    const w = this.d.world();
    this.bar.hidden = !this.active;
    if (!this.active || !w) { this.ghost.hide(); this.box.visible = false; return; }
    this.ghost.show([...this.cells], w.heights, 'site');
    this.drawBox(w);
    this.drawBar();
  }

  private drawBox(w: WorldData) {
    if (this.step === 'select' || !this.cells.size) { this.box.visible = false; return; }
    const cs = [...this.cells];
    const xs = cs.map((c) => c % FRAME), zs = cs.map((c) => Math.floor(c / FRAME));
    const x0 = Math.min(...xs), x1 = Math.max(...xs) + 1, z0 = Math.min(...zs), z1 = Math.max(...zs) + 1;
    const base = Math.max(...cs.map((c) => w.heights[c]));
    const half = FRAME / 2;
    this.box.scale.set(x1 - x0, this.height, z1 - z0);
    this.box.position.set((x0 + x1) / 2 - half, base + this.height / 2, (z0 + z1) / 2 - half);
    this.box.visible = true;
  }

  private drawBar() {
    const land = this.site.cells, n = land.length, parts = n ? components(land).length : 0;
    const btn = (label: string | (Node | string)[], f: () => void, opts: Record<string, unknown> = {}) => el('button', { onclick: f, ...opts }, ...(typeof label === 'string' ? [label] : label));
    const go = (step: Snap['step']) => () => { this.remember(); this.step = step; this.redraw(); };
    const info = el('span', { className: 'hint' }, n ? `足場 ${parts} か所・${n} マス` : 'まだ選んでいません');
    if (this.step === 'select') {
      this.bar.replaceChildren(
        el('b', {}, '① 建てる場所'),
        ...SHAPES.map(([s, ic, label, title]) => btn([icon(ic), label], () => { this.shape = s; this.drawBar(); }, { className: s === this.shape ? 'on' : '', title })),
        info,
        btn('全部消す', () => { this.remember(); this.cells.clear(); this.redraw(); }, { disabled: !this.cells.size }),
        btn(['次へ：高さ', icon('next', 'after')], go('height'), { className: 'primary', disabled: !n }),
        el('div', { className: 'hint' }, '右クリックで選択。複数選択可。離れた所を選ぶと、1 つの建物の足場になる（橋・門など）。'),
      );
    } else if (this.step === 'height') {
      this.bar.replaceChildren(
        el('b', {}, '② 高さ'),
        el('span', { className: 'siteHeight' }, `${this.height} マス`),
        info,
        btn([icon('back'), '戻る'], go('select')),
        btn(['次へ：何を作る？', icon('next', 'after')], go('ask'), { className: 'primary' }),
        el('div', { className: 'hint' }, '右ボタンを押したまま上下に動かすと、高さが変わります'),
      );
    } else {
      const idea = el('textarea', { rows: 2, placeholder: '例：苔むした石の橋', value: this.idea });
      idea.addEventListener('input', () => { this.idea = idea.value; });
      const send = () => {
        if (!idea.value.trim()) { idea.focus(); return; }
        this.d.request(this.site, idea.value.trim());
        this.d.done();
      };
      this.bar.replaceChildren(
        el('b', {}, '③ ここに何を作りますか？'),
        el('span', { className: 'hint' }, `${info.textContent}・高さ ${this.height} マス`),
        idea,
        el('div', { className: 'chips' }, ...EXAMPLES.map((t) => btn(t, () => { idea.value = t; idea.focus(); }, { className: 'small' }))),
        btn([icon('back'), '戻る'], go('height')),
        btn([icon('ai'), 'AI に頼む'], send, { className: 'primary' }),
      );
      // Enter で頼む（改行は Shift+Enter）。押したその時に頼む文をコピーする
      idea.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
      setTimeout(() => idea.focus(), 0);
    }
  }
}
