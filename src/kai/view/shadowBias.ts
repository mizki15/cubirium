/**
 * 影を受ける位置を、面の向き（日差しをかすめるほど大きく）と影の地図の 1 画素の大きさに合わせて浮かせる。
 * 今の版の材質（render/materials.ts）は一定の 0.06 だけ浮かせるので、日差しとほぼ平行な面（建物の正面・丘の側面）では
 * 影の地図の画素が引き伸ばされ、影のゆらぎ（シャドウアクネ）が斜めの縞になる。トゥーンは光を段に分けるので、特にくっきり出る。
 * 改で作る材質にだけ、この浮かせ方を上書きする（今の版のファイルは変えない）
 */
import * as THREE from 'three/webgpu';
import { dot, float, max, min, normalWorldGeometry, positionWorld, smoothstep, sqrt, uniform } from 'three/tsl';

/** どの面でも浮かせる量（今の版と同じくらい） */
const BASE = 0.05;
/** 1 画素の何倍浮かせるか：正面の分と、かすめる角度（tan）ごとの分 */
const PER_TEXEL = 1.5;
const PER_SLOPE = 1.5;
/** かすめる角度の上限（tan。これ以上は同じ） */
const MAX_SLOPE = 8;
/** 日差しの当たり方の下限（これより小さい面は、上限の角度とみなす） */
const MIN_NDL = MAX_SLOPE ** -1 / Math.sqrt(1 + MAX_SLOPE ** -2);

/**
 * 日差しをかすめる面（当たり方 PUSH_FROM 未満）は、影を受ける位置を太陽の方へ PUSH ブロックまでずらす。
 * となりの段や建物の飾りが落とす細長い影（かすめる面に斜めの三角形がたくさん並び、まだらに見える）を出さないため。
 * 離れた木や建物の影は残る
 */
const PUSH = 2.5;
const PUSH_FROM = 0.5;
const PUSH_FULL = 0.15;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 太陽の方へずらす量（ブロック）。ndl：面の向きと日差しの向きの内積 */
export function lightPush(ndl: number): number {
  return PUSH * smooth(PUSH_FROM, PUSH_FULL, ndl);
}

/** 浮かせる量（ワールドの長さ）。ndl：面の向きと日差しの向きの内積、texel：影の地図の 1 画素の大きさ */
export function shadowOffset(ndl: number, texel: number): number {
  const n = Math.max(ndl, MIN_NDL);
  const slope = Math.min(Math.sqrt(1 - n * n) / n, MAX_SLOPE);
  return BASE + texel * (PER_TEXEL + slope * PER_SLOPE);
}

/** 影の地図の 1 画素の大きさ（毎フレーム、影の範囲と地図の大きさから合わせる） */
export const shadowTexel = uniform(0.03);
/** 日差しの向き（面から太陽の方へ。毎フレーム合わせる） */
export const sunDirection = uniform(new THREE.Vector3(0, 1, 0));

/** 材質の影を受ける位置を、上の浮かせ方に差し替える */
export function useSlopeShadowOffset(m: THREE.Material) {
  const n = normalWorldGeometry;
  const ndl = max(dot(n, sunDirection), float(MIN_NDL));
  const slope = min(sqrt(float(1).sub(ndl.mul(ndl))).div(ndl), float(MAX_SLOPE));
  const off = float(BASE).add(shadowTexel.mul(float(PER_TEXEL).add(slope.mul(PER_SLOPE))));
  const push = float(1).sub(smoothstep(float(PUSH_FULL), float(PUSH_FROM), dot(n, sunDirection))).mul(PUSH);
  (m as THREE.MeshStandardNodeMaterial).receivedShadowPositionNode = positionWorld.add(n.mul(off)).add(sunDirection.mul(push));
  m.needsUpdate = true;
}

/** 毎フレーム、太陽と影の範囲から合わせる */
export function updateShadowBias(sun: THREE.DirectionalLight, radius: number) {
  shadowTexel.value = (2 * radius) / sun.shadow.mapSize.x;
  sunDirection.value.copy(sun.position).sub(sun.target.position).normalize();
}
