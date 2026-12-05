/**
 * デスクランプの形と光。形は public/models/desk_lamp.glb（仕様は docs/codex/desk-lamp-model.md）。
 * まだ無い時は、同じ寸法の仮の形（円柱と円すい）で置く。
 * 光は場面に常に置き、消している時は強さ 0・影の描き直しを止める（光を出し入れすると材質が作り直されて引っかかる）
 */
import * as THREE from 'three/webgpu';
import { loadModel } from './models';
import { DEFAULT_BULB, lampConeAngle, lampFlicker, lampPose, lampWanted, type Bulb, type LampMode, type LampPose } from '../lamp';
import type { CaseBox } from './glassCase';

export const LAMP_MODEL_URL = 'models/desk_lamp.glb';
/**
 * 電球色の光。距離の 2 乗で弱まる（ランプに近い所ほど明るい）。
 * 強さは照らす先（箱庭の真ん中）で LAMP_POWER になるように、距離の 2 乗を掛ける（ケースの大きさによらない）
 */
const LAMP_COLOR = 0xffc68a;
const LAMP_POWER = 4;

export class DeskLamp {
  readonly group = new THREE.Group();
  readonly light = new THREE.SpotLight(LAMP_COLOR, 0, 0, 1, 0.55, 2);
  private model = new THREE.Group();
  private bulbMats: THREE.MeshStandardMaterial[] = [];
  private bulb: Bulb = DEFAULT_BULB;
  private shade: { pivot: THREE.Object3D; bulb: THREE.Object3D; axis: THREE.Vector3 } | null = null;
  private point = new THREE.Vector3();
  private box: CaseBox | null = null;
  private on = false;
  private onT = 0;
  private power = 0;
  /** 今の明るさ（0〜1。またたきを含む） */
  level = 0;
  /** 明るさの倍率（デバッグ画面で変える。1 が決めた明るさ） */
  brightness = 1;
  /** 今の置き方（机の上の小物も、この縮尺と台の位置に合わせる） */
  pose: LampPose | null = null;
  /** 初めの置き場所の台（小物はここを避けて並べる。ランプを動かしても小物は並べ直さない） */
  home: LampPose['base'] | null = null;
  /** 動かした先（机の上の x, z。null は初めの場所） */
  private at: { x: number; z: number } | null = null;

  constructor() {
    this.group.name = 'deskLamp';
    this.group.add(this.model);
    this.light.castShadow = true;
    this.light.shadow.mapSize.set(2048, 2048);
    this.light.shadow.bias = -0.0006;
    this.light.shadow.normalBias = 0;
    this.light.shadow.radius = 2;
    this.light.shadow.autoUpdate = false;
    this.group.add(this.light, this.light.target);
    this.use(placeholder());
    void this.load();
  }

  private async load() {
    // 模型の一覧（models.json）に載っていれば読む。まだ無い時は仮の形のまま
    const root = await loadModel(LAMP_MODEL_URL.replace('models/', ''));
    if (root?.getObjectByName('shadePivot')?.getObjectByName('bulb')) this.use(root);
  }

