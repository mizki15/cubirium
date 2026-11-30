/**
 * 生き物の来やすさ（設計書 5.6）：閾値は使わず、土地と家の様子から重みを出す。
 * 時刻・季節が合わない時だけ 0。合う時は、どんなに条件から遠くても最小 MIN_WEIGHT は残す（何を作っても誰かが来る）
 */
import { sharePct, type EnvCounts } from '../../eco/environment';
import { DEEP_MIN_COLS, HIGH_MIN_COLS, RARITY_CHANCE, RESIDENT_NEEDS, type Moment, type Needs, type VisitorDef } from '../../eco/species';
import { HOME_PREFS, shares, type Site } from '../../eco/residents';
import type { BuildingCharacter } from '../../build/character';
import type { Species } from '../../creatures/animals';

export const MIN_WEIGHT = 0.05;
/** 目安を超えて広いほど来やすいが、目安の 2 倍で頭打ち */
const MAX_FACTOR = 2;
/** 好きな家（形と場所がそろう）なら、この倍 */
const LIKED_MUL = 4;

/** 条件にどれだけ近いか（1 が目安ちょうど） */
export function needFactor(n: Needs, e: EnvCounts): number {
  let f = 1;
  for (const l of n.land ?? []) {
    const p = l.lands.reduce((a, k) => a + sharePct(e, k), 0);
    if (l.min !== undefined) f *= Math.min(MAX_FACTOR, p / l.min);
    if (l.max !== undefined && p > l.max) f *= l.max / p;
  }
  if (n.wild?.min !== undefined && e.wild < n.wild.min) f *= 0.5;
  if (n.wild?.max !== undefined && e.wild > n.wild.max) f *= 0.5;
  if (n.crops && e.crops < 1) f *= 0.3; // 改には畑が無いので、作物の要る種類はたまにだけ
  if (n.deep && e.deepWater < DEEP_MIN_COLS) f *= 0.3;
  if (n.high && e.high < HIGH_MIN_COLS) f *= 0.3;
  if (n.houses !== undefined && e.houses < n.houses) f *= (e.houses + 0.5) / (n.houses + 0.5);
  if (n.litHouses !== undefined) f *= e.litHouses >= n.litHouses ? 1 + e.litHouses : 0.2;
  return f;
}

export function visitorWeight(v: VisitorDef, e: EnvCounts, m: Moment): number {
  if (!v.when(m)) return 0;
  const w = RARITY_CHANCE[v.rarity] * Math.max(MIN_WEIGHT, needFactor(v.need, e));
  // 灯りの多い家があると、ホタルは遠のく（場所の個性のトレードオフ。0 にはしない）
  return v.id === 'firefly' ? w / (1 + e.litHouses) : w;
}

export function residentWeight(sp: Species, home: BuildingCharacter, site: Site, e: EnvCounts): number {
  const pref = HOME_PREFS[sp];
  const liked = pref.shape(home, shares(home)) && (!pref.site || site[pref.site]);
  return Math.max(MIN_WEIGHT, needFactor(RESIDENT_NEEDS[sp], e)) * (liked ? LIKED_MUL : 1);
}
