/**
 * 置いた建物を描く。置いたばかりの建物は、下から順に数秒で組み上がる（設計書 5.3）
 */
import * as THREE from 'three/webgpu';
import { buildBuildingMesh } from '../../build/geoMesh';
import type { BuildingDesign } from '../../build/geoParse';
import type { WorldData } from '../../world/terrain';
import type { PlacedBuilding } from '../state';
import { buildingBase, cubesShown, orderedCubes } from '../buildings';
import { toGeometry } from './terrainView';

interface Entry { id: string; key: string; mesh: THREE.Mesh; shown: number; total: number; design: BuildingDesign; placedAt: number }

export class BuildingView {
  readonly group = new THREE.Group();
  private geos = new Map<string, THREE.BufferGeometry>();
  private entries = new Map<string, Entry>();

  /** 組み上げ中だった建物が、組み上がった時（完成のエフェクト） */
  onComplete: (buildingId: string) => void = () => {};

  constructor(private mat: THREE.Material) {}

  /** 材質を差し替える（グラフィックの設定が変わった時） */
  setMaterial(m: THREE.Material) {
    this.mat = m;
    for (const e of this.entries.values()) e.mesh.material = m;
  }

  private fullGeo(d: BuildingDesign) {
    let g = this.geos.get(d.id);
    if (!g) { g = toGeometry(buildBuildingMesh(d)); this.geos.set(d.id, g); }
    return g;
  }

  /** 置いた建物の一覧に合わせる */
  sync(list: readonly PlacedBuilding[], design: (id: string) => BuildingDesign | undefined, w: WorldData, now: number) {
    const keep = new Set<string>();
    const half = w.size / 2;
    for (const b of list) {
      const d = design(b.designId);
      if (!d) continue;
      const y = buildingBase(b, d, w.heights);
      const key = `${b.designId}:${b.x}:${b.z}:${b.rot}:${y}`;
      keep.add(b.id);
      let e = this.entries.get(b.id);
      if (e && e.key !== key) { this.drop(b.id); e = undefined; }
      if (!e) {
        const mesh = new THREE.Mesh(this.fullGeo(d), this.mat);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.position.set(b.x + 0.5 - half, y, b.z + 0.5 - half);
        mesh.rotation.y = (b.rot * Math.PI) / 2;
        mesh.userData.buildingId = b.id;
        e = { id: b.id, key, mesh, shown: d.cubes.length, total: d.cubes.length, design: d, placedAt: b.placedAt };
        this.entries.set(b.id, e);
        this.group.add(mesh);
      }
      e.placedAt = b.placedAt;
    }
    for (const id of [...this.entries.keys()]) if (!keep.has(id)) this.drop(id);
    this.update(now);
  }

  private drop(id: string) {
    const e = this.entries.get(id);
    if (!e) return;
    this.group.remove(e.mesh);
    if (e.shown !== e.total) e.mesh.geometry.dispose();
    this.entries.delete(id);
  }

  /** 組み上げ中の建物を進める（毎フレーム） */
  update(now: number) {
    for (const e of this.entries.values()) {
      const k = cubesShown(e.design, now - e.placedAt);
      if (k === e.shown) continue;
      if (e.shown !== e.total) e.mesh.geometry.dispose();
      const done = k === e.total && e.shown < e.total;
      e.shown = k;
      e.mesh.geometry = k === e.total ? this.fullGeo(e.design) : toGeometry(buildBuildingMesh({ ...e.design, cubes: orderedCubes(e.design).slice(0, k) }));
      if (done) this.onComplete(e.id);
    }
  }
}
