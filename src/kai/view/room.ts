/**
 * 部屋：箱庭が置いてある木の机と、部屋の光（three.js の RoomEnvironment を光と映り込み・背景に使う）。
 * 箱庭の中の時刻に合わせて、部屋の背景と光も夜は暗くなる
 */
import * as THREE from 'three/webgpu';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { deskWoodMaterial } from './wood';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BOARD_THICK, type CaseBox } from './glassCase';

/** 机の厚み・ケースのまわりの机の余白（列） */
const DESK_THICK = 6;
const DESK_MARGIN = 140;

export class Room {
  readonly desk: THREE.Mesh;
  private key = '';

  constructor(renderer: THREE.WebGPURenderer, private scene: THREE.Scene) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.background = env;
    scene.backgroundBlurriness = 0.35;
    this.desk = new THREE.Mesh(new THREE.BufferGeometry(), deskWoodMaterial());
    this.desk.receiveShadow = true;
    this.desk.name = 'desk';
    scene.add(this.desk);
  }

  /** 机の大きさを、ケースに合わせる（ケースの底板の下にぴったり置く） */
  fit(b: CaseBox) {
    const key = `${b.x0},${b.x1},${b.z0},${b.z1}`;
    if (key === this.key) return;
    this.key = key;
    const w = b.x1 - b.x0 + DESK_MARGIN * 2, d = b.z1 - b.z0 + DESK_MARGIN * 1.2;
    this.desk.geometry.dispose();
    this.desk.geometry = new RoundedBoxGeometry(w, DESK_THICK, d, 4, 1.5).translate((b.x0 + b.x1) / 2, -BOARD_THICK - DESK_THICK / 2, (b.z0 + b.z1) / 2);
  }

  /**
   * 部屋の明るさ（1 が昼。night：0 昼〜1 夜）。
   * lamp：デスクランプの明るさ（0〜1）。夜にランプを点けた時は、部屋の明かりを落としてランプだけで照らす
   */
  setNight(night: number, lamp = 0) {
    const k = 1 - night * 0.88;
    const dim = lamp * night;
    this.scene.backgroundIntensity = k * (1 - 0.45 * dim);
    this.scene.environmentIntensity = (0.35 + 0.65 * k) * (1 - 0.72 * dim);
  }
}
