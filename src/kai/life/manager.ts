/**
 * 生き物の管理役（設計書 5.6）：住人は家ができると引っ越してきて、訪問者は土地しだいで来て去る。
 * 判断は weights.ts・residents.ts の純粋な関数。ここは置く・消す・時刻の管理だけ
 */
import * as THREE from 'three/webgpu';
import { countEnvironment, emptyEnv, habitatCols, houseSite, houseWallSpots, lightReach, type EnvCounts, type EnvInput, type Light } from '../../eco/environment';
import { VISITOR, VISITORS, type Moment, type VisitorDef } from '../../eco/species';
import { ACTIVITY_NAMES, NAMES, SPECIES, makeResident, type Animal } from '../../creatures/animals';
import { Visitor, type TreeShape, type VisitorPlace } from '../../creatures/visitors';
import { pickName, placeResident, restorePlace } from '../../creatures/place';
import type { Fireflies } from '../../creatures/fireflies';
import type { BuildingCharacter } from '../../build/character';
import type { BuildingDesign } from '../../build/geoParse';
import { FRAME } from '../../world/plots';
import type { Placement, World, WorldData } from '../../world/terrain';
import type { GardenState, History, ResidentState } from '../state';
import { buildingBase, characterOf, footprintOf } from '../buildings';
import { overlayBuildings } from '../solid';
import { solidCached } from '../placeBuildings';
import { visitorWeight } from './weights';
import { flightClear, pathClear } from './flight';
import { housesToMoveInto, onHouseRemoved, pickMoveIn } from './residents';

/** 同時にいる訪問者の上限 */
export const MAX_VISITORS = 6;
/** 訪問者が来るかを決める間（秒） */
const VISIT_CHECK_S = 20;

export interface LifeDeps {
  group: THREE.Group;
  history: History;
  design: (id: string) => BuildingDesign | undefined;
  treeShape: (p: Placement) => TreeShape | null;
  fireflies: Fireflies;
}

interface House { id: string; cols: number[]; character: BuildingCharacter; x: number; z: number }

const colOf = (x: number, z: number) => Math.floor(x) + Math.floor(z) * FRAME;

export class LifeManager {
  private world: World | null = null;
  private input: EnvInput | null = null;
  private envCache: EnvCounts = emptyEnv();
  private houses: House[] = [];
  private knownHouses: Set<string> | null = null;
  /** 引っ越しを起こし終えた家 */
  private movedInto = new Set<string>();
  private pending: { houseId: string; at: number }[] = [];
  private animals = new Map<number, Animal>();
  private visitors: Visitor[] = [];
  /** 建物の高さを入れない地面（土地の数え・すみか探し）。飛ぶ生き物の軌道が同じ高さかを比べるのに使う */
  private groundH: Int16Array | null = null;
  private trees = new Map<number, Placement>();
  private visitT = VISIT_CHECK_S - 3;
  /** 持ち上げている住人（その間は歩かせない） */
  private held: number | null = null;
  private saveT = 0;

  constructor(private d: LifeDeps) {}

  get env() { return this.envCache; }

