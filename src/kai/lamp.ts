/**
 * デスクランプ：机の上、ガラスの外から夜の箱庭を照らす電気スタンド（見た目だけ。中の時刻と生き物は変えない）。
 * ここは計算だけ（点け消し・またたき・置き場所）。形と光は view/deskLamp.ts
 */
import { BOARD_THICK, type CaseBox } from './view/glassCase';
import { deskRect } from './clutter';

export type LampMode = 'auto' | 'on' | 'off';
export const LAMP_MODES: LampMode[] = ['auto', 'on', 'off'];
export const LAMP_MODE_NAMES: Record<LampMode, string> = { auto: '自動（夜に点く）', on: '常に点ける', off: '消す' };
export const LAMP_KEY = 'kai:lamp';

export function loadLampMode(store: Storage): LampMode {
  const v = store.getItem(LAMP_KEY);
  return v !== null && (LAMP_MODES as string[]).includes(v) ? (v as LampMode) : 'auto';
}

/** 自動で点く・消える夜の度合い（間は前のまま。明け方・夕方にちらつかないように） */
const ON_AT = 0.6, OFF_AT = 0.4;

/** 点いているべきか。night：0 昼〜1 夜、wasOn：今点いているか */
export function lampWanted(mode: LampMode, night: number, wasOn: boolean): boolean {
  if (mode !== 'auto') return mode === 'on';
  if (night >= ON_AT) return true;
  if (night <= OFF_AT) return false;
  return wasOn;
}

/** 点いてからの秒数 t の明るさ（0〜1）。蛍光灯ほどではない、少しのまたたき */
const FLICKER: [number, number][] = [[0, 0], [0.04, 0.9], [0.09, 0.15], [0.14, 1], [0.22, 0.45], [0.3, 1]];
export const FLICKER_S = FLICKER[FLICKER.length - 1][0];

export function lampFlicker(t: number): number {
  if (t < 0) return 0;
  if (t >= FLICKER_S) return 1;
  for (let i = 1; i < FLICKER.length; i++) {
    const [t1, v1] = FLICKER[i];
    if (t <= t1) {
      const [t0, v0] = FLICKER[i - 1];
      return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
    }
  }
  return 1;
}

/**
 * 模型の電球の位置（模型の単位はメートル。台の底の真ん中が原点、+Y が上、腕は +Z の向きへ伸びる）。
 * 模型に bulb の点があれば、そちらを使う
 */
export interface Bulb { up: number; forward: number }
export const DEFAULT_BULB: Bulb = { up: 0.4, forward: 0.26 };

type V = { x: number; y: number; z: number };
export interface LampPose {
  /** 台の底の真ん中（机の上） */
  base: V;
  /** 腕の向き（Y まわりの回転。模型の +Z を箱庭の真ん中へ向ける） */
  yaw: number;
  /** 模型の 1 メートルを何ブロックにするか */
  scale: number;
  /** 電球（光の出どころ）と、照らす先 */
  head: V;
  target: V;
  /** 光の円すいの半分の角度（ケースの床の四隅が入る） */
  angle: number;
}

/** ランプの台の置き場所を、机の上・ケースの外に収める（ケースに重なれば、いちばん近い外側へ押し出す） */
export function lampBaseAt(b: CaseBox, gap: number, p: { x: number; z: number }): { x: number; z: number } {
  const d = deskRect(b), m = gap;
  let x = Math.min(d.x1 - m, Math.max(d.x0 + m, p.x));
  let z = Math.min(d.z1 - m, Math.max(d.z0 + m, p.z));
  const ex0 = b.x0 - gap, ex1 = b.x1 + gap, ez0 = b.z0 - gap, ez1 = b.z1 + gap;
  if (x > ex0 && x < ex1 && z > ez0 && z < ez1) {
    const push = [[x - ex0, 0], [ex1 - x, 1], [z - ez0, 2], [ez1 - z, 3]].sort((a, c) => a[0] - c[0])[0][1];
    if (push === 0) x = ex0; else if (push === 1) x = ex1; else if (push === 2) z = ez0; else z = ez1;
  }
  return { x, z };
}

/** at の所（無ければケースの外の奥の角。カメラの初期位置の反対側）に置き、いつも箱庭の真ん中を向く。大きさはケースに合わせる */
export function lampPose(b: CaseBox, bulb: Bulb = DEFAULT_BULB, at?: { x: number; z: number }): LampPose {
  const w = Math.max(b.x1 - b.x0, b.z1 - b.z0);
  const deskY = -BOARD_THICK;
  // 笠がケースの天井より上に来る高さ・広い箱庭でも全体に光が届く高さ
  const scale = Math.max(((b.y1 - deskY) * 1.25) / bulb.up, (w * 0.45) / bulb.up);
  const gap = scale * 0.12;
  const xz = at ? lampBaseAt(b, gap, at) : { x: b.x0 - gap, z: b.z0 - gap };
  const base = { x: xz.x, y: deskY, z: xz.z };
  const target = { x: (b.x0 + b.x1) / 2, y: 0, z: (b.z0 + b.z1) / 2 };
  const yaw = Math.atan2(target.x - base.x, target.z - base.z);
  const head = {
    x: base.x + Math.sin(yaw) * bulb.forward * scale,
    y: deskY + bulb.up * scale,
    z: base.z + Math.cos(yaw) * bulb.forward * scale,
  };
  return { base, yaw, scale, head, target, angle: lampConeAngle(b, head, target) };
}

/** 光がケースの床の四隅まで届く角度。笠を傾けて電球が動いた時も使う。 */
export function lampConeAngle(b: CaseBox, head: V, target: V): number {
  const dir = unit(sub(target, head));
  let angle = 0;
  for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) {
    const c = unit(sub({ x, y: 0, z }, head));
    angle = Math.max(angle, Math.acos(Math.min(1, dir.x * c.x + dir.y * c.y + dir.z * c.z)));
  }
  return Math.min(1.45, angle + 0.08);
}

const sub = (a: V, b: V): V => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const unit = (a: V): V => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
