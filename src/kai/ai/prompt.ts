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
 * ありがちなミス（ちらつく重なり・左右の裏返し・屋根の向き・浮いた部品・すき間など）を、必ず避けさせる決まり。
 * 建物のとき kaiPrompt に入れる
 */
export const MISTAKES = `## Rules that must never be broken (the most common mistakes)
* No z-fighting (flickering faces). Two cubes must never have overlapping faces in the same plane. When a part is attached to a surface (window, door, frame, trim, sign, shutter, plank, tile, step, fence), either push it INTO the surface by at least 1 unit or keep its face at least 0.5 units in front of the surface. Never put two cubes with the same origin and size, and never let a decoration face be exactly flush with the wall face behind it. Roof tiles, floors and wall layers that overlap must be offset by at least 0.5 units
* No zero-thickness parts: every size component is at least 0.5 units. Walls, floors and roof planes are at least 1 unit thick
* No mirroring mistakes (X): the front faces -Z. Seen from the front, +X is the viewer's RIGHT and -X is the LEFT. "Left" and "right" in the request mean the viewer's left and right when looking at the front. Do not swap them, and do not mirror the building
* Front and entrance: the main entrance is on the front (-Z) wall. Doors reach down to the floor they open onto (y = 0 for the ground floor, or the top of the steps), are about 2 blocks tall and 1 block wide, and are visible from outside
* Roof direction: a gable roof's ridge runs along the LONGER side of the building, so the two slopes face the two long walls. The two roof planes must meet exactly at the ridge with no gap and no hole, use the same angle (usually 30-45 degrees), and be rotated around a pivot on their own ridge or eave line so they do not drift. For a ridge along X the slopes face -Z and +Z: rotate around X; for a ridge along Z rotate around Z. Check after rotating that each slope goes DOWN toward its eave and UP toward the ridge, not the other way round
* Roof rotation signs (the most frequent bug: an upside-down V roof, a valley that rises toward the outer walls). In this format, with the pivot on the ridge line (or on the eave line), a roof plane that lies on the -X side of the ridge uses rotation [0, 0, -angle] and a plane on the +X side uses [0, 0, +angle] (this is what the example does: left -30, right +30). A plane on the -Z (front) side of a ridge that runs along X uses [+angle, 0, 0] and a plane on the +Z (back) side uses [-angle, 0, 0]. With the opposite sign the outer edge goes UP and the roof becomes a V. Work out the height of each plane's outer edge before you output: it must be LOWER than the ridge
* Roofs cover everything: the roof covers the whole top of the walls with an overhang of 0.5-1 block on every side. The triangular gable ends under a gable roof are filled (with stepped cubes) so you cannot see through them
* Nothing floats: every part is supported by something below it or attached to something beside it. Walls stand on y = 0 (or on the floor/foundation), upper floors rest on walls or posts, balconies have brackets or posts, chimneys rise from the roof or a wall
* No gaps or cracks: walls meet at the corners (overlap the corner by the wall thickness), the roof touches the top of the walls, and there are no unintended holes. Windows and doors are the only openings
* Nothing below the ground: no cube goes below y = 0
* Base or plinth only when needed: a foundation, platform or plinth under the building is optional. Add one only when it really suits the building (for example a shrine on a stone platform, or a house on stilts by the water). Do not put a wide base under every building by default; most buildings simply stand on the ground
* Sizes make sense: a door is about 2 blocks tall, a window about 1 block, a floor about 3 blocks high, railings about 1 block high, steps about 0.5 block high
* Rotations: only use rotation where needed (roofs, braces, decorations). Give every rotated cube a pivot, and remember the rotation happens around that pivot, not around the cube's corner
* Symmetry: if the building should be symmetric, make the left and right halves match exactly (same sizes, mirrored positions)
* Checklist before you output: (1) no coplanar overlapping faces, (2) left/right not swapped, (3) entrance on the -Z side, (4) ridge along the longer side, both slopes meet, and every roof plane's outer edge is lower than the ridge (not a V), (5) nothing floats or goes below y = 0, (6) no gaps between walls and roof, (7) every size and count within the limits`;

/** スキル（docs/skills/cubirium-building/SKILL.md）の名前 */
export const SKILL_NAME = 'cubirium-building';

/**
 * スキルを入れた AI に渡す短い文：作ってほしいものと建てる場所だけ（仕様と見本はスキルにある）。
 * 見出し「What to build」「Building site」はスキルの説明にあり、スキルが呼ばれる手がかりになる
 */
export function skillPrompt(idea: string, site?: string): string {
  return `Use the ${SKILL_NAME} skill to build this, and output only the JSON.
## What to build (it may be written in Japanese)
${idea.trim()}${site ? `\n${site}` : ''}`;
}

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

${block ? '' : `${MISTAKES}
`}
## Example (${block ? 'small table' : 'small hut'})
${block ? BLOCK_EXAMPLE : EXAMPLE}
## Output

* Output only the JSON, in a single code block. Do not abbreviate, do not use "...", and do not write comments.
* If any parts intersect, check that the intersection is intended before you output.
* Check that nothing looks broken because of z-fighting.${block ? '' : `
* Before you output, go through the checklist in "Rules that must never be broken" one by one and fix anything that breaks a rule.`}`;
}

