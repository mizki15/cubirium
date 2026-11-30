/**
 * 地形（チャンク）と木・花を描く。作り直すたびに丸ごと入れ替える（箱庭は 1 区画なので軽い）。
 * 描き方は今の版の game/controller.ts の setChunk・buildDecor と同じ
 */
import * as THREE from 'three/webgpu';
import type { MeshData } from '../../world/mesher';
import type { ChunkMesh, DetailModel } from '../../world/plotBuild';
import type { Placement, WorldData } from '../../world/terrain';
import { U, createDetailMaterial, createTerrainMaterial, createWaterMaterial, type SurfaceMaterial } from '../../render/materials';
import { buildLowPolyFlower } from '../../creatures/flowers';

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
  readonly waterMat = createWaterMaterial();
  readonly detailMat = createDetailMaterial(0);
  readonly flowerMat = createDetailMaterial(0.12);
  readonly buildingMat = createDetailMaterial(0, { sway: false, windows: true });
  private terrainMat: SurfaceMaterial | null = null;
  private typeTex: THREE.Data3DTexture | null = null;
  private treeGeos: THREE.BufferGeometry[] = [];
  private flowerGeos = [0, 1, 2].map((v) => buildLowPolyFlower(v));
  private chunkMeshes: THREE.Mesh[] = [];
  private decor: THREE.InstancedMesh[] = [];

  /** 木の形（ワーカーが最初に 1 回だけ返す） */
  setModels(models: DetailModel[]) {
    for (const m of models) if (m.kind === 'tree') this.treeGeos[m.variant] = toGeometry(m.mesh);
  }

  /** 地形を入れ替える */
  setTerrain(w: WorldData, chunks: ChunkMesh[]) {
    this.typeTex?.dispose();
    const tex = new THREE.Data3DTexture(w.voxels, w.size, w.size, w.height);
    tex.format = THREE.RedFormat;
    tex.type = THREE.UnsignedByteType;
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    this.typeTex = tex;
    this.terrainMat?.dispose();
    this.terrainMat = createTerrainMaterial(tex, w.size, w.height);
    U.waterLevel.value = w.waterLevel;
    U.worldSize.value = w.size;
    U.detail.value = 4;

    for (const m of this.chunkMeshes) { this.group.remove(m); m.geometry.dispose(); }
    this.chunkMeshes = [];
    const half = w.size / 2;
    for (const c of chunks) {
      const terrain = new THREE.Mesh(toGeometry(c.terrain), this.terrainMat);
      terrain.castShadow = terrain.receiveShadow = true;
      terrain.position.set(-half, 0, -half);
      const water = new THREE.Mesh(toGeometry(c.water), this.waterMat);
      water.position.set(-half, 0, -half);
      water.renderOrder = 1;
      this.group.add(terrain, water);
      this.chunkMeshes.push(terrain, water);
    }
  }

  /** 木と花を入れ替える（座標は枠のボクセル座標） */
  setDecor(size: number, trees: Placement[], flowers: Placement[]) {
    for (const m of this.decor) { this.group.remove(m); m.dispose(); }
    this.decor = [];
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
        im.computeBoundingSphere();
        this.group.add(im);
        this.decor.push(im);
      }
    };
    add('tree', trees, this.treeGeos, this.detailMat);
    add('flower', flowers, this.flowerGeos, this.flowerMat);
  }

  /** 冬は花を隠す */
  showFlowers(on: boolean) { for (const m of this.decor) if (m.userData.kind === 'flower') m.visible = on; }
}
