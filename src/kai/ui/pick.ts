/**
 * 画面の点 → 箱庭の列。光線を少しずつ進め、地面（列の高さ）より下に入った最初の列を返す。
 * 座標は場面の座標（列 x の中心は x + 0.5 - FRAME / 2）
 */
import * as THREE from 'three/webgpu';
import { FRAME } from '../../world/plots';

interface V { x: number; y: number; z: number }

export function rayColumn(o: V, d: V, heights: Int16Array, maxT = 3000, step = 0.1): { x: number; z: number } | null {
  const half = FRAME / 2;
  for (let t = 0; t < maxT; t += step) {
    const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t;
    if (py < -1) return null;
    const x = Math.floor(px + half), z = Math.floor(pz + half);
    if (x < 0 || z < 0 || x >= FRAME || z >= FRAME) continue;
    const h = heights[x + z * FRAME];
    if (h > 0 && py <= h) return { x, z };
  }
  return null;
}

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();

/** マウスの位置（canvas の中）から列を求める */
export function pickColumn(ev: { clientX: number; clientY: number }, canvas: HTMLElement, camera: THREE.Camera, heights: Int16Array) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return rayColumn(ray.ray.origin, ray.ray.direction, heights);
}
