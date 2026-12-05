---
name: cubirium-building
description: Build a low-poly building for the Cubirium miniature-garden game as Minecraft Bedrock geometry JSON (Blockbench "Bedrock Entity" .geo.json, cubes only). Use whenever the player asks for a building, house, tower, shrine, bridge, gate, shop, hut or any other structure to place in the garden, or pastes a request that contains "What to build" and/or "Building site". Covers the format, units, size limits, material naming, fitting a selected building site, how to build each part (walls, posts, doors, windows, roofs, gables, chimneys, porches, towers), and the checks that prevent broken roofs, z-fighting and floating parts.
---

# Building a structure for Cubirium

You turn the player's request (often written in Japanese) into ONE building, delivered as Minecraft Bedrock geometry JSON that the game reads directly. The game only reads cubes, group names and positions; everything else is ignored.

Work in this order: **read the request → plan in blocks → build part by part → check → output**. Do not skip the plan and the check; most broken buildings come from writing cubes before the layout is decided.

## 1. Read the request

- **What to build**: the kind of building, its style, size words ("small", "big", "two-storey"), materials, colors, and any left/right details.
- **Building site** (optional): if the request has a "Building site" section, the site decides the footprint, the height and where the building may touch the ground. It overrides the general size guidance below. See section 5.
- If something is ambiguous, choose the most natural interpretation and build it. Do not ask questions; the game expects a finished JSON.

## 2. Format (must follow)

- `"format_version": "1.12.0"`, exactly one entry in `"minecraft:geometry"`, with a `"description": { "identifier": "geometry.<snake_case_name>" }`.
- Parts are `"cubes"` inside `"bones"` (groups).
- Cube: `"origin"` (smallest corner), `"size"` [width, height, depth], optional `"pivot"` (center of rotation) and `"rotation"` (degrees, [x, y, z]).
- Groups may also have `"pivot"` and `"rotation"`. To nest, give the child `"parent": "<parent name>"`. Pivots are always in whole-building coordinates, not relative to the parent. Nesting is rarely needed; flat groups with `"pivot": [0, 0, 0]` are fine.
- Cubes only. No `"poly_mesh"`. `"uv"` and textures are not needed.
- Group names must be unique.

## 3. Space, units and limits

- **16 units = 1 block (about 1 m).** Y is up.
- The bottom of the building is at **y = 0**, centered on **x = 0, z = 0**. Nothing goes below y = 0.
- **The front faces -Z.** Seen from the front, **+X is the viewer's right**, -X is the left. "Left/right" in the request always mean the viewer's left/right when looking at the front.
- Limits (including rotated parts):
  - width and depth: within **480 units (30 blocks)**, i.e. x and z from -240 to 240
  - height: within **640 units (40 blocks)**
  - at most **1536 cubes**, **256 groups**, **16 levels** of nesting
  - the whole JSON within **192 KB**
- Default scale (when there is no building site): generous. A house is usually 6-12 blocks wide and deep and 5-10 blocks tall; a tower or large hall can be bigger. Add enough detail (windows, doors, beams, steps, chimneys, trim) that it does not look empty.
- Human scale: door about 2 blocks tall and 1 wide, window about 1 block, one floor about 3 blocks high, railing about 1 block, step about 0.25-0.5 block.
- Bridges and decks: animals can walk on low flat parts whose top is at most **40 units (2.5 blocks)** above y = 0. Keep a bridge's walking floor that low (a gentle arch is fine), add railings, and rest both ends on land.

## 4. Materials and colors (decided by the group name)

Name every group `<material>_<rrggbb>` or `<material>_<rrggbb>_<anything>`, e.g. `wood_8a5a3c_door`, `stone_6f7780_base`. `<rrggbb>` is any color as 6 lowercase hex digits. A group without a material name inherits its parent's material and color.