  /** 地形・置いた物が変わった時に、生き物の世界を合わせる */
  sync(g: GardenState, w: WorldData, gen: { trees: Placement[]; flowers: Placement[] }) {
    // 生き物が歩く世界：建物の足元と、植えた木の列は歩けない（地形のワーカーは知らないので、ここで消す）。
    // 橋や縁台の低い床は、床の高さで歩ける（地形の配列は描画と共有なので写しを書き換える）
    // 生き物が見る高さ（fly）には建物の壁・柱の高さも入れる（飛ぶ生き物が壁を突き抜けない）。土地の数えは heights で
    const walkable = w.walkable.slice(), heights = w.heights.slice(), fly = w.heights.slice();
    if (!this.world) this.world = { ...w, walkable, heights: fly, trees: [], flowers: [] };
    else Object.assign(this.world, { ...w, walkable, heights: fly });
    const lw = this.world;
    this.groundH = heights;
    this.houses = g.buildings.flatMap((b) => {
      const d = this.d.design(b.designId);
      return d ? [{ id: b.id, cols: footprintOf(d, b.x, b.z, b.rot), character: characterOf(d), x: b.x, z: b.z }] : [];
    });
    const buildingCols = overlayBuildings(heights, walkable, g.buildings.flatMap((b) => {
      const d = this.d.design(b.designId);
      return d ? [{ solid: solidCached(d, b.x, b.z, b.rot), base: buildingBase(b, d, w.heights), ground: footprintOf(d, b.x, b.z, b.rot) }] : [];
    }), fly);
    const userTrees: Placement[] = [], userFlowers: number[] = [];
    for (const p of g.plants) {
      if (p.kind === 'flower') userFlowers.push(colOf(p.x, p.z));
      else userTrees.push({ variant: p.kind === 'conifer' ? 4 : 0, x: p.x, y: lw.heights[colOf(p.x, p.z)], z: p.z, rot: p.rot, scale: p.scale });
    }
    this.trees = new Map([...gen.trees, ...userTrees].map((t) => [colOf(t.x, t.z), t]));
    for (const c of this.trees.keys()) walkable[c] = 0;
    const lights: Light[] = this.houses.filter((h) => h.character.light > 0).map((h) => ({ x: h.x, z: h.z, r: lightReach(h.character.light) }));
    this.input = {
      world: { ...lw, heights }, // 土地の数え・すみか探しは、建物の高さを入れない地面で
      flowerCols: [...gen.flowers.map((f) => colOf(f.x, f.z)), ...userFlowers],
      treeCols: new Set(this.trees.keys()),
      farmland: new Set(), crops: 0,
      buildingCols, lights,
      houses: this.houses.length, litHouses: lights.length,
      homeCols: buildingCols,
    };
    this.envCache = countEnvironment(this.input);
    this.d.fireflies.setWorld(lw);

    // 家の出入り：初めての sync で見えている家は前からある家（引っ越しは起きない）
    const ids = new Set(this.houses.map((h) => h.id));
    if (!this.knownHouses) { this.knownHouses = ids; for (const id of ids) this.movedInto.add(id); }
    else {
      const now = Date.now();
      const fresh = g.buildings.filter((h) => !this.knownHouses!.has(h.id) && now - h.placedAt < 60_000).map((h) => h.id);
      for (const id of housesToMoveInto(fresh, g.residents, this.movedInto)) this.pending.push({ houseId: id, at: performance.now() + 2000 + Math.random() * 3000 });
      let residents = g.residents;
      for (const id of this.knownHouses) if (!ids.has(id)) residents = onHouseRemoved(id, residents, [...ids]);
      if (residents !== g.residents) this.d.history.replace({ ...this.d.history.current, residents });
      this.knownHouses = ids;
    }
    this.syncAnimals();
    // 居場所が合わなくなった訪問者は帰す
    // 後から建物を置いて軌道がふさがった飛ぶ生き物も帰す（屋根の高さへ跳ねる瞬間移動にしない）
    for (const v of [...this.visitors]) if ((v.def.motion !== 'glow' && !habitatCols(this.input, v.def.habitat).includes(v.home)) || !this.flightOk(v.def.id, v.home)) this.removeVisitor(v);
  }

  /** 住人の一覧に合わせて、動物を置く・消す */
  private syncAnimals() {
    const w = this.world, input = this.input;
    if (!w || !input) return;
    const g = this.d.history.current;
    let changed = false;
    const residents = g.residents.map((r) => {
      let a = this.animals.get(r.id);
      if (a) {
        // 足元が歩けなくなった（建物・木が来た）ら近くへ移す
        const [x, z] = a.colXZ;
        if (w.walkable[x + z * FRAME]) return r;
        a.object.removeFromParent();
        this.animals.delete(r.id);
        a = undefined;
      }
      const at = (r.x >= 0 ? restorePlace(w, r.x, r.z) : null) ?? placeResident(w, r.species, Math.random, input.treeCols, { buildingCols: input.buildingCols });
      if (!at) return r; // 歩ける列が無い：置かずに待つ
      this.addAnimal({ ...r, x: at[0], z: at[1] });
      if (at[0] !== r.x || at[1] !== r.z) { changed = true; return { ...r, x: at[0], z: at[1] }; }
      return r;
    });
    const ids = new Set(g.residents.map((r) => r.id));
    for (const [id, a] of this.animals) if (!ids.has(id)) { a.object.removeFromParent(); this.animals.delete(id); }
    if (changed) this.d.history.replace({ ...g, residents });
  }

  private addAnimal(r: ResidentState) {
    const a = makeResident(this.world!, r.species, r.x, r.z, r.id, r.name);
    a.object.userData.kaiResident = r.id;
    a.object.userData.kaiLabel = () => `${SPECIES[r.species].name}の${r.name}（${ACTIVITY_NAMES[a.activity]}）`;
    this.animals.set(r.id, a);
    this.d.group.add(a.object);
  }

