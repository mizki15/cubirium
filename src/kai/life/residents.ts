/**
 * 住人の引っ越し（設計書 5.6）：家ができると、その家を気に入りそうな種類が引っ越してくる。
 * 名前のある住人は出ていかない。家を片付けると空き家へ移るか、家なしで暮らす
 */
import type { EnvCounts } from '../../eco/environment';
import type { Site } from '../../eco/residents';
import type { BuildingCharacter } from '../../build/character';
import { SPECIES_LIST, type Species } from '../../creatures/animals';
import type { ResidentState } from '../state';
import { residentWeight } from './weights';

export const MAX_RESIDENTS = 12;
export const MAX_SAME = 4;

export function pickMoveIn(house: { character: BuildingCharacter; site: Site }, residents: readonly ResidentState[], e: EnvCounts, rand: () => number): Species | null {
  if (residents.length >= MAX_RESIDENTS) return null;
  const count = (sp: Species) => residents.filter((r) => r.species === sp).length;
  const cands = SPECIES_LIST.filter((sp) => count(sp) < MAX_SAME).map((sp) => ({ sp, w: residentWeight(sp, house.character, house.site, e) }));
  const total = cands.reduce((a, c) => a + c.w, 0);
  if (total <= 0) return null;
  let t = rand() * total;
  for (const c of cands) { t -= c.w; if (t <= 0) return c.sp; }
  return cands[cands.length - 1].sp;
}

/** 家 houseId を片付けた後の住人（空き家へ順に移る。空き家が無ければ家なし） */
export function onHouseRemoved(houseId: string, residents: readonly ResidentState[], houses: readonly string[]): ResidentState[] {
  const used = new Set(residents.filter((r) => r.homeId && r.homeId !== houseId).map((r) => r.homeId));
  const empty = houses.filter((h) => h !== houseId && !used.has(h));
  return residents.map((r) => (r.homeId === houseId ? { ...r, homeId: empty.shift() ?? null } : r));
}

/**
 * 引っ越しを起こす家（新しく置いた家のうち、まだ引っ越しを起こしておらず、住人もいない家）。
 * 返した家は done に入れる（取り消し・やり直しで同じ家が戻っても、もう一度は起きない）
 */
export function housesToMoveInto(newIds: readonly string[], residents: readonly ResidentState[], done: Set<string>): string[] {
  const occupied = new Set(residents.map((r) => r.homeId));
  const out = newIds.filter((id) => !done.has(id) && !occupied.has(id));
  for (const id of out) done.add(id);
  return out;
}