| material | use for | default color |
|---|---|---|
| `wood` | walls, posts, doors, planks, logs | `a07a4e` |
| `fiber` | thatch, straw, ivy, hedges, flowers, cloth | `c9a85a` |
| `stone` | foundations, stone walls, slate roofs, paving | `9298a0` |
| `mineral` | glass, iron, plaster, shells, metal | `f6f2ea` |
| `soil` | brick, clay tiles, terracotta, earth | `a85a44` |

- Choose the material the part is actually made of; the color can be anything.
- **Windows**: add `_glass` to the name (e.g. `mineral_bfd8e0_glass`). Glass windows glow at night, so use them for real windows (and lantern glass), not for walls.
- One group = one material + one color. Put every cube of that color in it (all window frames in one `trim` group, all glass in one `glass` group).
- Color tips: pick 3-5 main colors. Make trim and posts clearly darker (or lighter) than the wall they sit on, the roof a strong color that differs from the walls, and stone parts grey-brown. Small accents (flowers, a door knob, a sign) can be bright.

## 5. Fitting a building site

When the request includes a "Building site" section:

- Keep **everything** (roofs and overhangs included) inside the given x and z ranges.
- Keep the top at or below the given height.
- The top-down map has one character per block. The first row is the **front edge (lowest z)**, X grows left to right.
  - `#`: the building may stand on the ground here
  - `.`: no ground contact (parts here must be at least 1 block up: overhangs, roofs, decks, bridges)
  - `~`: water, no ground contact (span over it)
- Every cube with its bottom at y = 0 must lie over `#` cells only. Convert map cells to units before placing: column `c` covers x from `x0 + 16c` to `x0 + 16(c+1)`, row `r` covers z from `z0 + 16r` to `z0 + 16(r+1)`.
- One footing: follow its shape with the walls and base. Several footings: build ONE connected structure (bridge, gate, arch, covered walkway) with supports on every footing and the parts between them raised.
- If the site says the ground will be leveled, build as if it were flat.

## 6. Plan before writing

Write a short plan (to yourself; it is not output) in blocks, then convert to units (×16):

1. Footprint: width (X) × depth (Z), and which side is longer.
2. Floors: number of storeys and each floor's y range.
3. Walls: material, which walls have the door and windows.
4. Roof: type, ridge direction (along the **longer** side), angle, overhang.
5. Details: door frame, window frames and shutters, beams, chimney, steps, porch, fence, signs, plants.
6. Material and color for each group.

Then build in this order: walls → frame and floors → roof and gables → doors and windows → details. Keep a list of the y levels you use (floor, wall top, ridge) and reuse those exact numbers.

## 7. How to build each part

### 7.1 The key technique: layers in front of a wall

Z-fighting (flickering) happens when two cubes have faces in the **same plane facing the same way** and overlapping. Avoid it by giving every layer on a wall its own depth. For a wall whose outer face is at `W` (moving outward = away from the building):

| layer | outer face at | how deep into the wall |
|---|---|---|
| wall | `W` | - |
| glass | `W + 0.8` | 0.2 |
| horizontal mullion | `W + 1` | 0 (back face on the wall) |
| door leaf | `W + 1` | 1 |
| shutters | `W + 1` | 0.5 |
| vertical mullion | `W + 1.2` | in front of the horizontal one |
| window jambs and head, door jambs | `W + 1.5` | 0.5 (door jambs 1) |
| sill, lintel, wall plate | `W + 2` / `W + 1.5` | 0.5 or more |
| corner posts | `W + 2` | 4 |
| flower box (front) | `W + 6` | 1 |

Rules of thumb:
- A part that touches another **edge to edge** (a glass pane between two jambs) is fine: the touching faces face opposite ways.
- When a part ends inside another part, **end it inside**, not on its face: a post that runs up to a beam stops 1 unit inside the beam; a mullion runs 1 unit into the sill and head; a wall starts 2 units inside the stone course below it.
- Two cubes that share a side (two beams meeting at a corner, two stacked layers) must differ by at least 0.5 units on every side where they could line up. Shift one of them by 0.5.
- Faces lying on the ground (y = 0, facing down) are never seen, so cubes standing on the ground may share y = 0.

