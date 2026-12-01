/**
 * ブロックと建物に、うっすらランダムな凹凸（バンプ）を足して、少し立体感を出す。
 * 面ごとの小さなかたまり（cell）ごとにランダムに傾け、なめらかなノイズも少し重ねる。
 * 法線の、面に沿う向きの成分だけを足すので、面の向き（トゥーンの光の段）は大きく変わらない。
 * トゥーンは光を段に分けるので、法線は傾けず（段の境目をまたいでまだらになる）、傾けた向きと日差しの向きから明るさだけを少し変える。
 * 今の版の材質（render/materials.ts）は変えず、改で作った材質の法線にだけ足す（地形の角丸などはそのまま残る）
 */
import * as THREE from 'three/webgpu';
import { sunDirection } from './shadowBias';
import { cameraPosition, cameraViewMatrix, dot, float, floor, length, mx_cell_noise_float, mx_noise_vec3, normalView, normalWorldGeometry, normalize, positionWorld, smoothstep, vec3, vec4 } from 'three/tsl';

/** 材質ごとの凹凸の細かさ（かたまりの大きさ）と強さ */
export const BUMP = {
  terrain: { cell: 1, strength: 0.14 },
  detail: { cell: 0.25, strength: 0.12 },
  building: { cell: 0.25, strength: 0.1 },
} as const;

/** 凹凸を弱め始める距離・消える距離（遠くでは細かい明るさの違いがざらつきに見えるので） */
const FADE_NEAR = 25;
const FADE_FAR = 110;

/** トゥーンで、傾けた向きと日差しの向きから明るさを変える強さ（段に分けた光では、法線の傾きが見えにくいので） */
const TOON_SHADE = 1.0;

export function addSurfaceBump(m: THREE.Material, kind: keyof typeof BUMP, toon = false) {
  const { cell, strength } = BUMP[kind];
  const n = normalWorldGeometry;
  // 面の少し内側で、かたまりの番号を決める（面の上で同じかたまりはずっと同じ傾き）
  const c = floor(positionWorld.sub(n.mul(0.01)).div(cell));
  const rnd = vec3(mx_cell_noise_float(c), mx_cell_noise_float(c.add(17.31)), mx_cell_noise_float(c.add(41.77))).sub(0.5).mul(2);
  const smooth = mx_noise_vec3(positionWorld.mul(1.3));
  const fade = float(1).sub(smoothstep(FADE_NEAR, FADE_FAR, length(positionWorld.sub(cameraPosition))));
  const p = rnd.mul(0.65).add(smooth.mul(0.35)).mul(strength).mul(fade);
  // 面に沿う成分だけ（法線の向きの成分を除く）
  const t = p.sub(n.mul(dot(p, n)));
  const tView = cameraViewMatrix.mul(vec4(t, 0)).xyz;
  const mat = m as THREE.MeshStandardNodeMaterial;
  // トゥーンでは面の向きを傾けない：光の段の境目（当たり方 0.05）をブロックごとにまたいで、
  // 日差しをかすめる面（昼の側面など）が白と黒のまだらになるため。明るさだけを少し変える
  if (!toon) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const base: any = mat.normalNode ?? normalView;
    mat.normalNode = normalize(base.add(tView));
  }
  if (toon && mat.colorNode) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const color: any = mat.colorNode;
    mat.colorNode = color.mul(dot(t, sunDirection).mul(TOON_SHADE).add(1));
  }
  m.needsUpdate = true;
}
