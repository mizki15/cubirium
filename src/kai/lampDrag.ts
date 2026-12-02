/**
 * デスクランプを右ボタンでつかんで、机の上を動かす（押したまま動かす。離すとそこに置く）。左クリックで点け消し（toggle）。
 * ランプはいつも箱庭の真ん中を向く。ケースに重なる所へは行かない（lamp.ts の lampBaseAt）。置いた所は端末に覚えておく
 */
import * as THREE from 'three/webgpu';
import type { KaiScene } from './scene';
import type { DeskLamp } from './view/deskLamp';
import { BOARD_THICK } from './view/glassCase';
import { markHandled } from './ui/handled';

export const LAMP_AT_KEY = 'kai:lampAt';

export function loadLampAt(store: Storage): { x: number; z: number } | null {
  try {
    const v = JSON.parse(store.getItem(LAMP_AT_KEY) ?? 'null');
    return v && Number.isFinite(v.x) && Number.isFinite(v.z) ? { x: v.x, z: v.z } : null;
  } catch { return null; }
}

export function setupLampDrag(s: KaiScene, lamp: DeskLamp, store: Storage = localStorage, enabled: () => boolean = () => true, toggle: () => void = () => {}) {
  const dom = s.renderer.domElement;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const desk = new THREE.Plane(new THREE.Vector3(0, 1, 0), BOARD_THICK);
  const hitP = new THREE.Vector3();
  let drag: { id: number; dx: number; dz: number } | null = null;
  const aim = (e: PointerEvent) => {
    const r = dom.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, s.camera);
  };
  const onLamp = (e: PointerEvent) => { aim(e); return ray.intersectObject(lamp.pickable, true).length > 0; };
  const onDesk = (e: PointerEvent) => { aim(e); return ray.ray.intersectPlane(desk, hitP); };

  // 左クリック（動かさずに離す）で点け消し
  let leftDown: { x: number; y: number } | null = null;
  dom.addEventListener('pointerdown', (e) => {
    leftDown = e.button === 0 && enabled() && onLamp(e) ? { x: e.clientX, y: e.clientY } : null;
  }, { capture: true });
  dom.addEventListener('pointerup', (e) => {
    const d0 = leftDown;
    leftDown = null;
    if (e.button !== 0 || !d0 || Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 5 || !onLamp(e)) return;
    markHandled(e);
    toggle();
  }, { capture: true });

  dom.addEventListener('pointerdown', (e) => {
    if (e.button !== 2 || !enabled() || !lamp.pose || !onLamp(e)) return;
    const p = onDesk(e);
    if (!p) return;
    // つかんだ所と台の真ん中のずれを保つ（つかんだ瞬間に跳ねないように）
    drag = { id: e.pointerId, dx: lamp.pose.base.x - p.x, dz: lamp.pose.base.z - p.z };
    e.preventDefault();
    e.stopImmediatePropagation(); // 視点の平行移動・つくるモードの道具には渡さない
    dom.style.cursor = 'grabbing';
    try { dom.setPointerCapture(e.pointerId); } catch { /* つかめなくても動かせる */ }
  }, { capture: true });

  dom.addEventListener('pointermove', (e) => {
    if (drag) {
      const p = onDesk(e);
      if (p) lamp.moveTo({ x: p.x + drag.dx, z: p.z + drag.dz });
      e.stopImmediatePropagation();
      return;
    }
    // つかめる時は手の形
    if (e.buttons === 0 && enabled()) dom.style.cursor = onLamp(e) ? 'grab' : '';
  }, { capture: true });

  const end = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    dom.style.cursor = '';
    markHandled(e);
    if (lamp.pose) store.setItem(LAMP_AT_KEY, JSON.stringify({ x: lamp.pose.base.x, z: lamp.pose.base.z }));
    try { dom.releasePointerCapture(e.pointerId); } catch { /* もう離れている */ }
  };
  dom.addEventListener('pointerup', end, { capture: true });
  dom.addEventListener('pointercancel', end, { capture: true });
}
