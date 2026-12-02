/**
 * 箱庭のガラスのケース：真鍮の底板（ガラスより少し大きい）の上に、滑らかなガラスの板（四方の壁と天井）を立てる。
 * ガラスは厚みのある板で、色を持たず、部屋の映り込みと光の照り返しだけを背景に足して光らせる（艶）。
 * 斜めから見るほど映り込みが強く（フレネル）、カメラの方を向いた板は映り込みを消して透かす（中を見やすく）。
 * 影は落とさず、選ぶ・置く操作にも関わらない（置く場所は地面の高さから決めているため）
 */
import * as THREE from 'three/webgpu';
import { abs, color, dot, float, mix, normalView, normalWorldGeometry, positionViewDirection, pow, step, uniform, vec3 } from 'three/tsl';
import { FRAME, boundsOf, isOpenCol } from '../../world/plots';
import { brassMaterial } from './brass';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** 区画のまわりの余白（列） */
const MARGIN = 2;
/** 天井の、いちばん高い地面からの高さ（空を舞う鳥より上） */
const HEADROOM = 16;
/** 天井の、いちばん高い建物からの高さ */
const BUILDING_HEADROOM = 6;
/** 底板の厚み・ガラスからはみ出す幅 */
export const BOARD_THICK = 2.5;
const BOARD_LIP = 3;
/** ガラスの板の厚み */
const GLASS_THICK = 1.2;
/** ガラスを底板から浮かせる高さ（同じ高さの面のちらつきを防ぐ） */
const GLASS_LIFT = 0.04;
/** ケースの内側から底板のふちまで（ガラスの厚み＋底板のはみ出し） */
export const BOARD_LIP_TOTAL = GLASS_THICK + BOARD_LIP;

export interface CaseBox { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }

/** ケース（ガラスの内側）の大きさ（場面の座標）。heights：地面の高さ、buildingTop：いちばん高い建物のてっぺん */
export function caseBox(plots: number, heights: Int16Array, buildingTop: number): CaseBox {
  const b = boundsOf(plots);
  let top = 0;
  for (let z = b.z0; z < b.z1; z++) for (let x = b.x0; x < b.x1; x++) if (isOpenCol(plots, x, z)) top = Math.max(top, heights[x + z * FRAME]);
  const half = FRAME / 2;
  return {
    x0: b.x0 - MARGIN - half, x1: b.x1 + MARGIN - half,
    z0: b.z0 - MARGIN - half, z1: b.z1 + MARGIN - half,
    y0: 0,
    y1: Math.max(top + HEADROOM, buildingTop + BUILDING_HEADROOM),
  };
}

/** ガラスの 1 枚の板：外向きの向き（カメラの方を向いたら透かす）と、透かし具合 */
interface Panel { mesh: THREE.Mesh; out: THREE.Vector3; center: THREE.Vector3; fade: { value: number } }

export class GlassCase {
  readonly group = new THREE.Group();
  private panels: Panel[] = [];
  private board: THREE.Mesh;
  private key = '';
  private tmp = new THREE.Vector3();

