/**
 * 部屋：箱庭が置いてある木の机と、部屋の光と映り込み・背景。初回は単色で描けるようにする。
 * 箱庭の中の時刻に合わせて、部屋の背景と光も夜は暗くなる
 */
import * as THREE from 'three/webgpu';
import { deskWoodMaterial } from './wood';
import { loadRoomHdri } from './hdri';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BOARD_THICK, type CaseBox } from './glassCase';
import { deskRect } from '../clutter';

/** 机の厚み（天板の範囲は clutter.ts の deskRect） */
const DESK_THICK = 6;

export class Room {
  readonly desk: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly background = new THREE.Color(0x493b32);
  private readonly dayBackground = this.background.clone();
  private key = '';

  constructor(private scene: THREE.Scene) {
    scene.background = this.background;
    scene.backgroundBlurriness = 0.2;
    this.desk = new THREE.Mesh(new THREE.BoxGeometry(0.001, 0.001, 0.001), new THREE.MeshStandardMaterial({ color: 0x73513a, roughness: 0.8 }));
    this.desk.receiveShadow = true;
    this.desk.name = 'desk';
    scene.add(this.desk);
  }

  async loadDetails() {
    const old = this.desk.material;
    this.desk.material = deskWoodMaterial();
    old.dispose();
    const hdri = await loadRoomHdri().catch(() => null);
    if (!hdri) return;
    // 同じ HDRI を渡すと three.js が背景と反射の PMREM を共有する。
    this.scene.environment = this.scene.background = hdri;
  }

  /** 机の大きさを、ケースに合わせる（ケースの底板の下にぴったり置く） */
  fit(b: CaseBox) {
    const key = `${b.x0},${b.x1},${b.z0},${b.z1}`;
    if (key === this.key) return;
    this.key = key;
    const r = deskRect(b);
    this.desk.geometry.dispose();
    this.desk.geometry = new RoundedBoxGeometry(r.x1 - r.x0, DESK_THICK, r.z1 - r.z0, 4, 1.5).translate((r.x0 + r.x1) / 2, -BOARD_THICK - DESK_THICK / 2, (r.z0 + r.z1) / 2);
  }

  /**
   * 部屋の明るさ（1 が昼。night：0 昼〜1 夜）。
   * lamp：デスクランプの明るさ（0〜1）。夜にランプを点けた時は、部屋の明かりを落としてランプだけで照らす
   */
  setNight(night: number, lamp = 0) {
    const k = 1 - night * 0.88;
    const dim = lamp * night;
    const intensity = k * (1 - 0.45 * dim);
    this.scene.backgroundIntensity = intensity;
    if (this.scene.background === this.background) this.background.copy(this.dayBackground).multiplyScalar(intensity);
    this.scene.environmentIntensity = (0.35 + 0.65 * k) * (1 - 0.72 * dim);
  }
}