  /** 家のまわり 2〜5 列の、歩ける列 */
  private nearHouse(h: House): [number, number] | null {
    const w = this.world!;
    const near: number[] = [];
    const set = new Set(h.cols);
    for (const c of h.cols) for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) {
      const n = c + dx + dz * FRAME;
      const d = Math.max(Math.abs(dx), Math.abs(dz));
      if (d >= 2 && !set.has(n) && w.walkable[n]) near.push(n);
    }
    if (!near.length) return null;
    const n = near[Math.floor(Math.random() * near.length)];
    return [n % FRAME, Math.floor(n / FRAME)];
  }

  private moveIn(houseId: string) {
    const h = this.houses.find((x) => x.id === houseId), w = this.world, input = this.input;
    if (!h || !w || !input) return;
    const g = this.d.history.current;
    if (g.residents.some((r) => r.homeId === houseId)) return;
    const site = houseSite(input, h.cols);
    const sp = pickMoveIn({ character: h.character, site }, g.residents, this.envCache, Math.random);
    const at = this.nearHouse(h);
    if (!sp || !at) return;
    const id = Math.max(0, ...g.residents.map((r) => r.id)) + 1;
    const name = pickName(NAMES, new Set(g.residents.map((r) => r.name)));
    const r: ResidentState = { id, species: sp, name, x: at[0], z: at[1], homeId: houseId };
    this.d.history.replace({ ...g, residents: [...g.residents, r] });
    this.addAnimal(r);
  }

  private addVisitor(def: VisitorDef): boolean {
    const input = this.input, w = this.world;
    if (!input || !w || this.visitors.some((v) => v.def.id === def.id)) return false;
    const onTree = def.motion === 'perch' || def.motion === 'glide';
    const shape = (c: number) => { const t = this.trees.get(c); return t ? this.d.treeShape(t) : null; };
    // 飛ぶ生き物は、軌道が建物にかからない（同じくらいの高さで飛べる）所だけをすみかにする
    const clear = (c: number) => this.flightOk(def.id, c);
    const cols = (def.motion === 'glow' ? [0] : onTree ? habitatCols(input, def.habitat).filter((c) => shape(c)) : habitatCols(input, def.habitat)).filter(clear);
    if (!cols.length) return false;
    const pick = (a: number[]) => a[Math.floor(Math.random() * a.length)];
    const home = pick(cols);
    const place: VisitorPlace = {};
    if (onTree) place.tree = shape(home);
    if (def.motion === 'glide') {
      // 滑空する先の木は、まっすぐ飛ぶ道筋に建物が無いもの。無ければ、近くへ滑空して戻る（その道筋も建物が無いこと）
      const far = cols.filter((c) => { const dd = Math.hypot((c % FRAME) - (home % FRAME), Math.floor(c / FRAME) - Math.floor(home / FRAME)); return dd >= 4 && dd <= 14 && this.pathOk(home, c); });
      if (far.length) { place.second = pick(far); place.tree2 = shape(place.second); }
      else if (!this.pathOk(home, home + 5 + 2 * FRAME)) return false;
    }
    if (def.motion === 'wall') {
      const spot = houseWallSpots(input).find((s) => s.col === home);
      if (spot) place.wall = { dx: spot.dx, dz: spot.dz };
    }
    const stay = (2 + Math.random() * 4) * 60_000;
    const v = new Visitor(def, w, home, performance.now() + stay, place);
    // 訪問者にも名前を付ける（住人・ほかの訪問者と重ならない名前から）
    const used = new Set([...this.d.history.current.residents.map((r) => r.name), ...this.visitors.map((x) => x.object.userData.kaiName as string)]);
    const name = pickName(NAMES, used);
    v.object.userData.kaiName = name;
    v.object.userData.kaiLabel = () => `${def.name}の${name}（訪れている）`;
    this.visitors.push(v);
    this.d.group.add(v.object);
    if (def.id === 'firefly') this.d.fireflies.setPresent(true);
    return true;
  }

  /** 飛ぶ生き物が home をすみかにして、建物にかからずに飛べるか */
  private flightOk(id: string, home: number) {
    return !this.world || !this.groundH || flightClear(id, home, this.world.heights, this.groundH);
  }

  private pathOk(a: number, b: number) {
    return !this.world || !this.groundH || pathClear(a, b, this.world.heights, this.groundH);
  }

  private removeVisitor(v: Visitor) {
    v.dispose();
    this.visitors = this.visitors.filter((x) => x !== v);
    if (v.def.id === 'firefly') this.d.fireflies.setPresent(false);
  }

  /** 訪問者が来る・帰るを決める */
  private checkVisitors(m: Moment) {
    const now = performance.now();
    for (const v of [...this.visitors]) if (now > v.leavesAt || !v.def.when(m)) this.removeVisitor(v);
    // 夜、灯りのある家があれば、ヤモリを窓へ先に呼ぶ
    if (this.envCache.litHouses > 0 && VISITOR.gecko.when(m)) this.addVisitor(VISITOR.gecko);
    if (this.visitors.length >= MAX_VISITORS) return;
    const here = new Set(this.visitors.map((v) => v.def.id));
    const cands = VISITORS.filter((v) => !here.has(v.id)).map((v) => ({ v, w: visitorWeight(v, this.envCache, m) })).filter((c) => c.w > 0);
    // 重みに応じて 1 種類選ぶ。居場所が無ければ次に重いものへ
    while (cands.length) {
      const total = cands.reduce((a, c) => a + c.w, 0);
      let t = Math.random() * total, i = 0;
      for (; i < cands.length - 1; i++) { t -= cands[i].w; if (t <= 0) break; }
      if (this.addVisitor(cands[i].v)) return;
      cands.splice(i, 1);
    }
  }

  update(dt: number, hour: number, season: number) {
    const m: Moment = { season, seasonProgress: 0.3, hour, raining: false };
    for (const [id, a] of this.animals) if (id !== this.held) a.update(dt, hour);
    for (const v of this.visitors) v.update(dt);
    const now = performance.now();
    const due = this.pending.filter((p) => p.at <= now);
    if (due.length) { this.pending = this.pending.filter((p) => p.at > now); for (const p of due) this.moveIn(p.houseId); }
    this.visitT += dt;
    if (this.visitT >= VISIT_CHECK_S && this.input) { this.visitT = 0; this.checkVisitors(m); }
    // 住人の居場所を、ときどき状態へ書き戻す（保存のため。取り消しには積まない）
    this.saveT += dt;
    if (this.saveT > 10) {
      this.saveT = 0;
      const g = this.d.history.current;
      const residents = g.residents.map((r) => { const a = this.animals.get(r.id); if (!a) return r; const [x, z] = a.colXZ; return x === r.x && z === r.z ? r : { ...r, x, z }; });
      if (residents.some((r, i) => r !== g.residents[i])) this.d.history.replace({ ...g, residents });
    }
  }

  /** 生き物にカーソルを合わせた時の一言（その物でなければ null） */
  hoverText(obj: THREE.Object3D | null): string | null {
    for (let o = obj; o; o = o.parent) { const f = o.userData.kaiLabel; if (typeof f === 'function') return f(); }
    return null;
  }

  /** その物が住人なら、住人の id（違えば null） */
  residentOf(obj: THREE.Object3D | null): number | null {
    for (let o = obj; o; o = o.parent) { const id = o.userData.kaiResident; if (typeof id === 'number') return this.animals.has(id) ? id : null; }
    return null;
  }

  /** 住人を持ち上げる（置くか戻すまで歩かない） */
  pickUp(id: number) { if (this.animals.has(id)) this.held = id; }

  /** 持ち上げた住人を (x, y, z)（場面の座標）に浮かせる。t：持ってからの秒数（少し揺らす） */
  hold(id: number, x: number, y: number, z: number, t: number) {
    const a = this.animals.get(id);
    if (!a || id !== this.held) return;
    a.object.position.set(x, y, z);
    a.object.rotation.set(Math.sin(t * 5) * 0.12, a.object.rotation.y, Math.cos(t * 4) * 0.1);
  }

  /** 持ち上げた住人を (x, z) の列に置く（そこから暮らしを続ける。居場所は保存する） */
  putDown(id: number, x: number, z: number) {
    const a = this.animals.get(id);
    this.held = null;
    if (!a) return;
    a.object.removeFromParent();
    this.animals.delete(id);
    const g = this.d.history.current;
    this.d.history.replace({ ...g, residents: g.residents.map((r) => (r.id === id ? { ...r, x, z } : r)) });
    this.syncAnimals();
  }

  /** 持ち上げた住人を、元の所に戻す */
  putBack(id: number) {
    const a = this.animals.get(id);
    this.held = null;
    a?.object.rotation.set(0, a.object.rotation.y, 0);
  }

  /** 開発用：次のフレームで、訪問者が来るかを決める */
  debugCall() { this.visitT = VISIT_CHECK_S; }
  /** 開発用：訪問者を条件を見ずに全種類出す（居場所が無い種類は出ない） */
  debugAll() { for (const v of VISITORS) this.addVisitor(v); }
  /** 開発用：訪問者をみんな帰す */
  debugClear() { for (const v of [...this.visitors]) this.removeVisitor(v); }

  /** 開発用：いる生き物 */
  get debug() { return { residents: [...this.animals.values()].map((a) => a.name), visitors: this.visitors.map((v) => v.def.id), env: this.envCache }; }
}
