/**
 * 見本（置く前・選んだ物の範囲）：列ごとに地面の上へ薄い板を並べて見せる。
 * 置ける＝緑、置けない＝赤、選んでいる＝黄、建てる場所（AI に頼む）＝青
 */
import * as THREE from 'three/webgpu';
import { FRAME } from '../../world/plots';

export type GhostColor = 'ok' | 'bad' | 'selected' | 'site';
const COLORS: Record<GhostColor, number> = { ok: 0x7ee08a, bad: 0xff6b5e, selected: 0xffd84a, site: 0x6fb7ff };
const MAX = 4096;
/** 地面からの浮かせ方。地形の描き方は面のふちを丸く盛るので、低いと地面に埋もれて見えない */
export const GHOST_LIFT = 0.3;

export class Ghost {
  readonly mesh: THREE.InstancedMesh;
  private mat = new THREE.MeshBasicMaterial({ color: COLORS.ok, transparent: true, opacity: 0.45, depthWrite: false });
  private mtx = new THREE.Matrix4();

  constructor() {
    const geo = new THREE.PlaneGeometry(0.94, 0.94).rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(geo, this.mat, MAX);
    this.mesh.count = 0;
    this.mesh.renderOrder = 5;
    this.mesh.frustumCulled = false;
  }

  /** 列の一覧を、その高さの上に出す */
  show(cols: readonly number[], heights: Int16Array, color: GhostColor) {
    const half = FRAME / 2;
    let n = 0;
    for (const c of cols) {
      if (n >= MAX) break;
      if (heights[c] <= 0) continue; // 島の外（空）には出さない
      const x = c % FRAME, z = Math.floor(c / FRAME);
      this.mtx.makeTranslation(x + 0.5 - half, heights[c] + GHOST_LIFT, z + 0.5 - half);
      this.mesh.setMatrixAt(n++, this.mtx);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mat.color.setHex(COLORS[color]);
    this.mesh.visible = n > 0;
  }

  hide() { this.mesh.count = 0; this.mesh.visible = false; }
}
