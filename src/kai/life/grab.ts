/**
 * 動物（住人）を持ち上げて動かす：動物を右ボタンでダブルクリックすると持ち上がり、カーソルの下の地面の上に浮かんでついてくる。
 * 右クリック（1 回）で、その列に置く（歩ける列だけ）。Esc で元の所に戻す。眺める・つくるのどちらでも使える
 */
import * as THREE from 'three/webgpu';
import type { KaiScene } from '../scene';
import type { WorldData } from '../../world/terrain';
import { pickColumn } from '../ui/pick';
import type { LifeManager } from './manager';
import { markHandled } from '../ui/handled';

/** 2 回の右クリックをダブルクリックとみなす間（ミリ秒） */
export const DOUBLE_MS = 380;

/** (x, z) の列に動物を置けるか（歩ける列だけ） */
export function canDrop(w: { size: number; walkable: Uint8Array }, x: number, z: number): boolean {
  return x >= 0 && z >= 0 && x < w.size && z < w.size && w.walkable[x + z * w.size] === 1;
}

/** 前の右クリック a と今の右クリック b が、同じ動物へのダブルクリックか */
export function isDouble(a: { id: number; t: number } | null, b: { id: number; t: number }): boolean {
  return !!a && a.id === b.id && b.t - a.t <= DOUBLE_MS;
}

export interface GrabDeps {
  scene: KaiScene;
  life: LifeManager;
  lifeGroup: THREE.Object3D;
  world: () => WorldData | null;
  uiRoot: HTMLElement;
  /** 持ち上げられる時か（メニューの間などは不可） */
  enabled: () => boolean;
}

export class AnimalGrab {
  private last: { id: number; t: number } | null = null;
  private held: number | null = null;
  private down: { x: number; y: number } | null = null;
  private col: { x: number; z: number } | null = null;
  private readonly label = document.createElement('div');
  private readonly ray = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private t = 0;

  constructor(private d: GrabDeps) {
    const dom = d.scene.renderer.domElement;
    this.label.className = 'why note panel';
    this.label.hidden = true;
    d.uiRoot.append(this.label);
    // 持っている間の右ボタンは、置くためだけに使う（視点の平行移動・道具・メニューには渡さない）
    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 2) return;
      this.down = { x: e.clientX, y: e.clientY };
      if (this.held !== null) e.stopImmediatePropagation();
    }, { capture: true });
    dom.addEventListener('pointerup', (e) => this.onUp(e), { capture: true });
    dom.addEventListener('pointermove', (e) => this.onMove(e), { capture: true });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.held !== null) { e.preventDefault(); e.stopImmediatePropagation(); this.cancel(); }
    }, { capture: true });
  }

  get holding() { return this.held !== null; }

  private animalAt(e: PointerEvent): number | null {
    const r = this.d.scene.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.d.scene.camera);
    const hit = this.ray.intersectObject(this.d.lifeGroup, true)[0];
    return hit ? this.d.life.residentOf(hit.object) : null;
  }

  private onUp(e: PointerEvent) {
    if (e.button !== 2 || !this.down) return;
    const click = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 6;
    this.down = null;
    if (this.held !== null) {
      markHandled(e); // 止めない（視点の操作が離したことを受け取れるように）
      if (click) this.drop(e);
      return;
    }
    if (!click || !this.d.enabled()) return;
    const id = this.animalAt(e);
    if (id === null) { this.last = null; return; }
    const now = { id, t: performance.now() };
    if (isDouble(this.last, now)) {
      this.last = null;
      markHandled(e); // 2 回目のクリックは、道具やメニューに使わせない（止めはしない）
      this.held = id;
      this.d.life.pickUp(id);
      this.onMove(e);
    } else this.last = now;
  }

  private onMove(e: PointerEvent) {
    if (this.held === null) return;
    const w = this.d.world();
    if (!w) return;
    this.col = pickColumn(e, this.d.scene.renderer.domElement, this.d.scene.camera, w.heights);
    const ok = !!this.col && canDrop(w, this.col.x, this.col.z);
    this.label.textContent = ok ? '右クリックで置く・Esc で戻す' : 'ここには置けません（歩ける地面へ）';
    this.label.classList.toggle('note', ok);
    this.label.hidden = false;
    this.label.style.left = `${e.clientX + 16}px`;
    this.label.style.top = `${e.clientY + 18}px`;
  }

  private drop(e: PointerEvent) {
    const w = this.d.world();
    this.onMove(e);
    if (this.held === null || !w || !this.col || !canDrop(w, this.col.x, this.col.z)) return;
    this.d.life.putDown(this.held, this.col.x, this.col.z);
    this.held = null;
    this.label.hidden = true;
  }

  private cancel() {
    if (this.held === null) return;
    this.d.life.putBack(this.held);
    this.held = null;
    this.label.hidden = true;
  }

  /** 毎フレーム：持ち上げた動物を、カーソルの下の列の上にふわふわ浮かせる */
  update(dt: number) {
    if (this.held === null) return;
    this.t += dt;
    const w = this.d.world();
    if (!w || !this.col) return;
    const h = w.heights[this.col.x + this.col.z * w.size];
    this.d.life.hold(this.held, this.col.x + 0.5 - w.size / 2, h + 1 + Math.sin(this.t * 4) * 0.12, this.col.z + 0.5 - w.size / 2, this.t);
  }
}
