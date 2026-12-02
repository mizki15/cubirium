import { describe, expect, it } from 'vitest';
import { parseBuilding } from '../../build/geoParse';
import { KAI_LIMITS } from '../buildShape';
import { invertedRoof } from './roofCheck';
import { SAMPLE_HUT } from '../sampleHut';

const geo = (roof: string) => `{"format_version":"1.12.0","minecraft:geometry":[{"description":{"identifier":"geometry.t"},"bones":[
  {"name":"wood_a07a4e_wall","pivot":[0,0,0],"cubes":[{"origin":[-20,0,-20],"size":[40,28,40]}]},
  {"name":"soil_c8403c_roof","pivot":[0,40,0],"cubes":[${roof}]}]}]}`;
const design = (roof: string) => {
  const r = parseBuilding(geo(roof), KAI_LIMITS);
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.design;
};

describe('屋根の V 字（裏返り）を見つける', () => {
  it('左右に下がる正しい屋根（Z 回転、左 -30・右 +30）は裏返っていない', () => {
    const d = design(`{"origin":[-24,40,-22],"size":[24,2,44],"pivot":[0,40,0],"rotation":[0,0,-30]},{"origin":[0,40,-22],"size":[24,2,44],"pivot":[0,40,0],"rotation":[0,0,30]}`);
    expect(invertedRoof(d)).toBe(false);
  });
  it('符号を逆にした V 字の屋根は裏返っている', () => {
    const d = design(`{"origin":[-24,40,-22],"size":[24,2,44],"pivot":[0,40,0],"rotation":[0,0,30]},{"origin":[0,40,-22],"size":[24,2,44],"pivot":[0,40,0],"rotation":[0,0,-30]}`);
    expect(invertedRoof(d)).toBe(true);
  });
  it('前後に下がる正しい屋根（X 回転、正面側 +30・後ろ側 -30）は裏返っていない', () => {
    const d = design(`{"origin":[-22,40,-24],"size":[44,2,24],"pivot":[0,40,0],"rotation":[30,0,0]},{"origin":[-22,40,0],"size":[44,2,24],"pivot":[0,40,0],"rotation":[-30,0,0]}`);
    expect(invertedRoof(d)).toBe(false);
  });
  it('X 回転の符号を逆にした屋根は裏返っている', () => {
    const d = design(`{"origin":[-22,40,-24],"size":[44,2,24],"pivot":[0,40,0],"rotation":[-30,0,0]},{"origin":[-22,40,0],"size":[44,2,24],"pivot":[0,40,0],"rotation":[30,0,0]}`);
    expect(invertedRoof(d)).toBe(true);
  });
  it('傾いた板が無ければ（平屋根）裏返っていない', () => {
    expect(invertedRoof(design(`{"origin":[-22,40,-22],"size":[44,2,44]}`))).toBe(false);
  });
  it('見本の小屋は裏返っていない', () => {
    expect(invertedRoof(SAMPLE_HUT)).toBe(false);
  });
});
