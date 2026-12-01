/**
 * 箱庭・改の場面：描画・空・光・影・後処理・カメラ。
 * 組み立ては今の版の src/main.ts（85〜160 行あたり）を写したもの。描き方は「ふつう」だけで、切り替えは持たない
 */
import * as THREE from 'three/webgpu';
import { fog, rangeFogFactor, uniform } from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createPost } from '../render/post';
import { createDaylight, type Daylight } from '../render/daylight';
import { createShadowSystem, type ShadowSystem } from '../render/shadows';
import { SKY, createSkyNode } from '../render/sky';
import type { GraphicsSpec } from './graphics';

export interface KaiScene {
  renderer: THREE.WebGPURenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  daylight: Daylight;
  shadows: ShadowSystem;
  post: ReturnType<typeof createPost>;
  /** 箱庭の物を入れる入れ物（地形・木・建物・生き物） */
  garden: THREE.Group;
  /** 1 フレーム描く（カメラの減速・かすみ・ピントも合わせる） */
  render(dt: number): void;
  /** カメラを箱庭の中心 (cx, cz) と広さ extent に合わせて置き直す */
  frame(cx: number, cz: number, extent: number): void;
  /** カメラは動かさずに、引ける距離・遠くの見え方を広さ extent に合わせる（土地を広げた時） */
  setExtent(extent: number): void;
  /** グラフィックの設定を当てる（解像度・後処理・影・空。材質は TerrainView が持つ） */
  setGraphics(g: GraphicsSpec): void;
}

export async function createScene(app: HTMLElement): Promise<KaiScene> {
  const renderer = new THREE.WebGPURenderer({ antialias: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(Math.max(1, app.clientWidth), Math.max(1, app.clientHeight), false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  await renderer.init();
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  app.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const skies: { full?: ReturnType<typeof createSkyNode>; lite?: ReturnType<typeof createSkyNode> } = {};
  scene.backgroundNode = skies.full = createSkyNode();
  let spec: GraphicsSpec | null = null;
  const uFogNear = uniform(200), uFogFar = uniform(800);
  scene.fogNode = fog(SKY.horizon, rangeFogFactor(uFogNear, uFogFar).mul(0.55));

  // 低い FOV の透視投影：ミニチュアらしさと奥行き
  const camera = new THREE.PerspectiveCamera(28, 1, 0.3, 2000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minPolarAngle = THREE.MathUtils.degToRad(5);
  controls.maxPolarAngle = THREE.MathUtils.degToRad(100);
  controls.screenSpacePanning = true;
  controls.zoomToCursor = true;
  controls.minDistance = 3;

  const daylight = createDaylight(scene);
  const shadows = createShadowSystem(scene, daylight.sun);
  const post = createPost(renderer, scene, camera, { toon: () => spec?.toon ?? false, sceneScale: () => spec?.sceneScale ?? 1 });

  const garden = new THREE.Group();
  scene.add(garden);

  const fit = () => {
    const w = app.clientWidth, h = app.clientHeight;
    if (w === 0 || h === 0) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  new ResizeObserver(fit).observe(app);
  fit();

  let extentNow = 64;
  let focusSmoothed = -1;
  const setExtent = (extent: number) => {
    extentNow = extent;
    camera.far = Math.max(512, extent * 8);
    camera.updateProjectionMatrix();
    controls.maxDistance = extent * 3.2;
  };
  const frame = (cx: number, cz: number, extent: number) => {
    setExtent(extent);
    const r = extent * 2.3 * Math.max(1, 1.1 / camera.aspect);
    controls.target.set(cx, 10, cz);
    camera.position.set(cx + r * 0.62, r * 0.55, cz + r * 0.62);
  };

  const render = (dt: number) => {
    controls.update();
    const camDist = camera.position.distanceTo(controls.target);
    uFogNear.value = camDist * 0.9 + 10;
    uFogFar.value = camDist * 2.5 + extentNow * 1.5;
    // ピント：注視点までの距離へなめらかに
    // 速さ 12・f 値 22 は今の版の初期値（src/defaults.ts）
    focusSmoothed = focusSmoothed < 0 ? camDist : focusSmoothed + (camDist - focusSmoothed) * (1 - Math.exp(-dt * 12));
    post.uniforms.focus.value = focusSmoothed;
    post.uniforms.focal.value = focusSmoothed * 0.05 * 22;
    if (app.clientWidth > 0 && app.clientHeight > 0) post.pipeline.render();
  };

  const setGraphics = (g: GraphicsSpec) => {
    spec = g;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, g.maxPixelRatio));
    fit();
    post.effects.ao = g.ao; post.effects.dof = g.dof; post.effects.bloom = g.bloom;
    shadows.setMapSize(g.shadow);
    // トゥーン・低は影の描き直しを 4 フレームに 1 回（今の版のトゥーン・軽と同じ）
    shadows.schedule.interval = g.toonLite ? 4 : 1;
    scene.backgroundNode = g.toonLite ? (skies.lite ??= createSkyNode(true)) : (skies.full ??= createSkyNode());
    post.update(true);
  };

  return { renderer, scene, camera, controls, daylight, shadows, post, garden, render, frame, setExtent, setGraphics };
}
