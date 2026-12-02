/**
 * 前に棚に最初から入れていた見本の小屋（今は入れない。前の保存から外すのと、テストの小さな建物に使う）。文面は src/build/aiPrompt.ts の例（EXAMPLE）と同じもの
 * （今の版のファイルは書き換えないので、ここに写した）
 */
import { parseBuilding, type BuildingDesign } from '../build/geoParse';

/** 見本の小屋の元の JSON（言葉で手直しを頼む時に渡す） */
export const SAMPLE_SOURCE = `{
  "format_version": "1.12.0",
  "minecraft:geometry": [{
    "description": { "identifier": "geometry.small_hut" },
    "bones": [
      { "name": "stone_8f959c_base", "pivot": [0, 0, 0], "cubes": [ { "origin": [-24, 0, -24], "size": [48, 4, 48] } ] },
      { "name": "wood_a07a4e_wall",  "pivot": [0, 0, 0], "cubes": [ { "origin": [-20, 4, -20], "size": [40, 28, 40] } ] },
      { "name": "wood_6e4c2e_door", "parent": "wood_a07a4e_wall", "pivot": [0, 0, 0], "cubes": [ { "origin": [-5, 4, -21], "size": [10, 20, 1] } ] },
      { "name": "mineral_bfd8e0_glass", "parent": "wood_a07a4e_wall", "pivot": [0, 0, 0], "cubes": [ { "origin": [10, 14, -21], "size": [6, 6, 1] } ] },
      { "name": "wood_a07a4e_gable", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-13, 32, -20], "size": [26, 4, 40] },
        { "origin": [-6, 36, -20], "size": [12, 4, 40] }
      ] },
      { "name": "soil_c8403c_roof", "pivot": [0, 44, 0], "cubes": [
        { "origin": [-28, 44, -24], "size": [28, 3, 48], "pivot": [0, 44, 0], "rotation": [0, 0, -30] },
        { "origin": [0, 44, -24], "size": [28, 3, 48], "pivot": [0, 44, 0], "rotation": [0, 0, 30] }
      ] }
    ]
  }]
}`;

export const SAMPLE_HUT: BuildingDesign = (() => {
  const r = parseBuilding(SAMPLE_SOURCE);
  if (!r.ok) throw new Error('見本の小屋が読めません');
  return { ...r.design, name: '見本の小屋' };
})();
