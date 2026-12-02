/**
 * つくるモードの操作：道具で置く、置いた物を選んで動かす・回す・片付ける、取り消し。
 * 左ドラッグは視点（Shift で平行移動）、右ボタンで置く（押したままなぞると、ブラシ・伐採・整地・道）。
 * クリック（動かさずに離す）は、道具を持っていなければ物を選ぶ
 * 物の種類ごとの決まりは Placeable（選ぶ・動かす）と ToolHandler（置く）に分け、ここは手順だけを持つ
 */
import * as THREE from 'three/webgpu';
import { FRAME } from '../../world/plots';
import type { WorldData } from '../../world/terrain';
import type { GardenState, History } from '../state';
import type { KaiScene } from '../scene';
import { pickColumn } from './pick';
import type { Ghost } from './ghost';
import type { Shelf, Tool } from './shelf';

export type ObjKind = 'building' | 'plant' | 'path' | 'shape';
export interface Selected { kind: ObjKind; id: string }

/** 置いた物の種類ごとの決まり（選ぶ・動かす・回す・片付ける） */
export interface Placeable {
  kind: ObjKind;
  /** その列にある物の id（無ければ null） */
  hit(g: GardenState, col: number): string | null;
  cols(g: GardenState, id: string): number[];
  center(g: GardenState, id: string): { x: number; z: number } | null;
  move(g: GardenState, id: string, x: number, z: number, w: WorldData): GardenState | null;
  rotate(g: GardenState, id: string, w: WorldData): GardenState | null;
  remove(g: GardenState, id: string): GardenState;
  /** 動かす先に置けない理由（無ければ null） */
  why?(g: GardenState, id: string, x: number, z: number, w: WorldData): string | null;
}

/** 道具の決まり（置く） */
export interface ToolHandler {
  /** reason：置けない時の理由（カーソルのそばに出す） */
  preview(tool: Tool, x: number, z: number, rot: number, g: GardenState, w: WorldData, start: { x: number; z: number } | null): { cols: number[]; ok: boolean; reason?: string };
  /** prev：なぞりの中で、前に置いた列（なぞりの始まりは null） */
  place(tool: Tool, x: number, z: number, rot: number, g: GardenState, w: WorldData, start: { x: number; z: number } | null, prev?: { x: number; z: number } | null): GardenState | null;
  /** 右ドラッグで続けて置く（木と花のブラシ・整地）。start はなぞり始めの列 */
  drag?: boolean;
  /** 右ボタンを押した所から離した所まで（道） */
  twoPoint?: boolean;
  /** なぞり終わり（start：なぞり始めの列、end：最後の列）。長方形・楕円で場所を選ぶ時に使う */
  strokeEnd?(tool: Tool, start: { x: number; z: number }, end: { x: number; z: number }): void;
}

export interface InteractDeps {
  scene: KaiScene;
  history: History;
  world: () => WorldData | null;
  ghost: Ghost;
  shelf: Shelf;
  placeables: Placeable[];
  tools: Partial<Record<Tool['kind'], ToolHandler>>;
  changed: () => void;
  uiRoot: HTMLElement;
}

export class Interact {
  mode: 'view' | 'build' = 'view';
  private rot = 0;
  private selected: Selected | null = null;
  private moving = false;
  private start: { x: number; z: number } | null = null; // 道の始まり
  private stroke: GardenState | null = null; // ブラシのなぞりを始める前の状態
  private strokeStart: { x: number; z: number } | null = null;
  private strokePrev: { x: number; z: number } | null = null;
  private down: { x: number; y: number; button: number } | null = null;
  private hoverCol: { x: number; z: number } | null = null;
  private bar = document.createElement('div');
  /** 置けない理由（カーソルのそば） */
  private why = document.createElement('div');
  private pointer = { x: 0, y: 0 };

  constructor(private d: InteractDeps) {
    const el = d.scene.renderer.domElement;
    el.addEventListener('pointermove', (e) => this.onMove(e));
    el.addEventListener('pointerdown', (e) => this.onDown(e));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // 画面の外や棚の上で指を離しても、なぞりを終える
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('keydown', (e) => this.onKey(e));
    this.bar.className = 'actions panel';
    this.bar.hidden = true;
    const b = (label: string, f: () => void) => { const x = document.createElement('button'); x.textContent = label; x.onclick = f; return x; };
    this.bar.append(b('✋ 動かす', () => { this.moving = true; this.bar.hidden = true; }), b('↻ 回す', () => this.rotateSelected()), b('🗑 片付ける', () => this.removeSelected()));
    this.why.className = 'why panel';
    this.why.hidden = true;
    d.uiRoot.append(this.bar, this.why);
    d.shelf.onTool = () => { this.select(null); this.start = null; this.refreshGhost(); };
  }

  /** Esc で手放すもの（道具・選択・動かす途中・道の始まり）を持っているか */
  busy(): boolean { return this.mode === 'build' && !!(this.d.shelf.current || this.selected || this.moving || this.start); }