### 7.2 Walls

- Use **one solid cube per wall block** (the inside of the building is never seen). A rectangular house body can be a single cube.
- L-shaped or larger plans: several solid cubes that overlap by at least the wall thickness. Their outer faces must not line up in the same plane where they overlap: shift one by 0.5 or make it clearly larger.
- A **stone sill course** (plinth) looks good: a stone cube 1 unit wider than the wall on each side and 0.5 block tall, with the wall starting 2 units inside it.
- Log walls: stack long thin cubes (5 × 5 cross-section), alternating the X-direction and Z-direction logs by half a log height so the corner ends cross. Put a solid core cube 1 unit inside the logs so there are no see-through gaps.
- Brick or stone walls: one solid cube, plus a few thin courses or corner stones 1 unit proud for texture.

### 7.3 Posts, beams and timber framing

- Corner posts: 6 × 6, sticking out 2 units past both wall faces, from y = 0 up to 1 unit below the wall top.
- Wall plate (beam along the top of a wall): 5-6 high, 3 deep, its outer face 1.5 units in front of the wall. The beams on the other two walls are 0.5 units shorter at each end and sit 0.5 units lower, so they never line up with the first pair.
- Half-timbering: a few vertical studs (3 wide) and a horizontal rail at mid height, 1 unit proud of the plaster.
- Floor bands between storeys: a beam 3-4 high at the floor level, 1 unit proud, all around.

### 7.4 Doors

