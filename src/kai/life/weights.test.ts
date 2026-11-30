import { describe, expect, it } from 'vitest';
import { emptyEnv, type EnvCounts } from '../../eco/environment';
import { VISITOR, VISITORS, type Moment } from '../../eco/species';
import { SPECIES_LIST } from '../../creatures/animals';
import { residentWeight, visitorWeight } from './weights';
import type { BuildingCharacter } from '../../build/character';

const env = (p: Partial<EnvCounts>): EnvCounts => ({ ...emptyEnv(), ground: 100, ...p });
const spring = (hour: number): Moment => ({ season: 0, seasonProgress: 0.3, hour, raining: false });
const house: BuildingCharacter = { areas: { wood: 30 }, glass: 0, totalArea: 30, footprint: 9, height: 4, volume: 30, nature: 4, light: 0, size: 2 };
const site = { water: false, forest: false, meadow: true, wetland: false, high: false };

describe('来やすさの重み', () => {
  it('森だけ・草原だけ・建物だけの箱庭のどれでも、来られる訪問者が 1 種類以上ある', () => {
    for (const e of [env({ forest: 90 }), env({ meadow: 90 }), env({ human: 60, houses: 3 })]) {
      expect(VISITORS.some((v) => visitorWeight(v, e, spring(12)) > 0)).toBe(true);
    }
  });

  it('どの訪問者も、時刻と季節が合えば重みは 0 にならない', () => {
    const e = env({});
    for (const v of VISITORS) for (const m of [spring(12), spring(22), { ...spring(12), season: 3 }, { ...spring(6), season: 2 }]) {
      if (v.when(m)) expect(visitorWeight(v, e, m)).toBeGreaterThan(0);
      else expect(visitorWeight(v, e, m)).toBe(0);
    }
  });

  it('どの住人も、家があれば重みは 0 にならない', () => {
    for (const sp of SPECIES_LIST) expect(residentWeight(sp, house, site, env({}))).toBeGreaterThan(0);
  });

  it('森を広げると森の訪問者の重みが上がり、草原の訪問者が下がる', () => {
    const small = env({ forest: 10, meadow: 40 }), big = env({ forest: 40, meadow: 10 });
    const m = spring(12);
    expect(visitorWeight(VISITOR.woodpecker, big, m)).toBeGreaterThan(visitorWeight(VISITOR.woodpecker, small, m));
    expect(visitorWeight(VISITOR.skylark, big, m)).toBeLessThan(visitorWeight(VISITOR.skylark, small, m));
  });

  it('灯りのある家が多いとホタルは来にくく、ヤモリは来やすい', () => {
    const night = spring(22), summerNight = { ...night, season: 1 };
    const dark = env({ waterside: 20, houses: 2, litHouses: 0 }), lit = env({ waterside: 20, houses: 2, litHouses: 2 });
    expect(visitorWeight(VISITOR.firefly, lit, summerNight)).toBeLessThan(visitorWeight(VISITOR.firefly, dark, summerNight));
    expect(visitorWeight(VISITOR.gecko, lit, summerNight)).toBeGreaterThan(visitorWeight(VISITOR.gecko, dark, summerNight));
  });

  it('好きな家の形と場所がそろうと、住人の重みが上がる', () => {
    const small: BuildingCharacter = { ...house, size: 1, height: 3 }; // うさぎの好きな小さく低い家
    expect(residentWeight('rabbit', small, site, env({ meadow: 20 }))).toBeGreaterThan(residentWeight('rabbit', small, { ...site, meadow: false }, env({ meadow: 20 })));
  });
});
