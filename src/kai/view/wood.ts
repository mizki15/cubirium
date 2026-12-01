/**
 * 木の板の材質（机・箱庭の底板）。板目の木目（ゆらいだ縞）と、板ごとの色の違い・板の継ぎ目をノイズで描く。
 * 板は x の向きに長く、z の向きに plank の幅で並ぶ
 */
import * as THREE from 'three/webgpu';
import { color, float, floor, fract, mix, mx_cell_noise_float, mx_noise_float, positionWorld, sin, smoothstep, vec3 } from 'three/tsl';

export function woodMaterial(base: number, dark: number, plank: number, roughness = 0.55): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ roughness, metalness: 0 });
  const p = positionWorld;
  const along = p.x, across = p.z;
  const id = floor(across.div(plank));
  // 木目：板の中で、ゆらぎながら長い向きに走る縞
  const warp = mx_noise_float(vec3(along.mul(0.015), id.mul(3.1), 0)).mul(4);
  const grain = sin(across.mul(5.5).add(warp).add(mx_noise_float(vec3(along.mul(0.04), across.mul(0.8), id)).mul(2.5))).mul(0.5).add(0.5);
  // 板ごとに少し色が違う
  const tone = mx_cell_noise_float(vec3(id, 7.3, 1.1)).mul(0.22).add(0.89);
  // 板の継ぎ目（細い溝）
  const f = fract(across.div(plank));
  const seam = smoothstep(0, 0.012, f).mul(smoothstep(1, 0.988, f)).mul(0.45).add(0.55);
  m.colorNode = mix(color(dark), color(base), grain.mul(0.65).add(0.35)).mul(tone).mul(seam);
  m.roughnessNode = float(roughness).add(grain.mul(0.08));
  return m;
}
