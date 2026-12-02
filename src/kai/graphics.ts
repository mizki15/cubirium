/**
 * グラフィックの設定（リアル：高・中・低、トゥーン：高・低）。
 * 今の版の画質（src/main.ts の QUALITY）と描き方（ふつう・トゥーン・高・トゥーン・軽。仕様書 5.5・5.6）を 1 つにまとめたもの
 */
export type GraphicsId = 'realHigh' | 'realMid' | 'realLow' | 'toonHigh' | 'toonLow';

export interface GraphicsSpec {
  toon: boolean;
  /** トゥーン・軽：影の間引き・遠くの花をしまう・空のノイズを減らす */
  toonLite: boolean;
  maxPixelRatio: number;
  ao: boolean;
  dof: boolean;
  bloom: boolean;
  shadow: number;
  /** 地形のシェーダーを簡略にする（境界のなじませ・角丸・地面の質感なし） */
  lite: boolean;
  /** 場面を描く解像度 */
  sceneScale: number;
}

export const GRAPHICS: Record<GraphicsId, GraphicsSpec> = {
  realHigh: { toon: false, toonLite: false, maxPixelRatio: 2, ao: true, dof: true, bloom: true, shadow: 4096, lite: false, sceneScale: 1 },
  realMid: { toon: false, toonLite: false, maxPixelRatio: 1.25, ao: true, dof: true, bloom: true, shadow: 2048, lite: false, sceneScale: 1 },
  realLow: { toon: false, toonLite: false, maxPixelRatio: 1, ao: false, dof: false, bloom: false, shadow: 1024, lite: true, sceneScale: 1 },
  // トゥーンは AO・被写界深度・ブルームを使わない（今の版で切り替えた時と同じ）
  toonHigh: { toon: true, toonLite: false, maxPixelRatio: 2, ao: false, dof: false, bloom: false, shadow: 4096, lite: false, sceneScale: 1 },
  toonLow: { toon: true, toonLite: true, maxPixelRatio: 1.25, ao: false, dof: false, bloom: false, shadow: 1024, lite: false, sceneScale: 0.75 },
};

export const GRAPHICS_NAMES: Record<GraphicsId, string> = {
  realHigh: 'リアル：高', realMid: 'リアル：中', realLow: 'リアル：低', toonHigh: 'トゥーン：高', toonLow: 'トゥーン：低',
};

export const GRAPHICS_KEY = 'kai:graphics';

/** 初期値はトゥーン：高（WebGL2 やスマホなど軽くしたい端末はトゥーン：低） */
export const defaultGraphics = (light: boolean): GraphicsId => (light ? 'toonLow' : 'toonHigh');

export function loadGraphics(store: Storage, light: boolean): GraphicsId {
  const v = store.getItem(GRAPHICS_KEY);
  return v && v in GRAPHICS && Object.hasOwn(GRAPHICS, v) ? (v as GraphicsId) : defaultGraphics(light);
}
