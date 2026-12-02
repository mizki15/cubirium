/**
 * 土地を広げる「＋」：開いた土地のとなりで、まだ開いていない区画の真ん中の机の上に、白く半透明な立体の「＋」を浮かべる。
 * 平たい「＋」で、回さない（ごくわずかに浮き沈みするだけ）。カーソルを合わせると大きく濃くなり、
 * クリックするとその区画を開く。開く時は「＋」がふわっと広がって消え、机の上に光の輪が広がる（つくるモードの時だけ出す）
 */
import * as THREE from 'three/webgpu';
import { FRAME, openable, plotRect } from '../../world/plots';
import { BOARD_THICK } from './glassCase';

/** 「＋」の腕の長さ・幅・厚み（ブロック）。机に置いた平たい形 */
const ARM = 22, WIDE = 6, THICK = 1.2;
/** 机の上からの高さ */
const LIFT = 1.2;
/** 開く時の動きの長さ（秒） */
const BURST_S = 0.9;

/** 「＋」を出す区画と、その真ん中（場面の座標） */
export function plusSpots(plots: number): { plot: number; x: number; z: number }[] {
  return openable(plots).map((p) => {
    const r = plotRect(p);
    return { plot: p, x: (r.x0 + r.x1) / 2 - FRAME / 2, z: (r.z0 + r.z1) / 2 - FRAME / 2 };
  });
}

export class LandPlus {
  readonly group = new THREE.Group();
  private geo: THREE.BufferGeometry;
  private items: { plot: number; mesh: THREE.Mesh; mat: THREE.MeshPhysicalMaterial; phase: number }[] = [];
  private key = -1;
  private hover: number | null = null;
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private down: { x: number; y: number } | null = null;
  private t = 0;
  /** 開いた時の動き（広がって消える「＋」と、広がる光の輪） */
  private bursts: { plus: THREE.Mesh; ring: THREE.Mesh; t: number }[] = [];
  private ringGeo = new THREE.RingGeometry(0.85, 1, 64).rotateX(-Math.PI / 2);

  constructor(private camera: THREE.Camera, private dom: HTMLElement, private onOpen: (plot: number) => void) {
    this.group.name = 'landPlus';
    // 「＋」：横の棒 2 本を十字に重ねた立体
    const a = new THREE.BoxGeometry(ARM, THICK, WIDE), b = new THREE.BoxGeometry(WIDE, THICK, ARM);
    this.geo = mergeTwo(a, b);
    const pick = (e: PointerEvent) => {
      const r = dom.getBoundingClientRect();
      this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.ray.setFromCamera(this.ndc, this.camera);
      const hit = this.ray.intersectObjects(this.items.map((i) => i.mesh), false)[0];
      return hit ? (hit.object.userData.plot as number) : null;
    };
    dom.addEventListener('pointermove', (e) => {
      if (!this.group.visible) return;
      this.hover = pick(e);
      dom.style.cursor = this.hover !== null ? 'pointer' : '';
    });
    dom.addEventListener('pointerdown', (e) => { if (this.group.visible) this.down = { x: e.clientX, y: e.clientY }; });
    // クリック（動かさずに離す）で開く。開いた時は、ほかの操作（物を選ぶ・置く）には渡さない
    window.addEventListener('pointerup', (e) => {
      const d = this.down;
      this.down = null;
      if (!d || !this.group.visible || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return;
      const p = pick(e);
      if (p === null) return;
      e.stopImmediatePropagation();
      this.burst(p);
      this.onOpen(p);
    }, { capture: true });
  }

  /** 開いた区画に合わせて「＋」を出し直す */
  update(plots: number) {
    if (plots === this.key) return;
    this.key = plots;
    for (const it of this.items) { this.group.remove(it.mesh); it.mat.dispose(); }
    this.items = plusSpots(plots).map((s, i) => {
      const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, roughness: 0.25, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.12, depthWrite: false });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.position.set(s.x, -BOARD_THICK + THICK / 2 + LIFT, s.z);
      mesh.userData.plot = s.plot;
      mesh.renderOrder = 9;
      this.group.add(mesh);
      return { plot: s.plot, mesh, mat, phase: i * 1.3 };
    });
  }

  setVisible(on: boolean) {
    this.group.visible = on;
    if (!on) { this.hover = null; this.dom.style.cursor = ''; }
  }

  /** 開いた時の動きを始める（クリックした「＋」の写しを広げて消し、机の上に光の輪を広げる） */
  private burst(plot: number) {
    const it = this.items.find((i) => i.plot === plot);
    if (!it) return;
    const mat = it.mat.clone();
    const plus = new THREE.Mesh(this.geo, mat);
    plus.position.copy(it.mesh.position);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfff6e0, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.set(it.mesh.position.x, -BOARD_THICK + 0.05, it.mesh.position.z);
    ring.renderOrder = 9;
    this.group.parent?.add(plus, ring);
    this.bursts.push({ plus, ring, t: 0 });
  }

  /** 毎フレーム：ごくわずかに浮き沈み（回さない）。カーソルを合わせた「＋」は大きく濃く。開いた時の動き */
  tick(dt: number) {
    this.t += dt;
    for (const b of [...this.bursts]) {
      b.t += dt;
      const u = Math.min(1, b.t / BURST_S), e = 1 - (1 - u) ** 3;
      b.plus.scale.setScalar(1 + e * 1.6);
      b.plus.position.y = -BOARD_THICK + THICK / 2 + LIFT + e * 8;
      (b.plus.material as THREE.MeshPhysicalMaterial).opacity = 0.78 * (1 - u);
      b.ring.scale.setScalar(4 + e * 40);
      (b.ring.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - u);
      if (u >= 1) {
        b.plus.removeFromParent(); b.ring.removeFromParent();
        (b.plus.material as THREE.Material).dispose(); (b.ring.material as THREE.Material).dispose();
        this.bursts.splice(this.bursts.indexOf(b), 1);
      }
    }
    if (!this.group.visible) return;
    for (const it of this.items) {
      const on = it.plot === this.hover;
      it.mesh.position.y = -BOARD_THICK + THICK / 2 + LIFT + Math.sin(this.t * 1.2 + it.phase) * 0.25;
      const k = THREE.MathUtils.lerp(it.mesh.scale.x, on ? 1.15 : 1, Math.min(1, dt * 10));
      it.mesh.scale.setScalar(k);
      it.mat.opacity = THREE.MathUtils.lerp(it.mat.opacity, on ? 0.78 : 0.42, Math.min(1, dt * 10));
    }
  }
}

/** 箱の形を 2 つつなげる */
function mergeTwo(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (const g of [a, b]) {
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
