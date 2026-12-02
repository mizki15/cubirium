/**
 * 棚に最初から入れておく建物「二階建てログハウス」（元の JSON は logHouse.geo.json）
 */
import { parseBuilding, type BuildingDesign } from '../../build/geoParse';
import { KAI_LIMITS } from '../buildShape';
import SOURCE from './logHouse.geo.json?raw';

/** 元の JSON（言葉で手直しを頼む時に渡す） */
export const LOG_HOUSE_SOURCE: string = SOURCE;

export const LOG_HOUSE: BuildingDesign = (() => {
  const r = parseBuilding(LOG_HOUSE_SOURCE, KAI_LIMITS);
  if (!r.ok) throw new Error('二階建てログハウスが読めません');
  return { ...r.design, name: '二階建てログハウス' };
})();
