/**
 * 保存（localStorage、キーは kai: で始める。今の版の保存とは分ける。設計書 5.8）。
 * 読めない項目は捨て、全体が読めなければ null（新しい箱庭で始める）
 */
import { SPECIES, type Species } from '../creatures/animals';
import { parseBuilding, sanitizeDesign, type BuildingDesign } from '../build/geoParse';
import { KAI_LIMITS } from './buildShape';
import type { PlacedShape, ShapeKind, ShapeSize } from './terrain/shapes';
import type { GardenState, PlacedBuilding, PlacedLevel, PlacedPath, PlacedPlant, PlantKind, ResidentState, TimeSetting } from './state';

export const SAVE_VERSION = 1;
export const GARDEN_KEY = 'kai:garden';
export const SHELF_KEY = 'kai:shelf';

/** source は AI の返事（元の JSON）。言葉での手直しに使う */
export interface ShelfItem { id: string; design: BuildingDesign; name: string; prompt?: string; source?: string }

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown): v is string => typeof v === 'string';
import { ALL_PLOTS, FRAME, START_PLOT } from '../world/plots';
import { PATHS, type PathKind } from '../game/paths';

/** 枠の中の座標・列か */
const inFrame = (v: unknown): v is number => num(v) && v >= 0 && v < FRAME;
const colInFrame = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < FRAME * FRAME;
const list = <T>(v: unknown, f: (x: unknown) => T | null): T[] => (Array.isArray(v) ? v.map(f).filter((x): x is T => x !== null) : []);

const SHAPE_KINDS: ShapeKind[] = ['pond', 'hill', 'stream', 'flowerField', 'forest'];
const SIZES: ShapeSize[] = ['s', 'm', 'l'];
const PLANT_KINDS: PlantKind[] = ['broadleaf', 'conifer', 'flower'];

const shape = (v: unknown): PlacedShape | null =>
  isObj(v) && str(v.id) && SHAPE_KINDS.includes(v.kind as ShapeKind) && Number.isInteger(v.x) && Number.isInteger(v.z) && inFrame(v.x) && inFrame(v.z) && SIZES.includes(v.size as ShapeSize) && num(v.rot)
    ? { id: v.id, kind: v.kind as ShapeKind, x: v.x, z: v.z, size: v.size as ShapeSize, rot: v.rot } : null;
const plant = (v: unknown): PlacedPlant | null =>
  isObj(v) && str(v.id) && PLANT_KINDS.includes(v.kind as PlantKind) && inFrame(v.x) && inFrame(v.z) && num(v.rot) && num(v.scale)
    ? { id: v.id, kind: v.kind as PlantKind, x: v.x, z: v.z, rot: v.rot, scale: v.scale } : null;
const path = (v: unknown): PlacedPath | null =>
  isObj(v) && str(v.id) && Array.isArray(v.cols) && v.cols.every(colInFrame) && v.cols.length > 0
    ? { id: v.id, cols: [...(v.cols as number[])], ...(PATHS.some((p) => p.id === v.type) ? { type: v.type as PathKind } : {}) } : null;
const building = (v: unknown): PlacedBuilding | null =>
  isObj(v) && str(v.id) && str(v.designId) && Number.isInteger(v.x) && Number.isInteger(v.z) && inFrame(v.x) && inFrame(v.z) && num(v.rot) && num(v.placedAt)
    ? { id: v.id, designId: v.designId, x: v.x, z: v.z, rot: v.rot, placedAt: v.placedAt, ...(Number.isInteger(v.ground) && (v.ground as number) > 0 && (v.ground as number) < 256 ? { ground: v.ground as number } : {}) } : null;
const level = (v: unknown): PlacedLevel | null =>
  isObj(v) && str(v.id) && Number.isInteger(v.h) && (v.h as number) > 0 && (v.h as number) < 256 && Array.isArray(v.cols) && v.cols.length > 0 && v.cols.every(colInFrame)
    ? { id: v.id, cols: [...(v.cols as number[])], h: v.h as number } : null;
const resident = (v: unknown): ResidentState | null =>
  isObj(v) && num(v.id) && str(v.species) && Object.hasOwn(SPECIES, v.species) && str(v.name) && Number.isInteger(v.x) && Number.isInteger(v.z) && (v.x === -1 || inFrame(v.x)) && (v.z === -1 || inFrame(v.z)) && (v.homeId === null || str(v.homeId))
    ? { id: v.id, species: v.species as Species, name: v.name, x: v.x, z: v.z, homeId: v.homeId as string | null } : null;
const time = (v: unknown): TimeSetting =>
  isObj(v) && num(v.hour) && v.hour >= 0 && v.hour < 24 && [0, 1, 2, 3].includes(v.season as number) && typeof v.running === 'boolean' && typeof v.real === 'boolean'
    ? { hour: v.hour, season: v.season as TimeSetting['season'], running: v.running, real: v.real }
    : { hour: 8, season: 0, running: true, real: false };

export function saveGarden(g: GardenState, store: Storage = localStorage) {
  store.setItem(GARDEN_KEY, JSON.stringify({ v: SAVE_VERSION, garden: g }));
}

export function loadGarden(store: Storage = localStorage): GardenState | null {
  try {
    const raw = store.getItem(GARDEN_KEY);
    if (!raw) return null;
    const data: unknown = JSON.parse(raw);
    if (!isObj(data) || data.v !== SAVE_VERSION || !isObj(data.garden) || !num(data.garden.seed)) return null;
    const g = data.garden;
    return {
      seed: g.seed as number,
      shapes: list(g.shapes, shape),
      plants: list(g.plants, plant),
      paths: list(g.paths, path),
      buildings: list(g.buildings, building),
      levels: list(g.levels, level),
      // 開いた区画：真ん中の区画は必ず開いている
      plots: Number.isInteger(g.plots) && (g.plots as number) > 0 && (g.plots as number) <= ALL_PLOTS ? (g.plots as number) | (1 << START_PLOT) : 1 << START_PLOT,
      cleared: Array.isArray(g.cleared) ? [...new Set((g.cleared as unknown[]).filter(colInFrame))] : [],
      time: time(g.time),
      residents: list(g.residents, resident),
    };
  } catch {
    return null;
  }
}

export function saveShelf(items: ShelfItem[], store: Storage = localStorage) {
  store.setItem(SHELF_KEY, JSON.stringify(items));
}

export function loadShelf(store: Storage = localStorage): ShelfItem[] {
  try {
    return list(JSON.parse(store.getItem(SHELF_KEY) ?? '[]'), (v) => {
      if (!isObj(v) || !str(v.id) || !str(v.name)) return null;
      // 元の JSON があれば、改の上限で読み直す（今の版の sanitizeDesign は部品を 512 で切るため）
      const parsed = str(v.source) ? parseBuilding(v.source, KAI_LIMITS) : null;
      const design = parsed?.ok ? parsed.design : sanitizeDesign(v.design);
      return design ? { id: v.id, name: v.name, design, ...(str(v.prompt) ? { prompt: v.prompt } : {}), ...(str(v.source) ? { source: v.source } : {}) } : null;
    });
  } catch {
    return [];
  }
}
