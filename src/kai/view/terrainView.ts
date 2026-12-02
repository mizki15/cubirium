/**
 * 地形（チャンク）と木・花を描く。作り直すたびに丸ごと入れ替える（箱庭は 1 区画なので軽い）。
 * 描き方は今の版の game/controller.ts の setChunk・buildDecor と同じ
 */
import { useSlopeShadowOffset } from './shadowBias';
import { addSurfaceBump } from './surfaceBump';
import * as THREE from 'three/webgpu';
import type { MeshData } from '../../world/mesher';
import type { ChunkMesh, DetailModel } from '../../world/plotBuild';
import type { Placement, WorldData } from '../../world/terrain';
import { U, createDetailMaterial, createTerrainMaterial, createToonWaterMaterial, createWaterMaterial, type SurfaceMaterial } from '../../render/materials';
import type { GraphicsSpec } from '../graphics';

interface Style { toon: boolean; toonLite: boolean; lite: boolean }
/** 描き方ごとの材質（今の版の src/main.ts の makeMats と同じ） */
function makeMats(st: Style) {
  const c = st.toonLite ? 1 : 3;
  const mats = {
    waterMat: (st.toon ? createToonWaterMaterial() : createWaterMaterial()) as THREE.Material,
    detailMat: createDetailMaterial(0, { toon: st.toon, cloudOctaves: c }) as THREE.Material,
    flowerMat: createDetailMaterial(0.12, { toon: st.toon, far: st.toonLite ? 90 : 0, cloudOctaves: c }) as THREE.Material,
    buildingMat: createDetailMaterial(0, { sway: false, windows: true, toon: st.toon, cloudOctaves: c }) as THREE.Material,
  };
  // 日差しをかすめる面に影の縞が出ないよう、影を受ける位置の浮かせ方を差し替える（水は影を受ける面が平らなのでそのまま）
  for (const m of [mats.detailMat, mats.flowerMat, mats.buildingMat]) useSlopeShadowOffset(m);
  // うっすらランダムな凹凸（木のボクセルと建物。花はローポリなので足さない）
  addSurfaceBump(mats.detailMat, 'detail', st.toon);
  addSurfaceBump(mats.buildingMat, 'building', st.toon);
  return mats;
}

/** 地形の材質（影を受ける位置の浮かせ方を差し替えたもの） */
const terrainMaterial = (...a: Parameters<typeof createTerrainMaterial>) => {
  const m = createTerrainMaterial(...a);
  useSlopeShadowOffset(m);
  addSurfaceBump(m, 'terrain', a[4]);
  return m;
};
import { buildLowPolyFlower } from '../../creatures/flowers';
import { buildPathTile, type PathKind } from '../../game/paths';
import type { PlacedPlant } from '../state';

/** 植物の id から決まる数（種類の形を選ぶ） */
const idHash = (id: string) => { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };

export function toGeometry(m: MeshData) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(m.color, 3));
  g.setAttribute('ao', new THREE.BufferAttribute(m.ao, 1));
  g.setAttribute('veg', new THREE.BufferAttribute(m.veg, 1));
  g.setIndex(new THREE.BufferAttribute(m.index, 1));
  g.computeBoundingSphere();
  return g;
}

export class TerrainView {
  readonly group = new THREE.Group();
  private style: Style = { toon: false, toonLite: false, lite: false };
  private mats = makeMats(this.style);
  get waterMat() { return this.mats.waterMat; }
  get detailMat() { return this.mats.detailMat; }
  get flowerMat() { return this.mats.flowerMat; }
  get buildingMat() { return this.mats.buildingMat; }
  /** 材質が替わった時（建物の描画が受け取る） */
  onMaterials: () => void = () => {};
  private dims: { size: number; height: number } | null = null;
  private terrainMat: SurfaceMaterial | null = null;
  private typeTex: THREE.Data3DTexture | null = null;
  private treeGeos: THREE.BufferGeometry[] = [];
  private flowerGeos = [0, 1, 2].map((v) => buildLowPolyFlower(v));
  /** 区画（"cx,cz"）ごとの地面と水のメッシュ */
  private chunkMeshes = new Map<string, [THREE.Mesh, THREE.Mesh]>();
  private decor: THREE.InstancedMesh[] = [];
  private plantDecor: THREE.InstancedMesh[] = [];
  private pathGeos = new Map<PathKind, THREE.BufferGeometry>();
  private pathMeshes: THREE.InstancedMesh[] = [];

