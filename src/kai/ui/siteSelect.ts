/**
 * 建てる場所を選んで AI に頼む（棚の「建物」→「📐 場所を選んで頼む」）。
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

type Shape = 'rect' | 'ellipse' | 'brush' | 'erase';
const SHAPES: [Shape, string, string][] = [
  ['rect', '▭ 長方形', '右ドラッグで角から角まで'],
  ['ellipse', '◯ 楕円', '右ドラッグで囲む四角に収まる楕円'],
  ['brush', '🖌 塗る', '右ドラッグで塗った所'],
  ['erase', '🧽 消す', '右ドラッグで塗った所を外す'],
];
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
        if (this.shape === 'brush') for (const c of land(brushCells({ x, z }, 1))) this.cells.add(c);
        else if (this.shape === 'erase') for (const c of brushCells({ x, z }, 1)) this.cells.delete(c);
        this.redraw();
        return null; // 箱庭は変えない（選ぶだけ）
      },
      strokeEnd: (_t, a, b) => {
        if (this.step !== 'select' || this.shape === 'brush' || this.shape === 'erase') return;
        for (const c of land(shapeCells(a, b))) this.cells.add(c);
        this.redraw();
      },
    };
    // 高さ：右ボタンを押したまま上下に動かす（この間は、ほかの右ドラッグの操作に渡さない）
    const el2 = d.scene.renderer.domElement;
    el2.addEventListener('pointerdown', (e) => {
      if (!this.active || this.step !== 'height' || e.button !== 2) return;
      this.drag = { y: e.clientY, h0: this.height };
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
  }

  /** 道具を持った・手放した */
  setActive(on: boolean) {
    if (on === this.active) return;
    this.active = on;
    if (on) { this.step = 'select'; this.cells.clear(); this.height = SITE_HEIGHT.start; }
    this.redraw();
  }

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
    const btn = (label: string, f: () => void, opts: Record<string, unknown> = {}) => el('button', { textContent: label, onclick: f, ...opts });
    const info = el('span', { className: 'hint' }, n ? `足場 ${parts} か所・${n} マス` : 'まだ選んでいません');
    if (this.step === 'select') {
      this.bar.replaceChildren(
        el('b', {}, '① 建てる場所'),
        ...SHAPES.map(([s, label, title]) => btn(label, () => { this.shape = s; this.drawBar(); }, { className: s === this.shape ? 'on' : '', title })),
        info,
        btn('全部消す', () => { this.cells.clear(); this.redraw(); }, { disabled: !this.cells.size }),
        btn('次へ：高さ ▶', () => { this.step = 'height'; this.redraw(); }, { className: 'primary', disabled: !n }),
        el('div', { className: 'hint' }, '右ドラッグで選びます。何回でも足せます。離れた所を選ぶと、1 つの建物の足場になります（橋・門など）'),
      );
    } else if (this.step === 'height') {
      this.bar.replaceChildren(
        el('b', {}, '② 高さ'),
        el('span', { className: 'siteHeight' }, `${this.height} マス`),
        info,
        btn('◀ 戻る', () => { this.step = 'select'; this.redraw(); }),
        btn('次へ：何を作る？ ▶', () => { this.step = 'ask'; this.redraw(); }, { className: 'primary' }),
        el('div', { className: 'hint' }, '右ボタンを押したまま上下に動かすと、高さが変わります'),
      );
    } else {
      const idea = el('textarea', { rows: 2, placeholder: '例：苔むした石の橋' });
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
        btn('◀ 戻る', () => { this.step = 'height'; this.redraw(); }),
        btn('✨ AI に頼む', send, { className: 'primary' }),
      );
      idea.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send(); });
      setTimeout(() => idea.focus(), 0);
    }
  }
}