  setMode(m: 'view' | 'build') {
    this.mode = m;
    if (m === 'view') { this.d.shelf.setTool(null); this.select(null); }
    // 眺める時は右ドラッグで平行移動、つくる時は右ボタンで置く（平行移動は Shift ＋左）
    this.d.scene.controls.mouseButtons.RIGHT = m === 'build' ? null : THREE.MOUSE.PAN;
    this.refreshGhost();
  }

  private get handler() { const t = this.d.shelf.current; return t ? this.d.tools[t.kind] ?? null : null; }

  private colAt(e: PointerEvent) {
    const w = this.d.world();
    return w ? pickColumn(e, this.d.scene.renderer.domElement, this.d.scene.camera, w.heights) : null;
  }

  private onMove(e: PointerEvent) {
    if (this.mode !== 'build') return;
    this.pointer = { x: e.clientX, y: e.clientY };
    this.hoverCol = this.colAt(e);
    if (this.stroke && (e.buttons & 2) === 0) this.endStroke();
    if (this.stroke && this.hoverCol) this.brush(this.hoverCol);
    this.refreshGhost();
  }

  private onDown(e: PointerEvent) {
    if (e.button !== 0 && e.button !== 2) return;
    this.down = { x: e.clientX, y: e.clientY, button: e.button };
    if (this.mode !== 'build' || e.button !== 2 || this.moving) return;
    const tool = this.d.shelf.current, h = this.handler, c = this.colAt(e);
    if (!tool || !h || !c) return;
    if (h.drag) {
      this.stroke = this.d.history.current;
      this.strokeStart = c;
      this.strokePrev = null;
      this.d.scene.renderer.domElement.setPointerCapture?.(e.pointerId);
      this.brush(c);
    } else if (h.twoPoint) {
      this.start = c;
      this.d.scene.renderer.domElement.setPointerCapture?.(e.pointerId);
      this.refreshGhost();
    }
  }

  private onUp(e: PointerEvent) {
    if (!this.down || e.button !== this.down.button) return;
    const click = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 6;
    const button = this.down.button;
    this.down = null;
    if (this.stroke) { this.endStroke(); return; }
    if (this.mode !== 'build') return;
    const c = this.colAt(e) ?? this.hoverCol;
    const w = this.d.world();
    const g = this.d.history.current;
    const tool = this.d.shelf.current, h = this.handler;
    // 道：押した所から離した所まで
    if (this.start && h?.twoPoint && tool) {
      const next = c && w ? h.place(tool, c.x, c.z, this.rot, g, w, this.start) : null;
      this.start = null;
      if (next) this.commit(next);
      this.refreshGhost();
      return;
    }
    if (!click || !c || !w) return;
    if (this.moving && this.selected) {
      const p = this.placeable(this.selected.kind);
      const next = p?.move(g, this.selected.id, c.x, c.z, w);
      if (next) this.commit(next);
      this.moving = false;
      this.bar.hidden = false;
      this.refreshGhost();
      return;
    }
    if (tool && h) {
      if (button !== 2) return; // 道具を持っている時の左クリックは視点だけ
      const next = h.place(tool, c.x, c.z, this.rot, g, w, null);
      if (next) this.commit(next);
      this.refreshGhost();
      return;
    }
    // 道具を持っていない時は、物を選ぶ
    this.select(this.hitAt(g, c.x + c.z * FRAME));
  }

  /** なぞりの間は今の状態に植え足していき、終わった時に「始める前の状態」から 1 手として積む */
  private brush(c: { x: number; z: number }) {
    const tool = this.d.shelf.current, h = this.handler, w = this.d.world();
    if (!tool || !h || !w || !this.stroke) return;
    const p = this.strokePrev;
    if (p && p.x === c.x && p.z === c.z) return; // 同じ列の上では何もしない
    const next = h.place(tool, c.x, c.z, this.rot, this.d.history.current, w, this.strokeStart, p);
    this.strokePrev = c;
    if (next) {
      this.d.history.replace(next);
      this.d.changed();
    }
  }

  private endStroke() {
    const base = this.stroke, cur = this.d.history.current;
    const tool = this.d.shelf.current, h = this.handler;
    if (base && tool && h?.strokeEnd && this.strokeStart) h.strokeEnd(tool, this.strokeStart, this.strokePrev ?? this.strokeStart);
    this.stroke = null;
    this.strokeStart = null;
    this.strokePrev = null;
    if (base && (base.plants !== cur.plants || base.levels !== cur.levels || base.paths !== cur.paths || base.cleared !== cur.cleared || base.shapes !== cur.shapes)) this.d.history.pushFrom(base, cur);
  }