  /** 木の形（ワーカーが最初に 1 回だけ返す） */
  setModels(models: DetailModel[]) {
    for (const m of models) if (m.kind === 'tree') this.treeGeos[m.variant] = toGeometry(m.mesh);
  }

  /** 木の形（鳥がとまる高さ・広がり）。今の版の game/controller.ts の treeShape と同じ */
  treeShape(p: Placement) {
    const geo = this.treeGeos[p.variant];
    if (!geo) return null;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const b = geo.boundingBox!;
    return { ground: p.y, top: p.y + b.max.y * p.scale, radius: b.max.x * p.scale, trunk: 0.65 * p.scale };
  }

  /** 地形を入れ替える */
  /**
   * 地形を差し替える。chunks は変わった区画のメッシュだけ、all は今ある区画（無くなった区画のメッシュは消す）。
   * ブロックの種類の 3D テクスチャは、大きさが同じなら中身だけ入れ替える（材質を作り直すとシェーダーの作り直しで止まる）
   */
  setTerrain(w: WorldData, chunks: ChunkMesh[], all: readonly [number, number][] = chunks.map((c) => [c.cx, c.cz])) {
    if (this.typeTex && this.terrainMat && this.dims && this.dims.size === w.size && this.dims.height === w.height) {
      this.typeTex.image.data = w.voxels;
      this.typeTex.needsUpdate = true;
    } else {
      this.typeTex?.dispose();
      const tex = new THREE.Data3DTexture(w.voxels, w.size, w.size, w.height);
      tex.format = THREE.RedFormat;
      tex.type = THREE.UnsignedByteType;
      tex.minFilter = tex.magFilter = THREE.NearestFilter;
      tex.unpackAlignment = 1;
      tex.needsUpdate = true;
      this.typeTex = tex;
      const oldMat = this.terrainMat;
      this.dims = { size: w.size, height: w.height };
      this.terrainMat = terrainMaterial(tex, w.size, w.height, this.style.lite, this.style.toon, this.style.toonLite);
      for (const [t] of this.chunkMeshes.values()) t.material = this.terrainMat;
      oldMat?.dispose();
    }
    U.waterLevel.value = w.waterLevel;
    U.worldSize.value = w.size;
    U.detail.value = 4;

    const keep = new Set(all.map(([x, z]) => `${x},${z}`));
    const drop = (key: string) => {
      const ms = this.chunkMeshes.get(key);
      if (!ms) return;
      for (const m of ms) { this.group.remove(m); m.geometry.dispose(); }
      this.chunkMeshes.delete(key);
    };
    for (const key of [...this.chunkMeshes.keys()]) if (!keep.has(key)) drop(key);
    const half = w.size / 2;
    for (const c of chunks) {
      const key = `${c.cx},${c.cz}`;
      drop(key);
      const terrain = new THREE.Mesh(toGeometry(c.terrain), this.terrainMat!);
      terrain.castShadow = terrain.receiveShadow = true;
      terrain.position.set(-half, 0, -half);
      const water = new THREE.Mesh(toGeometry(c.water), this.waterMat);
      water.position.set(-half, 0, -half);
      water.renderOrder = 1;
      this.group.add(terrain, water);
      this.chunkMeshes.set(key, [terrain, water]);
    }
  }

  /** 生成した木と花を入れ替える（座標は枠のボクセル座標） */
  setDecor(size: number, trees: Placement[], flowers: Placement[]) {
    this.decor = this.replaceLayer(this.decor, size, trees, flowers);
  }

  /** プレイヤーが植えた木と花（高さは今の地面） */
  setPlants(size: number, heights: Int16Array, plants: readonly PlacedPlant[]) {
    const trees: Placement[] = [], flowers: Placement[] = [];
    for (const p of plants) {
      const y = heights[Math.floor(p.x) + Math.floor(p.z) * size];
      const r = idHash(p.id);
      const pl = { x: p.x, y, z: p.z, rot: p.rot, scale: p.scale };
      if (p.kind === 'flower') flowers.push({ variant: Math.floor(r * 3), ...pl });
      else trees.push({ variant: p.kind === 'conifer' ? 4 + Math.floor(r * 2) : Math.floor(r * 4), ...pl });
    }
    this.plantDecor = this.replaceLayer(this.plantDecor, size, trees, flowers);
  }

