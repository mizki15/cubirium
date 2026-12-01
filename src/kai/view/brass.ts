/**
 * 箱庭の底板の真鍮。写真は使わず、計算で描く：
 * - 長さの向きのヘアラインの磨き目（細長いノイズで粗さを揺らす）
 * - いろいろな向きの細い引っかき傷（傷の所は少し明るく、少し粗い）
 * - くすみ（酸化したむら。ふちの近くほど濃い茶色に）
 */
import * as THREE from 'three/webgpu';
import { color, float, max, mix, mx_noise_float, positionWorld, smoothstep, vec3 } from 'three/tsl';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

/** 角度 a の向きに走る細い傷（幅の向きに細かく、長さの向きに長いノイズのしきい値） */
function scratches(p: N, a: number, density: number, seed: number): N {
  const ca = Math.cos(a), sa = Math.sin(a);
  const along = p.x.mul(ca).add(p.z.mul(sa)), across = p.z.mul(ca).sub(p.x.mul(sa));
  const line = mx_noise_float(vec3(along.mul(0.06), across.mul(density), seed)).mul(0.5).add(0.5);
  // 傷はところどころだけ（もう一つのノイズで、傷のある所を決める）
  const where = smoothstep(0.55, 0.75, mx_noise_float(vec3(along.mul(0.03), across.mul(0.08), seed + 7)).mul(0.5).add(0.5));
  return smoothstep(0.9, 0.97, line).mul(where);
}

export function brassMaterial(): THREE.MeshPhysicalNodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial({ metalness: 1, roughness: 0.25, clearcoat: 0.25, clearcoatRoughness: 0.3 });
  const p = positionWorld;
  // ヘアライン（x の向きに長い）
  const hair = mx_noise_float(vec3(p.x.mul(0.02), p.z.mul(14), p.y.mul(14))).mul(0.5).add(0.5);
  // 傷：いくつかの向き
  const sc = max(max(scratches(p, 0.35, 9, 1.3), scratches(p, 2.2, 11, 4.7)), max(scratches(p, 1.1, 13, 9.1), scratches(p, 2.8, 8, 12.4)));
  // くすみ：大きなむら
  const tarnish = smoothstep(0.35, 0.85, mx_noise_float(vec3(p.x.mul(0.05), p.y.mul(0.2), p.z.mul(0.05))).mul(0.5).add(0.5));
  const brass = color(0xd2a64f), dull = color(0x7a5a2a);
  m.colorNode = mix(brass, dull, tarnish.mul(0.55)).mul(hair.mul(0.08).add(0.96)).mul(sc.mul(0.25).add(1));
  m.roughnessNode = float(0.18).add(hair.mul(0.12)).add(tarnish.mul(0.22)).add(sc.mul(0.15));
  return m;
}
