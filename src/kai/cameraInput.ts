/**
 * カメラのホイール・トラックパッドの操作（OrbitControls のホイールの代わり）。
 * - ホイール回転・ピンチ（ブラウザは Ctrl つきのホイールとして送る）：カーソルの下の地面・机へ、いつも同じ割合で寄る・引く。
 *   OrbitControls の「カーソルへ寄る」は注視点までの距離を基準にするので、あちこちで寄るうちに見ている所と注視点が
 *   離れて、1 回の寄り方が小さくなっていった
 * - トラックパッドの二本指：平行移動（画面に沿って）
 * - ホイールの押し込み（中ボタン）のドラッグの平行移動と、タッチ画面の二本指は OrbitControls に任せる
 */
import * as THREE from 'three/webgpu';
import type { KaiScene } from './scene';

type V = { x: number; y: number; z: number };
type WheelLike = { deltaMode: number; deltaX: number; deltaY: number };

/** マウスのホイールか（違えばトラックパッドの二本指）：行単位か、縦だけの大きな整数の量 */
export function isMouseWheel(e: WheelLike): boolean {
  return e.deltaMode !== 0 || (e.deltaX === 0 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 40);
}

/** 1 回のホイール（またはピンチ）で、カーソルの下の点までの距離を何倍にするか（1 より小さいと寄る） */
export function wheelZoomFactor(e: { deltaMode: number; deltaY: number; ctrlKey: boolean }): number {
  // ホイール 1 目盛り（画素で 100・行で 3）で約 12%、ピンチはその細かい量のまま
  const px = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
  return Math.exp(px * (e.ctrlKey ? 0.01 : 0.0013));
}

/** 点 P を中心に、カメラと注視点を同じ割合 k で近づける・離す（向きは変えない） */
export function zoomAbout(cam: V, target: V, P: V, k: number): { cam: V; target: V } {
  const s = (a: V) => ({ x: P.x + (a.x - P.x) * k, y: P.y + (a.y - P.y) * k, z: P.z + (a.z - P.z) * k });
  return { cam: s(cam), target: s(target) };
}

/** 寄れる近さ（カーソルの下の点までの距離） */
const MIN_DIST = 2.5;

export function setupCameraInput(s: KaiScene, pickables: () => THREE.Object3D[]) {
  const dom = s.renderer.domElement, controls = s.controls, camera = s.camera;
  // ホイールの押し込み（中ボタン）のドラッグで平行移動
  controls.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const right = new THREE.Vector3(), up = new THREE.Vector3();
  /** カーソルの下の点（地面・建物・机）。何も無ければ、注視点までの距離の所 */
  const pick = (e: WheelEvent) => {
    const r = dom.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables(), true)[0];
    return hit ? hit.point : ray.ray.at(camera.position.distanceTo(controls.target), new THREE.Vector3());
  };
  dom.addEventListener('wheel', (e) => {
    e.preventDefault();
    e.stopImmediatePropagation(); // OrbitControls のホイールには渡さない
    if (e.ctrlKey || isMouseWheel(e)) {
      const P = pick(e);
      const k = wheelZoomFactor(e);
      const d = camera.position.distanceTo(P);
      // 近すぎ・遠すぎにはしない
      if ((k < 1 && d * k < MIN_DIST) || (k > 1 && camera.position.distanceTo(controls.target) * k > controls.maxDistance)) return;
      const next = zoomAbout(camera.position, controls.target, P, k);
      camera.position.set(next.cam.x, next.cam.y, next.cam.z);
      controls.target.set(next.target.x, next.target.y, next.target.z);
    } else {
      // トラックパッドの二本指：画面に沿って平行移動（遠くから見ている時ほど大きく）
      const sc = camera.position.distanceTo(controls.target) * 0.0016;
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      const move = right.multiplyScalar(e.deltaX * sc).add(up.multiplyScalar(-e.deltaY * sc));
      camera.position.add(move);
      controls.target.add(move);
    }
  }, { capture: true, passive: false });
}