- Door leaf: 16 wide, 32 tall (2 blocks), 2 deep: 1 unit into the wall and 1 out. Its bottom is the floor it opens onto.
- Frame: two jambs (2 wide, 2.5 deep, 2 taller than the door so they run into the lintel) and a lintel (3 high, 2 wider on each side than the jambs' outer edges, its front 0.5 further out than the jambs).
- Knob: a 2 × 2 × 1 cube on the door's face, on the side away from the hinge.
- If the floor is above y = 0, add steps in front: each 4 high and 4-6 deep, 8 units wider than the door.
- Double doors: two leaves with a 0.5 gap, or one wide leaf with a 1-unit vertical strip in front.

### 7.5 Windows

- Glass: about 16 × 14 (1 block), 1 unit thick, its face 0.8 in front of the wall. Name the group with `_glass`.
- Frame: sill below (2 high, 2.5 deep, 2 wider than the glass on each side), head above (2 high, 2 deep), two jambs (2 wide). Jambs sit on the sill and under the head.
- Cross mullion: a vertical bar that runs 1 unit into the sill and head, and a horizontal bar slightly behind it that runs 1 unit into the jambs.
- Shutters: 6 wide, as tall as the glass, beside the jambs, 1.5 deep.
- Flower box: a box under the sill (5 high, 1 unit into the wall), a leaf layer on top that starts inside the box top, and a few 3 × 2 × 2 flowers sitting on the leaves.
- Windows on side walls are the same, with X and Z swapped.
- Upper floors: line the windows up with the ones below.

### 7.6 Gable roof (the most common roof)

Choose: ridge along the **longer** side, angle `a` (30-45°), roof slab thickness `t` (3-4), overhang `o` (6-12 units). Let `D` be half the building depth across the ridge (from the ridge line to the wall face) and `Wtop` the top of the walls. Useful values: tan 30° = 0.577, tan 35° = 0.700, tan 40° = 0.839, tan 45° = 1; cos 30° = 0.866, cos 35° = 0.819, cos 40° = 0.766, cos 45° = 0.707.

1. **Ridge height** (the pivot): `R = Wtop + 1 + D × tan(a)`. Then the roof's underside passes 1 unit above the wall top at the wall face; the wall plate and the first gable step (step 5) fill that space.
2. **Slab length**: `L = (D + o) / cos(a)`, rounded up.
3. **Two slabs**, both lying flat **before rotation** with their bottom at y = R and their inner edge on the ridge line, both with `"pivot"` = a point on the ridge line at y = R.
   - Ridge along X (slopes face front and back): front slab `origin [x0, R, -L]`, `size [len, t, L]`, `"rotation": [a, 0, 0]`; back slab `origin [x0, R, 0]`, `size [len, t, L]`, `"rotation": [-a, 0, 0]`.
   - Ridge along Z (slopes face left and right): left slab `origin [-L, R, z0]`, `size [L, t, len]`, `"rotation": [0, 0, -a]`; right slab `origin [0, R, z0]`, `size [L, t, len]`, `"rotation": [0, 0, a]`.
   - `len` is the building length along the ridge plus 2 × the gable overhang (about 8).
   - With these signs the outer edges go DOWN. With the opposite signs the roof becomes a V: never do that. Check: the outer edge ends at about `R − L × sin(a)`, which must be lower than R.
4. **Ridge cap**: the two slabs leave a small V notch on top at the ridge. Cover it with a beam along the ridge: about 8 wide, 5 high, starting 1 unit above R, 2 units longer than the slabs at each end.
5. **Gable ends**: fill the triangle between the wall top and the roof with **stacked steps** that run the **whole length** of the attic (so no step edge leaves a see-through slit). Each step is `h` high with `h < t / cos(a)` (e.g. `h = 4` for `t = 4` at 45°). For a step starting at height `y`, its half-width across the ridge is `(R − y) / tan(a)`. Start at `Wtop`, stop when the half-width is under 4. The ends of the steps are flush with the gable walls below.
6. Optional: bargeboards (a thin dark board along each sloping edge of the gable, rotated with the same pivot and angle as the slab, 0.5 outside the slab end).

### 7.7 Other roofs

- **Hip / pyramid roof**: stack flat slabs that shrink by 4-6 units on every side per layer (each layer 3-4 high), starting with an overhang of 8 past the walls. Finish with a small cap. This stepped look suits the game and has no gaps.
- **Flat roof**: a slab 3-4 thick that overhangs 2 units, plus a parapet (4-8 high, 3 thick) around the edge, its outer face 0.5 inside the slab edge.
- **Shed (lean-to) roof**: one slab rotated around a pivot on its high edge; fill the triangular side walls with steps as in 7.6.
- **Thatch**: like a gable roof but thicker (t = 6-8), `fiber` material, rounded off by a second thinner slab layer on top that is 2 units shorter on every edge.
- **Asian / pagoda tiers**: several hip roofs stacked, each tier narrower, with a short wall (1-2 blocks) between tiers; curl the eaves by adding a slightly lifted thin slab along each eave.

### 7.8 Chimneys

- Start the chimney inside the attic or the wall (below the roof surface) and run it at least 1 block above where it leaves the roof. Put it near a ridge or a gable wall.
- Cap: a slab 2 units wider on every side, 4 high.
- It must not stand on the roof surface alone (no floating chimneys).

### 7.9 Floors, upper storeys and balconies

- Upper storey: start its wall exactly on the floor band; a jettied (overhanging) upper floor sticks out 4-8 units and has a beam or brackets under the overhang.
- Balcony: floor slab 2-3 thick, supported by brackets (small cubes rotated 45° around the wall-parallel axis) or posts down to the ground; railings 1 block high.
- Railings: top rail 2.8 high, bottom rail 1.7 high, balusters 2 × 2 every 6 units between them, the balusters starting and ending inside the rails.

### 7.10 Porches, steps and stairs

- Porch: floor slab 2-6 above the ground, posts at the corners (5-6 square) up to the porch roof or beam, a shallow roof (rotated slab, or a flat slab with a fascia).
- Steps: stacked cubes, each 3-4 high and 4-6 deep, each one starting inside the one below.
- Inner stairs are never seen; do not build them.

### 7.11 Towers and round shapes

- Square tower: a solid core, then corner stones or buttresses 1-2 units proud, a crenellated top (alternate blocks 4-6 wide on the parapet).
- Octagon or round: a square cube plus the same cube rotated 45° around Y (`"rotation": [0, 45, 0]` with the pivot at the center). Make one of them 0.5 shorter at the top and bottom so their top faces are not in the same plane.
- Conical roof: stacked shrinking octagons (as above), each layer 3-4 high.

### 7.12 Details that make it look alive

- Lanterns: a dark frame (top and bottom plates 5 × 1 × 5) around a small glowing `_glass` cube, hung from a bracket.
- Signs: a thin board (1 deep) on a bracket, 1 unit away from the wall.
- Plants: flower boxes, small bushes (`fiber`, 2-3 overlapping cubes of different sizes), a vine strip on a wall (1 unit proud).
- Fences: posts 3 × 3 every 16-24 units, two rails starting inside the posts.
- Barrels, crates, benches, firewood stacks beside the walls.
- Every detail must touch something that holds it.

## 8. Rules that must never be broken

- **No z-fighting.** Two cubes must never have overlapping faces in the same plane facing the same way. Use the layer depths in 7.1. Never two cubes with the same origin and size.
- **No zero thickness.** Every size component is at least 0.5 units. Walls, floors and roof slabs are at least 1 unit thick.
- **No mirroring.** +X is the viewer's right. Do not swap left and right, do not mirror the building.
- **Entrance on the front.** The main door is in the -Z wall, reaches down to the floor it opens onto, and is visible from outside.
- **Roof direction.** A gable roof's ridge runs along the longer side. The two slabs meet at the ridge, use the same angle, rotate around a pivot on the ridge line with the signs given in 7.6, and every slab's outer edge is lower than the ridge.
- **Roof covers everything.** The roof covers the whole top of the walls with an overhang on every side. The gable triangles are filled, and the ridge has a cap.
- **Nothing floats.** Every part rests on something below or is attached to something beside it.
- **No gaps.** Walls meet at the corners, the roof touches the wall tops, no unintended holes. Doors and windows are the only openings.
- **Nothing below ground.** No cube below y = 0.
- **Base only when it suits.** A wide foundation, platform or plinth is optional: use it for e.g. a shrine on a stone platform or a house on stilts by water. A low stone course under the walls (7.2) is fine for any house.
- **Rotation only where needed** (roofs, braces, octagons, decorations). Every rotated cube has a pivot; rotation is around that pivot, not the cube's corner.
- **Symmetry.** If the building should be symmetric, the left and right halves match exactly.

## 9. Final checklist

Go through these one by one and fix anything that fails before output:

1. No coplanar overlapping faces facing the same way (check every part attached to a wall, and every pair of beams that meet).
2. Left/right not swapped; entrance on the -Z side.
3. Ridge along the longer side; both slopes meet; every roof slab's outer edge is lower than the ridge; ridge cap present; gable ends filled.
4. Nothing floats; nothing below y = 0.
5. No gaps between walls, corners and roof.
6. Every size component ≥ 0.5 units; walls/floors/roofs ≥ 1 unit.
7. Within limits (size incl. rotation, cubes, groups, nesting, file size).
8. If there is a building site: inside the x/z ranges, under the height, ground-touching cubes only over `#`.
9. Every intersection between parts is intended.

## 10. Output

- Output **only the JSON**, in a single code block.
- No abbreviations, no `...`, no comments, no explanation before or after.

## 11. Example: half-timbered cottage (8 × 6 blocks, 76 cubes)

How it is made (all numbers in units):
- Body: plaster `mineral` cube x -64..64, z -48..48, y 6..48, standing 2 units inside a stone sill course (y 0..8, 1 unit wider on every side).
- Frame: corner posts 6 × 6 from y 0 to 47 (1 below the wall top), front/back wall plates y 44..50 with faces 1.5 in front of the wall, side plates 0.5 shorter and 0.5 lower so nothing lines up.
- Roof: ridge along X (the longer side), 45°, R = 48 + 1 + 48 × tan 45° = 97. Slabs 80 long, 4 thick, pivot [0, 97, 0], front `[45, 0, 0]`, back `[-45, 0, 0]`: the eaves end at y ≈ 40 and z ≈ ±57. Ridge cap 8 × 5 at y 98.
- Gable fill: 12 steps, 4 high, from y 48; half-width = 97 − y; each runs the full length x -64..64.
- Chimney: starts inside the gable steps at y 58 on the right-back, rises above the ridge, with a cap.
- Front: door 16 × 32 at floor level y 8 with jambs, lintel, knob and a stone step; two windows with frames, a cross mullion, shutters and flower boxes. One window at the back and one on each side wall.

```json
{
  "format_version": "1.12.0",
  "minecraft:geometry": [{
    "description": { "identifier": "geometry.timber_cottage" },
    "bones": [
      { "name": "stone_8a8580_sill", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-65, 0, -49], "size": [130, 8, 98] }
      ] },
      { "name": "mineral_eee4cf_plaster", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-64, 6, -48], "size": [128, 42, 96] }
      ] },
      { "name": "mineral_eee4cf_gable", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-64, 48, -49], "size": [128, 4, 98] },
        { "origin": [-64, 52, -45], "size": [128, 4, 90] },
        { "origin": [-64, 56, -41], "size": [128, 4, 82] },
        { "origin": [-64, 60, -37], "size": [128, 4, 74] },
        { "origin": [-64, 64, -33], "size": [128, 4, 66] },
        { "origin": [-64, 68, -29], "size": [128, 4, 58] },
        { "origin": [-64, 72, -25], "size": [128, 4, 50] },
        { "origin": [-64, 76, -21], "size": [128, 4, 42] },
        { "origin": [-64, 80, -17], "size": [128, 4, 34] },
        { "origin": [-64, 84, -13], "size": [128, 4, 26] },
        { "origin": [-64, 88, -9], "size": [128, 4, 18] },
        { "origin": [-64, 92, -5], "size": [128, 4, 10] }
      ] },
      { "name": "wood_5b3b24_frame", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-66, 0, -50], "size": [6, 47, 6] },
        { "origin": [60, 0, -50], "size": [6, 47, 6] },
        { "origin": [-66, 0, 44], "size": [6, 47, 6] },
        { "origin": [60, 0, 44], "size": [6, 47, 6] },
        { "origin": [-65.5, 44, -49.5], "size": [131, 6, 3] },
        { "origin": [-65.5, 44, 46.5], "size": [131, 6, 3] },
        { "origin": [-65, 44.5, -48.5], "size": [3, 5, 97] },
        { "origin": [62, 44.5, -48.5], "size": [3, 5, 97] }
      ] },
      { "name": "soil_b5523b_roof", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-72, 97, -80], "size": [144, 4, 80], "pivot": [0, 97, 0], "rotation": [45, 0, 0] },
        { "origin": [-72, 97, 0], "size": [144, 4, 80], "pivot": [0, 97, 0], "rotation": [-45, 0, 0] }
      ] },
      { "name": "wood_4a2e18_ridge", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-74, 98, -4], "size": [148, 5, 8] }
      ] },
      { "name": "stone_7d7872_chimney", "pivot": [0, 0, 0], "cubes": [
        { "origin": [36, 58, 16], "size": [12, 54, 12] },
        { "origin": [34, 112, 14], "size": [16, 4, 16] }
      ] },
      { "name": "wood_6b4226_door", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-8, 8, -49], "size": [16, 32, 2] }
      ] },
      { "name": "mineral_c9a227_knob", "pivot": [0, 0, 0], "cubes": [
        { "origin": [4, 22, -50], "size": [2, 2, 1] }
      ] },
      { "name": "stone_9a958c_step", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-12, 0, -55], "size": [24, 4, 6.5] }
      ] },
      { "name": "wood_4a2e18_trim", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-10, 8, -49.5], "size": [2, 34, 2.5] },
        { "origin": [8, 8, -49.5], "size": [2, 34, 2.5] },
        { "origin": [-11, 40, -50], "size": [22, 3, 2.5] },
        { "origin": [-50, 18, -50], "size": [20, 2, 2.5] },
        { "origin": [-50, 34, -49.5], "size": [20, 2, 2] },
        { "origin": [-50, 20, -49.5], "size": [2, 14, 2] },
        { "origin": [-32, 20, -49.5], "size": [2, 14, 2] },
        { "origin": [-41, 19, -49.2], "size": [2, 16, 1] },
        { "origin": [-49, 26, -49], "size": [18, 2, 1] },
        { "origin": [30, 18, -50], "size": [20, 2, 2.5] },
        { "origin": [30, 34, -49.5], "size": [20, 2, 2] },
        { "origin": [30, 20, -49.5], "size": [2, 14, 2] },
        { "origin": [48, 20, -49.5], "size": [2, 14, 2] },
        { "origin": [39, 19, -49.2], "size": [2, 16, 1] },
        { "origin": [31, 26, -49], "size": [18, 2, 1] },
        { "origin": [-10, 18, 47.5], "size": [20, 2, 2.5] },
        { "origin": [-10, 34, 47.5], "size": [20, 2, 2] },
        { "origin": [-10, 20, 47.5], "size": [2, 14, 2] },
        { "origin": [8, 20, 47.5], "size": [2, 14, 2] },
        { "origin": [-66, 18, -10], "size": [2.5, 2, 20] },
        { "origin": [-65.5, 34, -10], "size": [2, 2, 20] },
        { "origin": [-65.5, 20, -10], "size": [2, 14, 2] },
        { "origin": [-65.5, 20, 8], "size": [2, 14, 2] },
        { "origin": [63.5, 18, -10], "size": [2.5, 2, 20] },
        { "origin": [63.5, 34, -10], "size": [2, 2, 20] },
        { "origin": [63.5, 20, -10], "size": [2, 14, 2] },
        { "origin": [63.5, 20, 8], "size": [2, 14, 2] }
      ] },
      { "name": "mineral_bfd8e0_glass", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-48, 20, -48.8], "size": [16, 14, 1] },
        { "origin": [32, 20, -48.8], "size": [16, 14, 1] },
        { "origin": [-8, 20, 47.8], "size": [16, 14, 1] },
        { "origin": [-64.8, 20, -8], "size": [1, 14, 16] },
        { "origin": [63.8, 20, -8], "size": [1, 14, 16] }
      ] },
      { "name": "wood_5f7f4a_shutters", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-56, 20, -49], "size": [6, 14, 1.5] },
        { "origin": [-30, 20, -49], "size": [6, 14, 1.5] },
        { "origin": [24, 20, -49], "size": [6, 14, 1.5] },
        { "origin": [50, 20, -49], "size": [6, 14, 1.5] }
      ] },
      { "name": "wood_7a5230_flower_box", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-50, 12, -54], "size": [20, 5, 7] },
        { "origin": [30, 12, -54], "size": [20, 5, 7] }
      ] },
      { "name": "fiber_5a8a3c_leaves", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-49, 17, -53], "size": [18, 2, 4] },
        { "origin": [31, 17, -53], "size": [18, 2, 4] }
      ] },
      { "name": "fiber_e0607a_flowers", "pivot": [0, 0, 0], "cubes": [
        { "origin": [-47, 19, -52], "size": [3, 2, 2] },
        { "origin": [-41, 19, -52.5], "size": [3, 2, 2] },
        { "origin": [-36, 19, -52], "size": [3, 2, 2] },
        { "origin": [33, 19, -52], "size": [3, 2, 2] },
        { "origin": [39, 19, -52.5], "size": [3, 2, 2] },
        { "origin": [44, 19, -52], "size": [3, 2, 2] }
      ] }
    ]
  }]
}
```

This example is a starting point, not a template to copy: change the size, plan, roof and details to match what the player asked for.
