/**
 * 机の上の小物（マグカップ・本・ノート・鉛筆・多肉植物・付箋・はさみ・眼鏡・ニキシー管時計）を、ケースのまわりに乱雑に置く。
 * 置き方は種から決まり、毎回同じ（開くたびに散らかり方が変わらない）。ケース・ランプの台・ほかの小物・机のふちとは重ならない。
 * 形は public/models/desk_<id>.glb（仕様は docs/codex/desk-clutter-models.md）。届くまでは仮の形（view/clutterView.ts）
 */
import { BOARD_LIP_TOTAL, type CaseBox } from './view/glassCase';

/** 机の、ケースのまわりの余白（ブロック）。左右と、手前・奥 */
export const DESK_MARGIN_X = 140;
export const DESK_MARGIN_Z = 84;

/** 机の天板の範囲（場面の座標） */
export function deskRect(b: CaseBox) {
  return { x0: b.x0 - DESK_MARGIN_X, x1: b.x1 + DESK_MARGIN_X, z0: b.z0 - DESK_MARGIN_Z, z1: b.z1 + DESK_MARGIN_Z };
}

/** 小物：id（模型のファイル名 desk_<id>.glb）、上から見た大きさの半径（メートル） */
export interface ClutterDef { id: string; name: string; radius: number }
export const CLUTTER: ClutterDef[] = [
  { id: 'mug', name: 'マグカップ', radius: 0.065 },
  { id: 'books', name: '積んだ本', radius: 0.16 },
  { id: 'notebook', name: '開いたノート', radius: 0.19 },
  { id: 'pencils', name: '鉛筆', radius: 0.1 },
  { id: 'succulent', name: '多肉植物の鉢', radius: 0.06 },
  { id: 'sticky_notes', name: '付箋', radius: 0.055 },
  { id: 'scissors', name: 'はさみ', radius: 0.095 },
  { id: 'glasses', name: '眼鏡', radius: 0.08 },
  // ニキシー管時計は模型ファイルではなく、view/nixie.ts で作る
  { id: 'nixie', name: 'ニキシー管時計', radius: 0.12 },
];

export interface ClutterPlace { id: string; x: number; z: number; yaw: number }

/** 種から決まる乱数（mulberry32） */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** ケースのふちから離す距離（ブロック）：近すぎず、遠すぎない帯に散らかす */
const NEAR = 4, FAR = 75;

/**
 * 小物の置き場所。scale：模型の 1 メートルを何ブロックにするか（ランプと同じ）、lampBase：ランプの台の真ん中
 */
export function clutterLayout(b: CaseBox, scale: number, lampBase: { x: number; z: number }, seed = 20261202): ClutterPlace[] {
  const rand = rng(seed);
  const desk = deskRect(b);
  const L = BOARD_LIP_TOTAL;
  const cx0 = b.x0 - L, cx1 = b.x1 + L, cz0 = b.z0 - L, cz1 = b.z1 + L;
  const lampR = 0.12 * scale;
  const out: (ClutterPlace & { r: number })[] = [];
  // 大きい物から置く（あとの小さい物はすき間に入る）
  const order = [...CLUTTER].sort((p, q) => q.radius - p.radius);
  for (const def of order) {
    const r = def.radius * scale;
    for (let tries = 0; tries < 400; tries++) {
      // ケースのまわりの帯から 1 点（4 つの辺のどれかの外側）
      const side = Math.floor(rand() * 4), along = rand(), dist = NEAR + r + rand() * (FAR - NEAR);
      let x: number, z: number;
      if (side === 0) { x = cx0 - dist; z = cz0 + (cz1 - cz0) * along * 1.6 - (cz1 - cz0) * 0.3; }
      else if (side === 1) { x = cx1 + dist; z = cz0 + (cz1 - cz0) * along * 1.6 - (cz1 - cz0) * 0.3; }
      else if (side === 2) { z = cz0 - dist; x = cx0 + (cx1 - cx0) * along * 1.6 - (cx1 - cx0) * 0.3; }
      else { z = cz1 + dist; x = cx0 + (cx1 - cx0) * along * 1.6 - (cx1 - cx0) * 0.3; }
      if (x - r < desk.x0 + 2 || x + r > desk.x1 - 2 || z - r < desk.z0 + 2 || z + r > desk.z1 - 2) continue;
      if (x + r > cx0 && x - r < cx1 && z + r > cz0 && z - r < cz1) continue;
      if (Math.hypot(x - lampBase.x, z - lampBase.z) <= r + lampR) continue;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r)) continue;
      out.push({ id: def.id, x, z, yaw: rand() * Math.PI * 2, r });
      break;
    }
  }
  return out.map(({ r: _r, ...p }) => p);
}