  /** 模型を差し替え、笠の回転軸と電球の位置を模型の座標で読む。 */
  private use(root: THREE.Object3D) {
    this.model.clear();
    this.model.add(root);
    const pivot = root.getObjectByName('shadePivot');
    const bulb = pivot?.getObjectByName('bulb');
    if (pivot && bulb) {
      const origin = bulb.getWorldPosition(this.point);
      const axis = pivot.worldToLocal(origin.clone()).normalize();
      const local = this.model.worldToLocal(origin);
      this.bulb = { up: local.y, forward: local.z };
      this.shade = { pivot, bulb, axis };
    }
    this.bulbMats = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        if (mat.name === 'bulb' && 'emissive' in mat) {
          (m as THREE.Mesh).castShadow = false; // 電球は自分の光を遮らない
          this.bulbMats.push(mat as THREE.MeshStandardMaterial);
        }
      }
    });
    if (this.box) { const b2 = this.box; this.box = null; this.fit(b2); }
  }

  /** ケースに合わせて置き直す */
  fit(box: CaseBox) {
    if (this.box && JSON.stringify(this.box) === JSON.stringify(box)) return;
    this.box = box;
    this.place();
  }

  /** 机の上の (x, z) へ動かす（null で初めの場所へ）。向きはいつも箱庭の真ん中 */
  moveTo(at: { x: number; z: number } | null) {
    this.at = at;
    this.place();
  }

  /** 選べる面（右ボタンでつかむ時の当たり判定） */
  get pickable() { return this.model; }

  private place() {
    const box = this.box;
    if (!box) return;
    const p = lampPose(box, this.bulb, this.at ?? undefined);
    this.home = lampPose(box, this.bulb).base;
    this.model.position.set(p.base.x, p.base.y, p.base.z);
    this.model.rotation.set(0, p.yaw, 0);
    this.model.scale.setScalar(p.scale);
    const shade = this.shade;
    if (shade?.pivot.parent) {
      // 開口部の軸を照らす先に合わせ、その姿勢での電球の中心から光を出す。
      const target = this.group.localToWorld(this.point.set(p.target.x, p.target.y, p.target.z));
      const direction = shade.pivot.parent.worldToLocal(target).sub(shade.pivot.position).normalize();
      shade.pivot.quaternion.setFromUnitVectors(shade.axis, direction);
      const bulb = this.group.worldToLocal(shade.bulb.getWorldPosition(this.point));
      p.head = { x: bulb.x, y: bulb.y, z: bulb.z };
      p.angle = lampConeAngle(box, p.head, p.target);
    }
    this.pose = p;
    this.light.position.set(p.head.x, p.head.y, p.head.z);
    this.light.target.position.set(p.target.x, p.target.y, p.target.z);
    this.light.angle = p.angle;
    const dist = this.light.position.distanceTo(this.light.target.position);
    this.power = LAMP_POWER * dist * dist;
    // 笠と腕は影に入れない（近い面より手前）
    this.light.shadow.camera.near = p.scale * 0.12;
    this.light.shadow.camera.far = dist * 3;
    this.light.shadow.camera.updateProjectionMatrix();
    this.light.shadow.needsUpdate = true;
  }

  setShadowSize(n: number) {
    const s = Math.min(2048, n);
    const sh = this.light.shadow;
    if (sh.mapSize.x === s) return;
    sh.mapSize.setScalar(s);
    sh.map?.dispose();
    (sh as { map: unknown }).map = null;
  }

  /** 毎フレーム。night：0 昼〜1 夜 */
  update(dt: number, night: number, mode: LampMode) {
    const want = lampWanted(mode, night, this.on);
    if (want && !this.on) this.onT = 0;
    this.on = want;
    this.onT += dt;
    const k = this.on ? lampFlicker(this.onT) : 0;
    this.level = k;
    this.light.intensity = this.power * k * this.brightness;
    // 影は点いている間だけ描き直す
    this.light.shadow.autoUpdate = k > 0;
    for (const m of this.bulbMats) m.emissiveIntensity = 0.15 + 6 * k;
  }

  get isOn() { return this.on; }
}

/** 模型が無い時の仮の形（メートル。模型の仕様と同じ向き・原点） */
function placeholder(): THREE.Object3D {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x2f4a3c, metalness: 0.6, roughness: 0.35 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc89a4a, metalness: 1, roughness: 0.3 });
  const bulb = new THREE.MeshStandardMaterial({ color: 0xfff2dc, emissive: LAMP_COLOR, emissiveIntensity: 0.15, name: 'bulb' });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, f: (m: THREE.Mesh) => void, parent: THREE.Object3D = g) => { const m = new THREE.Mesh(geo, mat); f(m); parent.add(m); };
  add(new THREE.CylinderGeometry(0.075, 0.085, 0.02, 32), brass, (m) => m.position.set(0, 0.01, 0));
  // 腕：台から斜め後ろへ上がり、前へ折れる
  const arm = (a: THREE.Vector3, b: THREE.Vector3) => add(new THREE.CylinderGeometry(0.006, 0.006, a.distanceTo(b), 12), brass, (m) => {
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  });
  const elbow = new THREE.Vector3(0, 0.34, -0.04);
  const shade = new THREE.Group();
  shade.name = 'shadePivot';
  shade.position.set(0, DEFAULT_BULB.up + 0.065, DEFAULT_BULB.forward);
  g.add(shade);
  arm(new THREE.Vector3(0, 0.02, 0), elbow);
  arm(elbow, shade.position);
  // 笠：下を向いた円すい。電球は笠の口の少し内側
  const shadeMaterial = metal.clone();
  shadeMaterial.side = THREE.DoubleSide;
  add(new THREE.ConeGeometry(0.075, 0.11, 32, 1, true), shadeMaterial, (m) => { m.position.y = -0.055; }, shade);
  add(new THREE.SphereGeometry(0.022, 16, 12), bulb, (m) => { m.position.y = -0.065; }, shade);
  const b = new THREE.Object3D();
  b.name = 'bulb';
  b.position.y = -0.065;
  shade.add(b);
  return g;
}