  private onKey(e: KeyboardEvent) {
    if ((e.target as HTMLElement)?.closest?.('input, textarea')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); if (this.d.history.undo()) this.afterHistory(); return; }
    if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); if (this.d.history.redo()) this.afterHistory(); return; }
    if (this.mode !== 'build') return;
    if (e.key === 'r' || e.key === 'R') {
      if (this.selected && !this.moving) this.rotateSelected();
      else { this.rot = (this.rot + 1) % 4; this.refreshGhost(); }
    }
    if (e.key === 'Escape') { this.start = null; this.moving = false; this.d.shelf.setTool(null); this.select(null); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && this.selected) this.removeSelected();
  }

  private afterHistory() {
    if (this.selected && !this.placeable(this.selected.kind)?.center(this.d.history.current, this.selected.id)) this.select(null);
    this.d.changed();
    this.refreshGhost();
  }

  private commit(next: GardenState) {
    this.d.history.push(next);
    this.d.changed();
  }

  private placeable(k: ObjKind) { return this.d.placeables.find((p) => p.kind === k); }

  /** 列にある物を、建物 → 植物 → 道 → 地形の形の順に探す */
  private hitAt(g: GardenState, col: number): Selected | null {
    for (const k of ['building', 'plant', 'path', 'shape'] as ObjKind[]) {
      const id = this.placeable(k)?.hit(g, col);
      if (id) return { kind: k, id };
    }
    return null;
  }

  select(s: Selected | null) {
    this.selected = s;
    this.moving = false;
    this.bar.hidden = !s;
    this.refreshGhost();
  }

  private rotateSelected() {
    const w = this.d.world();
    if (!this.selected || !w) return;
    const next = this.placeable(this.selected.kind)?.rotate(this.d.history.current, this.selected.id, w);
    if (next) this.commit(next);
    this.refreshGhost();
  }

  private removeSelected() {
    if (!this.selected) return;
    const p = this.placeable(this.selected.kind);
    if (p) this.commit(p.remove(this.d.history.current, this.selected.id));
    this.select(null);
  }

  /** 見本と、選んだ物の操作の位置を合わせる（変化のたびと毎フレーム） */
  refreshGhost() {
    const w = this.d.world(), g = this.d.history.current, gh = this.d.ghost;
    this.showWhy(null);
    if (!w || this.mode !== 'build') { gh.hide(); this.bar.hidden = true; return; }
    const tool = this.d.shelf.current, h = this.handler, c = this.hoverCol;
    if (this.moving && this.selected && c) {
      // 動かす先：選んだ物の範囲を、カーソルの位置へずらして見せる
      const p = this.placeable(this.selected.kind)!, ctr = p.center(g, this.selected.id);
      if (ctr) {
        const dx = c.x - Math.floor(ctr.x), dz = c.z - Math.floor(ctr.z);
        // 動かした先に置けるかを試して、置けなければ赤
        const ok = !!p.move(g, this.selected.id, c.x, c.z, w);
        gh.show(p.cols(g, this.selected.id).map((k) => k + dx + dz * FRAME), w.heights, ok ? 'ok' : 'bad');
        if (!ok) this.showWhy(p.why?.(g, this.selected.id, c.x, c.z, w) ?? 'ここには動かせません');
      }
      return;
    }
    if (this.selected) {
      const cols = this.placeable(this.selected.kind)?.cols(g, this.selected.id) ?? [];
      gh.show(cols, w.heights, 'selected');
      return;
    }
    if (tool && h && c) {
      // なぞっている間は、なぞり始めの列も渡す（長方形・楕円の見本）
      const pv = h.preview(tool, c.x, c.z, this.rot, g, w, this.start ?? (this.stroke ? this.strokeStart : null));
      gh.show(pv.cols, w.heights, pv.ok ? 'ok' : 'bad');
      if (!pv.ok && pv.reason) this.showWhy(pv.reason);
      return;
    }
    gh.hide();
  }

  private showWhy(text: string | null) {
    this.why.hidden = !text;
    if (!text) return;
    this.why.textContent = `置けません：${text}`;
    this.why.style.left = `${this.pointer.x + 16}px`;
    this.why.style.top = `${this.pointer.y + 18}px`;
  }

  /** 操作の帯を、選んだ物の上に出す */
  placeBar() {
    if (!this.selected || this.moving || this.mode !== 'build') return;
    const ctr = this.placeable(this.selected.kind)?.center(this.d.history.current, this.selected.id), w = this.d.world();
    if (!ctr || !w) return;
    const c = Math.floor(ctr.x) + Math.floor(ctr.z) * FRAME;
    const v = new THREE.Vector3(ctr.x - FRAME / 2, w.heights[c] + 3, ctr.z - FRAME / 2).project(this.d.scene.camera);
    const r = this.d.scene.renderer.domElement.getBoundingClientRect();
    this.bar.style.left = `${r.left + ((v.x + 1) / 2) * r.width}px`;
    this.bar.style.top = `${r.top + ((1 - v.y) / 2) * r.height}px`;
  }
}
