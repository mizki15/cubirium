/**
 * 本物らしい木の板の材質（机・箱庭の底板）。中のボクセルの世界との差を楽しめるよう、机とケースは写真のように作る。
 * - 板目の年輪：丸太を平らに挽いた時の山形の模様（年輪の中心を板ごとにずらし、板の長さ方向にゆるく傾ける）
 * - 早材と晩材の色の差、細い繊維の筋、導管の点
 * - 板ごとの色の違い、板の継ぎ目（長い辺の溝と、ずらした端の継ぎ目）
 * - 仕上げ：ニス（クリアコートの艶）やオイル（しっとりした艶）
 * 板は x の向きに長く、z の向きに plankW の幅で並ぶ。長さ 1 は箱庭の 1 ブロック（ここでは約 1 cm とみなす）
 */
import * as THREE from 'three/webgpu';
import { abs, color, float, floor, fract, max, min, mix, mx_cell_noise_float, mx_noise_float, normalWorldGeometry, positionWorld, pow, smoothstep, sqrt, vec3 } from 'three/tsl';

export interface WoodSpec {
  /** 早材（明るい所）・晩材（年輪の濃い筋）の色 */
  early: number;
  late: number;
  /** 板の幅・長さ */
  plankW: number;
  plankL: number;
  /** 年輪の間隔（長さ 1 あたりの本数） */
  rings: number;
  roughness: number;
  /** ニスの艶（0〜1）と、その粗さ */
  clearcoat: number;
  clearcoatRoughness: number;
}

export const DESK_WOOD: WoodSpec = { early: 0xa8703f, late: 0x5f3416, plankW: 18, plankL: 140, rings: 0.55, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12 };
export const BOARD_WOOD: WoodSpec = { early: 0x7a5236, late: 0x3a2213, plankW: 9, plankL: 400, rings: 1.1, roughness: 0.38, clearcoat: 0.45, clearcoatRoughness: 0.25 };

export function woodMaterial(w: WoodSpec): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial({ roughness: w.roughness, metalness: 0, clearcoat: w.clearcoat, clearcoatRoughness: w.clearcoatRoughness });
  const p = positionWorld;
  const u = p.x, v = p.z;
  // 板：幅の向きの番号 j、長さの向きは板ごとにずらして k
  const j = floor(v.div(w.plankW));
  const shift = mx_cell_noise_float(vec3(j, 1.7, 0.3)).mul(w.plankL);
  const k = floor(u.add(shift).div(w.plankL));
  const id = vec3(j, k, 5.1);
  const r1 = mx_cell_noise_float(id), r2 = mx_cell_noise_float(id.add(11.3)), r3 = mx_cell_noise_float(id.add(23.9));
  // 面の向き：上の面は板目、長い辺の側面（±z）は柾目のように長さの向きに走る筋、木口（±x）は年輪の輪
  const n = normalWorldGeometry, sideZ = abs(n.z), sideX = abs(n.x);
  // 年輪：板の中の年輪の中心（幅の向きのずれ・深さ）を板ごとに変え、長さの向きにゆるく傾けて山形にする
  const acrossTop = v.sub(j.mul(w.plankW)).sub(r1.mul(w.plankW * 1.6).sub(w.plankW * 0.3));
  const across = mix(acrossTop, p.y.mul(2.5).add(r1.mul(30)), sideZ);
  const depth = r2.mul(6).add(2).add(u.mul(r3.sub(0.5).mul(0.06)).mul(float(1).sub(max(sideZ, sideX)))).add(p.y.mul(sideX).mul(-1.5));
  const warp = mx_noise_float(vec3(u.mul(0.025), v.mul(0.12), r1.mul(9))).mul(1.6);
  const radius = sqrt(across.mul(across).add(depth.mul(depth))).add(warp);
  const ring = fract(radius.mul(w.rings));
  // 晩材：年輪の外側に細く濃い筋（なめらかに）
  const late = smoothstep(0.62, 0.92, ring).mul(float(1).sub(smoothstep(0.92, 1, ring)));
  // 繊維の筋（長さの向きに細長いノイズ）と導管の点
  const fiber = mx_noise_float(vec3(u.mul(0.06), v.mul(3.2), r2.mul(17))).mul(0.5).add(0.5);
  const pores = smoothstep(0.55, 0.8, mx_noise_float(vec3(u.mul(0.9), v.mul(9), r3.mul(5))).mul(0.5).add(0.5));
  // 板ごとの色の違い
  const tone = r1.mul(0.18).add(0.91).mul(r2.mul(0.08).add(0.96));
  // 継ぎ目：長い辺の細い溝と、端の継ぎ目（ずらしてある）
  const fw = fract(v.div(w.plankW)), fl = fract(u.add(shift).div(w.plankL));
  const seamW = min(smoothstep(0, 0.012, fw), smoothstep(1, 0.988, fw));
  const seamL = min(smoothstep(0, 0.002, fl), smoothstep(1, 0.998, fl));
  const seam = min(seamW, seamL).mul(0.6).add(0.4);
  const base = mix(color(w.early), color(w.late), late.mul(0.75).add(fiber.mul(0.18)));
  m.colorNode = base.mul(tone).mul(float(1).sub(pores.mul(0.12))).mul(seam);
  // 晩材と継ぎ目は少し粗い（艶が乗りにくい）
  m.roughnessNode = min(float(1), max(float(0.05), float(w.roughness).add(late.mul(0.08)).add(float(1).sub(seam).mul(0.4)).add(pow(pores, 2).mul(0.05))));
  return m;
}
