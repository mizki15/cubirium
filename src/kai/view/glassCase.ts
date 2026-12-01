/**
 * 箱庭のガラスのケース：木の底板（ガラスより少し大きい）の上に、滑らかなガラスの板（四方の壁と天井）を立てる。
 * ガラスは厚みのある板で、部屋の光を映し（MeshPhysical）、正面からはほとんど透け、斜めから見るほど映り込みが強い（フレネル）。
 * 影は落とさず、選ぶ・置く操作にも関わらない（置く場所は地面の高さから決めているため）
 */
import * as THREE from 'three/webgpu';
import { abs, dot, float, mix, normalView, positionViewDirection, pow } from 'three/tsl';
import { FRAME, boundsOf, isOpenCol } from '../../world/plots';
import { woodMaterial } from './wood';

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
const GLASS_THICK = 0.3;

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

export class GlassCase {
  readonly group = new THREE.Group();
  private glass: THREE.Mesh;
  private board: THREE.Mesh;
  private key = '';

  constructor() {
    const glass = new THREE.MeshPhysicalNodeMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      color: 0x101614, roughness: 0.02, metalness: 0, ior: 1.5, specularIntensity: 1, envMapIntensity: 1,
    });
    // ガラスそのものの色は暗くして、白く濁らせない（見えるのは部屋の映り込みと光の照り返しだけ）。
    // フレネル：正面（視線と面がまっすぐ）ではほぼ透明、かすめて見るほど映り込みが強い
    const facing = abs(dot(normalView, positionViewDirection));
    glass.opacityNode = mix(float(0.06), float(0.75), pow(float(1).sub(facing), 5));
    this.glass = new THREE.Mesh(new THREE.BufferGeometry(), glass);
    this.glass.renderOrder = 10;
    this.glass.castShadow = this.glass.receiveShadow = false;
    this.board = new THREE.Mesh(new THREE.BufferGeometry(), woodMaterial(0x6b4a2e, 0x3d2614, 4, 0.45));
    this.board.castShadow = this.board.receiveShadow = true;
    this.group.add(this.glass, this.board);
    this.group.name = 'glassCase';
  }

  /** 大きさを合わせる（変わった時だけ作り直す） */
  set(b: CaseBox) {
    const key = JSON.stringify(b);
    if (key === this.key) return;
    this.key = key;
    const w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0, t = GLASS_THICK;
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    // ガラス：四方の壁（底板の上に立つ）と天井。厚みのある板
    const panels = [
      new THREE.BoxGeometry(w + 2 * t, h, t).translate(cx, b.y0 + h / 2, b.z0 - t / 2),
      new THREE.BoxGeometry(w + 2 * t, h, t).translate(cx, b.y0 + h / 2, b.z1 + t / 2),
      new THREE.BoxGeometry(t, h, d).translate(b.x0 - t / 2, b.y0 + h / 2, cz),
      new THREE.BoxGeometry(t, h, d).translate(b.x1 + t / 2, b.y0 + h / 2, cz),
      new THREE.BoxGeometry(w + 2 * t, t, d + 2 * t).translate(cx, b.y1 + t / 2, cz),
    ];
    this.glass.geometry.dispose();
    this.glass.geometry = mergeBoxes(panels);
    // 底板：ガラスより少し大きい木の板。上面が地面の底（高さ 0）
    this.board.geometry.dispose();
    this.board.geometry = new THREE.BoxGeometry(w + 2 * (t + BOARD_LIP), BOARD_THICK, d + 2 * (t + BOARD_LIP)).translate(cx, b.y0 - BOARD_THICK / 2, cz);
  }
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
