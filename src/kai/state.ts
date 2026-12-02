/**
 * 箱庭の状態（種と、置いた物の一覧）と、取り消しの記録。
 * 地形はこの状態から毎回作り直すので、取り消し・保存は一覧を差し替えるだけで済む（設計書 5.4・5.8）
 */
import { NAMES, type Species } from '../creatures/animals';
import { pickName } from '../creatures/place';
import { FRAME, START_PLOT } from '../world/plots';
import { footprint, type PlacedShape } from './terrain/shapes';
import type { PathKind } from '../game/paths';

export type PlantKind = 'broadleaf' | 'conifer' | 'flower';
export interface PlacedPlant { id: string; kind: PlantKind; x: number; z: number; rot: number; scale: number }
/** type：道の種類（今の版の土の道・砂利道・石畳・板の道・れんが道。無ければ土の道） */
export interface PlacedPath { id: string; cols: number[]; type?: PathKind }
/** ground：置いた時にならした足元の高さ（前の保存には無い。その時は足元のいちばん高い地面に置く） */
export interface PlacedBuilding { id: string; designId: string; x: number; z: number; rot: number; placedAt: number; ground?: number }
/** 整地：cols を高さ h にそろえる（なぞり 1 回ぶん） */
export interface PlacedLevel { id: string; cols: number[]; h: number }
export interface TimeSetting { hour: number; season: 0 | 1 | 2 | 3; running: boolean; real: boolean }
/** x・z が -1 の住人は、まだ箱庭に置いていない（生き物の管理役が置き場所を選ぶ） */
export interface ResidentState { id: number; species: Species; name: string; x: number; z: number; homeId: string | null }

export interface GardenState {
  seed: number;
  shapes: PlacedShape[];
  plants: PlacedPlant[];
  paths: PlacedPath[];
  buildings: PlacedBuilding[];
  levels: PlacedLevel[];
  /** 開いた区画（ビットのマスク。最初は真ん中の 1 区画） */
  plots: number;
  /** 伐採した列（生成の木と花・森と花畑の木と花をそこに出さない） */
  cleared: number[];
  time: TimeSetting;
  residents: ResidentState[];
}

export function newGarden(seed: number, rand: () => number = Math.random): GardenState {
  const n = rand() < 0.5 ? 1 : 2;
  const residents: ResidentState[] = [];
  const used = new Set<string>();
  for (let i = 0; i < n; i++) {
    const name = pickName(NAMES, used, rand);
    used.add(name);
    residents.push({ id: i + 1, species: 'rabbit', name, x: -1, z: -1, homeId: null });
  }
  return { seed, shapes: [], plants: [], paths: [], buildings: [], levels: [], plots: 1 << START_PLOT, cleared: [], time: { hour: 8, season: 0, running: true, real: false }, residents };
}

const colOf = (x: number, z: number) => Math.floor(x) + Math.floor(z) * FRAME;

/** 形の上にあるもの（植物・建物は根元の列、道は 1 列でも乗っていれば） */
function onShape(g: GardenState, s: PlacedShape) {
  const cols = new Set(footprint(s));
  return {
    plants: new Set(g.plants.filter((p) => cols.has(colOf(p.x, p.z))).map((p) => p.id)),
    buildings: new Set(g.buildings.filter((b) => cols.has(colOf(b.x, b.z))).map((b) => b.id)),
    paths: new Set(g.paths.filter((p) => p.cols.some((c) => cols.has(c))).map((p) => p.id)),
    cols,
  };
}

/** 形を (x, z) へ動かす。上の植物・建物・道も同じだけ動く */
export function moveShape(g: GardenState, id: string, x: number, z: number): GardenState {
  const s = g.shapes.find((t) => t.id === id);
  if (!s) return g;
  const dx = x - s.x, dz = z - s.z;
  const on = onShape(g, s);
  return {
    ...g,
    shapes: g.shapes.map((t) => (t.id === id ? { ...t, x, z } : t)),
    plants: g.plants.map((p) => (on.plants.has(p.id) ? { ...p, x: p.x + dx, z: p.z + dz } : p)),
    buildings: g.buildings.map((b) => (on.buildings.has(b.id) ? { ...b, x: b.x + dx, z: b.z + dz } : b)),
    paths: g.paths.map((p) => (on.paths.has(p.id) ? { ...p, cols: p.cols.map((c) => c + dx + dz * FRAME) } : p)),
  };
}

/** 形を片付ける。上の植物・建物は一緒に消え、道は形の上の列だけ消える */
export function removeShape(g: GardenState, id: string): GardenState {
  const s = g.shapes.find((t) => t.id === id);
  if (!s) return g;
  const on = onShape(g, s);
  return {
    ...g,
    shapes: g.shapes.filter((t) => t.id !== id),
    plants: g.plants.filter((p) => !on.plants.has(p.id)),
    buildings: g.buildings.filter((b) => !on.buildings.has(b.id)),
    paths: g.paths.map((p) => ({ ...p, cols: p.cols.filter((c) => !on.cols.has(c)) })).filter((p) => p.cols.length > 0),
  };
}

export const HISTORY_MAX = 100;

/** 取り消しの記録。住人は記録しない（取り消しても今の住人のまま） */
export class History {
  private past: GardenState[] = [];
  private future: GardenState[] = [];
  private now: GardenState;
  constructor(initial: GardenState) { this.now = initial; }
  get current(): GardenState { return this.now; }

  push(next: GardenState) {
    this.past.push(this.now);
    if (this.past.length > HISTORY_MAX) this.past.shift();
    this.future = [];
    this.now = next;
  }

  /**
   * 途中を replace で進めた操作（ブラシのなぞり）を、始める前の状態 base から 1 手として積む。
   * 取り消すと base に戻る（住人と時刻は今のまま）
   */
  pushFrom(base: GardenState, next: GardenState) {
    this.past.push(base);
    if (this.past.length > HISTORY_MAX) this.past.shift();
    this.future = [];
    this.now = next;
  }

  /** 記録せずに今の状態を差し替える（住人の動き・時刻など） */
  replace(next: GardenState) { this.now = next; }

  undo(): boolean {
    const prev = this.past.pop();
    if (!prev) return false;
    this.future.push(this.now);
    this.now = { ...prev, residents: this.now.residents, time: this.now.time };
    return true;
  }

  redo(): boolean {
    const next = this.future.pop();
    if (!next) return false;
    this.past.push(this.now);
    this.now = { ...next, residents: this.now.residents, time: this.now.time };
    return true;
  }
}
