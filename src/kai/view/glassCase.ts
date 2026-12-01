/**
 * 箱庭のまわりのガラスのケース（ボクセルではない、滑らかな板）。開いた区画全体を、四方の壁・天井・底で囲む。
 * 正面からはほとんど透け、斜めから見るふちほど空の色を映す（フレネル）。箱のふちには細い明るい線を入れる。
 * 影は落とさず、選ぶ・置く操作にも関わらない（置く場所は地面の高さから決めているため）
 */
import * as THREE from 'three/webgpu';
import { abs, dot, float, mix, normalView, positionViewDirection, pow } from 'three/tsl';
import { U } from '../../render/materials';
import { FRAME, boundsOf, isOpenCol } from '../../world/plots';

/** 区画のまわりの余白（列） */
const MARGIN = 2;
/** 天井の、いちばん高い地面からの高さ（空を舞う鳥より上） */
const HEADROOM = 16;
/** 天井の、いちばん高い建物からの高さ */
const BUILDING_HEADROOM = 6;
/** 底の、島の底からの深さ */
const FLOOR_DROP = 2;

export interface CaseBox { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }

/** ケースの大きさ（場面の座標）。heights：地面の高さ、buildingTop：いちばん高い建物のてっぺん */
export function caseBox(plots: number, heights: Int16Array, buildingTop: number): CaseBox {
  const b = boundsOf(plots);
  let top = 0;
  for (let z = b.z0; z < b.z1; z++) for (let x = b.x0; x < b.x1; x++) if (isOpenCol(plots, x, z)) top = Math.max(top, heights[x + z * FRAME]);
  const half = FRAME / 2;
  return {
    x0: b.x0 - MARGIN - half, x1: b.x1 + MARGIN - half,
    z0: b.z0 - MARGIN - half, z1: b.z1 + MARGIN - half,
    y0: -FLOOR_DROP,
    y1: Math.max(top + HEADROOM, buildingTop + BUILDING_HEADROOM),
  };
}

export class GlassCase {
  readonly group = new THREE.Group();
  private glass: THREE.Mesh;
  private edges: THREE.Mesh;
  private key = '';

  constructor() {
    const glass = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.04, metalness: 0 });
    // フレネル：正面（視線と面がまっすぐ）ではほぼ透明、かすめて見るほど空を映して白っぽく
    const facing = abs(dot(normalView, positionViewDirection));
    const fres = pow(float(1).sub(facing), 3);
    glass.colorNode = mix(U.skyColor, float(1), 0.35);
    glass.opacityNode = mix(float(0.025), float(0.5), fres);
    glass.emissiveNode = U.skyColor.mul(fres.mul(0.25));
    this.glass = new THREE.Mesh(new THREE.BufferGeometry(), glass);
    this.glass.renderOrder = 10;
    // ふちの細い線（少し光る白）
    const edge = new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.55, depthWrite: false, color: 0xf4fbff });
    this.edges = new THREE.Mesh(new THREE.BufferGeometry(), edge);
    this.edges.renderOrder = 11;
    for (const m of [this.glass, this.edges]) { m.castShadow = m.receiveShadow = false; m.frustumCulled = false; }
    this.group.add(this.glass, this.edges);
    this.group.name = 'glassCase';
  }

  /** 大きさを合わせる（変わった時だけ作り直す） */
  set(b: CaseBox) {
    const key = JSON.stringify(b);
    if (key === this.key) return;
    this.key = key;
    const w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0;
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, cz = (b.z0 + b.z1) / 2;
    this.glass.geometry.dispose();
    this.glass.geometry = new THREE.BoxGeometry(w, h, d).translate(cx, cy, cz);
    // ふち 12 本：細い角材を箱の辺に並べる
    const t = 0.18, parts: THREE.BufferGeometry[] = [];
    for (const sy of [-1, 1]) for (const sz of [-1, 1]) parts.push(new THREE.BoxGeometry(w + t, t, t).translate(cx, cy + (sy * h) / 2, cz + (sz * d) / 2));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(new THREE.BoxGeometry(t, h + t, t).translate(cx + (sx * w) / 2, cy, cz + (sz * d) / 2));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) parts.push(new THREE.BoxGeometry(t, t, d + t).translate(cx + (sx * w) / 2, cy + (sy * h) / 2, cz));
    this.edges.geometry.dispose();
    this.edges.geometry = mergeBoxes(parts);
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
