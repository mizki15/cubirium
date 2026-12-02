/**
 * 改で AI に建物を頼む文。今の版の src/build/aiPrompt.ts の buildPrompt を写し、
 * 上限を改の KAI_LIMITS にして、大きめ（見本の小屋の 2〜3 倍）に作るよう頼む文を足したもの
 * （今の版のファイルは書き換えないので、ここに写した）
 */
import { UNITS_PER_VOXEL, type Limits } from '../../build/limits';
import { MAT_DEFAULT_HEX, MAT_IDS } from '../../build/palette';
import { KAI_LIMITS } from '../buildShape';

const hex6 = (h: number) => h.toString(16).padStart(6, '0');
/** 素材の説明（AI 向けの英語） */
const MAT_NOTE: Record<string, string> = {
  wood: 'wood (walls, posts, doors, planks, logs)',
  fiber: 'fiber (thatch, straw, ivy, hedges, flowers, cloth)',
  stone: 'stone (foundations, stone walls, slate roofs, paving)',
  mineral: 'mineral (glass, iron, plaster, shells, metal)',
  soil: 'soil (brick, clay tiles, terracotta, earth)',
};

const EXAMPLE = `{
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

/** マイブロック（v0.20.6）の例：小さな机（立方体を埋めない。脚の間は空いている） */
const BLOCK_EXAMPLE = `{
  "format_version": "1.12.0",
  "minecraft:geometry": [{
    "description": { "identifier": "geometry.small_table" },
    "bones": [
      { "name": "wood_b08454_top", "pivot": [0, 0, 0], "cubes": [ { "origin": [-7, 10, -7], "size": [14, 2, 14] } ] },
      { "name": "wood_6e4c2e_legs", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-6, 0, -6], "size": [2, 10, 2] },
        { "origin": [4, 0, -6], "size": [2, 10, 2] },
        { "origin": [-6, 0, 4], "size": [2, 10, 2] },
        { "origin": [4, 0, 4], "size": [2, 10, 2] }
      ] },
      { "name": "fiber_e8dcc0_cloth", "pivot": [0, 0, 0], "cubes": [ { "origin": [-5, 12, -5], "size": [10, 1, 10] } ] }
    ]
  }]
}`;

/**
 * AI に渡す説明文。site：建てる場所の説明（site.ts の sitePrompt。あれば大きさの目安の代わりに場所に合わせる）。block：マイブロック（v0.20.6。1 × 1 × 1 の中に収まる小さな物。立方体を埋める必要は無い）
 */
export function kaiPrompt(idea: string, site?: string): string {
  const opts = { block: false };
  const U = UNITS_PER_VOXEL;
  const block = !!opts.block;
  const L: Limits = KAI_LIMITS;
  const mats = MAT_IDS.map((m) => `   * ${m}: ${MAT_NOTE[m]} (default color ${hex6(MAT_DEFAULT_HEX[m])})`).join('\n');
  const what = block ? 'a small low-poly object that fits inside ONE block' : 'a low-poly building';
  return `You are an assistant that creates 3D models. Strictly follow the specification below and create ${what}
as Minecraft Bedrock geometry JSON (the Blockbench "Bedrock Entity" format, .geo.json).
## What to build (it may be written in Japanese)
${idea.trim()}
## Specification (must follow)

* Format: "format_version": "1.12.0", with exactly one entry in "minecraft:geometry". Build the parts as "cubes" inside "bones" (groups)
* Cubes: "origin" (the coordinates of the smallest corner), "size" (width, height, depth), and if needed "pivot" (the center of rotation) and "rotation" (degrees, [x, y, z])
* Groups can also have "pivot" and "rotation". To nest a group, give the child "parent": "<parent name>". Write pivots in the coordinates of the whole building, not relative to the parent
* Cubes only. Do not use "poly_mesh". "uv" and textures are not needed (they are ignored if present)
* Units: ${U} units = 1 block (about 1 m). Y is up. The bottom of the ${block ? 'object' : 'building'} is at y = 0, centered around x = 0, z = 0
* Orientation: the front faces -Z (north). Seen from the front, +X is on the right
${block
    ? `* Size: the whole object must fit inside one block, including any rotation: x and z from -${L.widthUnits / 2} to ${L.widthUnits / 2} units, y from 0 to ${L.heightUnits} units
* It does NOT have to fill the block. Model the real shape of the thing (a table has legs with empty space between them, a pot is round-ish and smaller than the block, a lantern is small). Do not just make a full cube unless the thing really is a cube (like a crate or a hay bale)
* Use proportions that look right at this small size; tiny details thinner than 1 unit will not be visible`
    : `* Size: including any rotation, width and depth within ${L.widthUnits} units (${L.widthUnits / U} blocks), height within ${L.heightUnits} units (${L.heightUnits / U} blocks)
${site ? '* Scale: fit the building site described below (its footprint, footings and height decide the size)' : `* Scale: make it generous, about 2-3 times the size of the small hut in the example. A house is usually 6-12 blocks wide and deep and 5-10 blocks tall; a tower or a large hall can be bigger. Put enough detail (windows, doors, beams, steps, chimneys) so it does not look empty at this size`}
* Bridges and decks: animals can walk on low flat parts whose top is at most ${2.5 * U} units (2.5 blocks) above the bottom, so keep a bridge's walking floor that low (a gentle arch is fine) and put railings along the sides. It can span water as long as both ends rest on land`}
* Counts: at most ${L.cubes} cubes, ${L.bones} groups, and ${L.depth} levels of nesting. The whole JSON must be within ${L.fileBytes / 1024} KB
* Materials and colors: decided by the group name, "<material>_<rrggbb>" or "<material>_<rrggbb>_<anything>" (e.g. wood_8a5a3c_door, stone_6f7780_base). <rrggbb> is any color as 6 lowercase hex digits. A group without a material name uses its parent group's material and color
* Materials (choose the one the part is made of; the color can be anything):
${mats}
${site ? `${site}
` : ''}* Windows: add "_glass" to the name (e.g. mineral_bfd8e0_glass). Windows glow at night${block ? `
* The materials also decide what the player gets when the block is dug up (by visible surface area), so choose them to match what the object is made of` : ''}

## Example (${block ? 'small table' : 'small hut'})
${block ? BLOCK_EXAMPLE : EXAMPLE}
## Output

* Output only the JSON, in a single code block. Do not abbreviate, do not use "...", and do not write comments.
* If any parts intersect, check that the intersection is intended before you output.
* Check that nothing looks broken because of z-fighting.`;
}

