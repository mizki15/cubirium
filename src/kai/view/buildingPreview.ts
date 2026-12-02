/**
 * 建物の半透明の見本（置く前に、置いた時の姿を見せる）。
 * 建物を持っている時のカーソルの位置・動かす先・AI の案を選んだ場所に置く前の確認に使う。置けない所では赤みを帯びる
 */
import * as THREE from 'three/webgpu';
import { buildBuildingMesh } from '../../build/geoMesh';
import type { BuildingDesign } from '../../build/geoParse';
import { toGeometry } from './terrainView';

export class BuildingPreview {
  readonly group = new THREE.Group();
  private mesh: THREE.Mesh;
  private geos = new Map<string, THREE.BufferGeometry>();
  private mat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, roughness: 0.8, emissive: 0x000000 });
  private shownKey = '';
  private ok = true;
  private t = 0;

  constructor() {
    this.group.name = 'buildingPreview';
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.mesh.renderOrder = 5;
    this.group.add(this.mesh);
    this.group.visible = false;
  }

  private geo(d: BuildingDesign) {
    let g = this.geos.get(d.id);
    if (!g) { g = toGeometry(buildBuildingMesh(d)); this.geos.set(d.id, g); }
    return g;
  }

  /** (x, z) の列に、向き rot・底の高さ y で見せる。size は箱庭の 1 辺（列から位置へ） */
  show(d: BuildingDesign, x: number, z: number, rot: number, y: number, size: number, ok: boolean) {
    const key = `${d.id}:${x}:${z}:${rot}:${y}:${ok}`;
    this.group.visible = true;
    if (key === this.shownKey) return;
    this.shownKey = key;
    this.mesh.geometry = this.geo(d);
    this.mesh.position.set(x + 0.5 - size / 2, y + 0.02, z + 0.5 - size / 2);
    this.mesh.rotation.y = (rot * Math.PI) / 2;
    this.mat.color.set(ok ? 0xffffff : 0xff9a8a);
    this.mat.emissive.set(ok ? 0x1a2a1e : 0x3a0c06);
    this.ok = ok;
    this.mat.opacity = ok ? 0.6 : 0.42;
  }

  /** ゆっくり明滅させる（毎フレーム） */
  tick(dt: number) {
    if (!this.group.visible) return;
    this.t += dt;
    const k = 0.5 + 0.5 * Math.sin(this.t * 3.2);
    this.mat.opacity = (this.ok ? 0.5 : 0.34) + k * 0.18;
  }

  hide() {
    this.group.visible = false;
    this.shownKey = '';
  }
}