  /** 道のタイル */
  /** 道（種類ごとに今の版の道のタイルの形で並べる。種類の無い道は土の道） */
  setPaths(size: number, heights: Int16Array, paths: readonly { cols: readonly number[]; type?: PathKind }[]) {
    for (const m of this.pathMeshes) { this.group.remove(m); m.dispose(); }
    this.pathMeshes = [];
    const half = size / 2;
    const byType = new Map<PathKind, number[]>();
    for (const p of paths) { const k = p.type ?? 'dirt'; const a = byType.get(k) ?? []; a.push(...p.cols); byType.set(k, a); }
    const mtx = new THREE.Matrix4();
    for (const [k, cols] of byType) {
      if (!cols.length) continue;
      let geo = this.pathGeos.get(k);
      if (!geo) { geo = buildPathTile(k); this.pathGeos.set(k, geo); }
      const im = new THREE.InstancedMesh(geo, this.flowerMat, cols.length);
      cols.forEach((c, i) => {
        const rot = Math.floor((((c * 2654435761) >>> 0) / 4294967296) * 4) * (Math.PI / 2);
        im.setMatrixAt(i, mtx.makeRotationY(rot).setPosition((c % size) + 0.5 - half, heights[c], Math.floor(c / size) + 0.5 - half));
      });
      im.receiveShadow = true;
      im.computeBoundingSphere();
      this.group.add(im);
      this.pathMeshes.push(im);
    }
  }

  private replaceLayer(old: THREE.InstancedMesh[], size: number, trees: Placement[], flowers: Placement[]) {
    for (const m of old) { this.group.remove(m); m.dispose(); }
    const out: THREE.InstancedMesh[] = [];
    const half = size / 2;
    const add = (kind: 'tree' | 'flower', list: Placement[], geos: THREE.BufferGeometry[], mat: THREE.Material) => {
      const byVariant = new Map<number, Placement[]>();
      for (const p of list) { const a = byVariant.get(p.variant) ?? []; a.push(p); byVariant.set(p.variant, a); }
      for (const [v, ps] of byVariant) {
        const geo = geos[v];
        if (!geo) continue;
        const im = new THREE.InstancedMesh(geo, mat, ps.length);
        const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
        ps.forEach((p, i) => im.setMatrixAt(i, mtx.compose(pos.set(p.x - half, p.y, p.z - half), q.setFromAxisAngle(up, p.rot), sc.setScalar(p.scale))));
        im.castShadow = kind === 'tree';
        im.receiveShadow = true;
        im.userData.kind = kind;
        im.visible = kind !== 'flower' || this.flowersOn;
        im.computeBoundingSphere();
        this.group.add(im);
        out.push(im);
      }
    };
    add('tree', trees, this.treeGeos, this.detailMat);
    add('flower', flowers, this.flowerGeos, this.flowerMat);
    return out;
  }

  private flowersOn = true;
  /** グラフィックの設定に合わせて、材質を作り直して差し替える（地形は作り直さない） */
  setGraphics(g: GraphicsSpec) {
    const st = { toon: g.toon, toonLite: g.toonLite, lite: g.lite };
    if (st.toon === this.style.toon && st.toonLite === this.style.toonLite && st.lite === this.style.lite) return;
    this.style = st;
    const old = this.mats, next = makeMats(st);
    this.mats = next;
    const oldTerrain = this.terrainMat;
    if (this.typeTex && this.dims) this.terrainMat = terrainMaterial(this.typeTex, this.dims.size, this.dims.height, st.lite, st.toon, st.toonLite);
    const swap = new Map<THREE.Material, THREE.Material>([[old.waterMat, next.waterMat], [old.detailMat, next.detailMat], [old.flowerMat, next.flowerMat], [old.buildingMat, next.buildingMat]]);
    if (oldTerrain && this.terrainMat && oldTerrain !== this.terrainMat) swap.set(oldTerrain, this.terrainMat);
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && swap.has(m.material as THREE.Material)) m.material = swap.get(m.material as THREE.Material)!; });
    this.onMaterials();
    for (const m of swap.keys()) m.dispose();
  }

  /** 冬は花を隠す */
  showFlowers(on: boolean) {
    if (on === this.flowersOn) return;
    this.flowersOn = on;
    for (const m of [...this.decor, ...this.plantDecor]) if (m.userData.kind === 'flower') m.visible = on;
  }
}
