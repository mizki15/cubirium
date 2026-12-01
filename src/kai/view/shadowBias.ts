/**
 * 影を受ける位置を、面の向き（日差しをかすめるほど大きく）と影の地図の 1 画素の大きさに合わせて浮かせる。
 * 今の版の材質（render/materials.ts）は一定の 0.06 だけ浮かせるので、日差しとほぼ平行な面（建物の正面・丘の側面）では
 * 影の地図の画素が引き伸ばされ、影のゆらぎ（シャドウアクネ）が斜めの縞になる。トゥーンは光を段に分けるので、特にくっきり出る。
 * 改で作る材質にだけ、この浮かせ方を上書きする（今の版のファイルは変えない）
 */
import * as THREE from 'three/webgpu';
import { dot, float, max, min, normalWorldGeometry, positionWorld, sqrt, uniform } from 'three/tsl';

/** どの面でも浮かせる量（今の版と同じくらい） */
const BASE = 0.05;
/** 1 画素の何倍浮かせるか：正面の分と、かすめる角度（tan）ごとの分 */
const PER_TEXEL = 1.5;
const PER_SLOPE = 1.5;
/** かすめる角度の上限（tan。これ以上は同じ） */
const MAX_SLOPE = 8;
/** 日差しの当たり方の下限（これより小さい面は、上限の角度とみなす） */
const MIN_NDL = MAX_SLOPE ** -1 / Math.sqrt(1 + MAX_SLOPE ** -2);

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
  (m as THREE.MeshStandardNodeMaterial).receivedShadowPositionNode = positionWorld.add(n.mul(off));
  m.needsUpdate = true;
}

/** 毎フレーム、太陽と影の範囲から合わせる */
export function updateShadowBias(sun: THREE.DirectionalLight, radius: number) {
  shadowTexel.value = (2 * radius) / sun.shadow.mapSize.x;
  sunDirection.value.copy(sun.position).sub(sun.target.position).normalize();
}