  constructor() {
    // 5 枚：手前・奥・左・右・天井（外向き）
    const outs = [new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)];
    for (const out of outs) {
      const fade = uniform(1);
      const m = new THREE.MeshPhysicalNodeMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        color: 0x000000, roughness: 0.02, metalness: 0, ior: 1.5, specularIntensity: 1,
        clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 1.8,
      });
      // 艶：ガラスは色を持たず、部屋の映り込みと光の照り返しだけを背景に足す（透けたまま光る）。
      // 正面から見ると弱く、かすめて見るほど強い（フレネル）。カメラの方を向いた板は fade で消す（中を見やすく）
      const facing = abs(dot(normalView, positionViewDirection));
      // 板の切り口（板の向きと直角な面）：本物の厚いガラスのように、少し青緑に明るく見せて厚みを出す
      const edge = float(1).sub(step(0.5, abs(dot(normalWorldGeometry, vec3(out.x, out.y, out.z)))));
      m.emissiveNode = color(0x8fd0c0).mul(edge).mul(0.35);
      m.opacityNode = mix(mix(float(0.35), float(1), pow(float(1).sub(facing), 4)), float(0.9), edge).mul(fade);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.001, 0.001, 0.001), m);
      mesh.renderOrder = 10;
      mesh.castShadow = mesh.receiveShadow = false;
      this.panels.push({ mesh, out, center: new THREE.Vector3(), fade });
      this.group.add(mesh);
    }
    this.board = new THREE.Mesh(new THREE.BoxGeometry(0.001, 0.001, 0.001), brassMaterial());
    this.board.castShadow = this.board.receiveShadow = true;
    this.group.add(this.board);
    this.group.name = 'glassCase';
  }

  /** 大きさを合わせる（変わった時だけ作り直す） */
  set(b: CaseBox) {
    const key = JSON.stringify(b);
    if (key === this.key) return;
    this.key = key;
    // ガラスの下の面は、底板の上の面と同じ高さだとちらつく（z-fighting）ので、わずかに浮かせる
    const lift = GLASS_LIFT;
    const w = b.x1 - b.x0, h = b.y1 - b.y0 - lift, d = b.z1 - b.z0, t = GLASS_THICK;
    const cx = (b.x0 + b.x1) / 2, cy = b.y0 + lift + h / 2, cz = (b.z0 + b.z1) / 2;
    // ガラス：四方の壁（底板の上に立つ）と天井。厚みのある板
    const shapes: [THREE.BufferGeometry, THREE.Vector3][] = [
      [new THREE.BoxGeometry(w + 2 * t, h, t), new THREE.Vector3(cx, cy, b.z0 - t / 2)],
      [new THREE.BoxGeometry(w + 2 * t, h, t), new THREE.Vector3(cx, cy, b.z1 + t / 2)],
      [new THREE.BoxGeometry(t, h, d), new THREE.Vector3(b.x0 - t / 2, cy, cz)],
      [new THREE.BoxGeometry(t, h, d), new THREE.Vector3(b.x1 + t / 2, cy, cz)],
      [new THREE.BoxGeometry(w + 2 * t, t, d + 2 * t), new THREE.Vector3(cx, b.y1 + lift + t / 2, cz)], // 天井も壁の上の面から浮かせる
    ];
    shapes.forEach(([g, c], i) => {
      const p = this.panels[i];
      p.mesh.geometry.dispose();
      p.mesh.geometry = g.translate(c.x, c.y, c.z);
      p.center.copy(c);
    });
    // 底板：ガラスより少し大きい真鍮の板。上面が地面の底（高さ 0）
    this.board.geometry.dispose();
    // 角を少し丸めた真鍮の板
    this.board.geometry = new RoundedBoxGeometry(w + 2 * (t + BOARD_LIP), BOARD_THICK, d + 2 * (t + BOARD_LIP), 3, 0.35).translate(cx, b.y0 - BOARD_THICK / 2, cz);
  }

  /** 毎フレーム：カメラの方を向いた板ほど透かす */
  update(camera: THREE.Camera) {
    for (const p of this.panels) {
      const toCam = this.tmp.copy(camera.position).sub(p.center).normalize();
      p.fade.value = panelFade(p.out.dot(toCam));
      p.mesh.visible = p.fade.value > 0.001; // 透明な板は描かない
    }
  }
}

/**
 * 板の映り込みの強さ（facing：板の外向きと、板からカメラへの向きの内積。こちらを向くほど 1）。
 * カメラの方を向いた板（手前の側面と、上から見た時の天井）はすべて透明にし、奥の板だけ艶を残す。
 * カメラが板の面より少しでも外にあれば透明（板にとても寄って横にずれた所から見ると、向きの内積は 0 に近くなるが、それでも透明）。
 * 奥側で真横に近い所だけで、なめらかに切り替える（カメラを回した時にちらつかないように）
 */
export function panelFade(facing: number): number {
  const t = Math.min(1, Math.max(0, (facing + 0.1) / 0.1));
  return 1 - t * t * (3 - 2 * t);
}

/** 箱の形をつなげて 1 つにする（位置と法線だけ） */
function mergeBoxes(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (const g of parts) {
    const base = pos.length / 3;
    pos.push(...(g.getAttribute('position').array as Float32Array));
    nor.push(...(g.getAttribute('normal').array as Float32Array));
    for (const i of g.getIndex()!.array as Uint16Array) idx.push(base + i);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}
