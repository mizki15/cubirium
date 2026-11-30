/**
 * 箱庭・改の入口（設計：docs/superpowers/specs/2026-12-01-kai-design.md）
 */
import './style.css';
import * as THREE from 'three/webgpu';
import { createScene } from './scene';
import { TerrainView } from './view/terrainView';
import { DEFAULT_PARAMS, type Placement } from '../world/terrain';
import { FRAME, PLOT, START_PLOT, plotRect } from '../world/plots';
import type { InitResult } from '../world/plotBuild';
import { U, windowGlowAt } from '../render/materials';
import { WEATHER_PARAMS } from '../weather';
import { SEASON_COLORS } from '../calendar';

const toPlacements = (arrs: Float32Array[]): Placement[] => {
  const out: Placement[] = [];
  arrs.forEach((a, variant) => { for (let i = 0; i < a.length; i += 5) out.push({ variant, x: a[i], y: a[i + 1], z: a[i + 2], rot: a[i + 3], scale: a[i + 4] }); });
  return out;
};

async function start() {
  const app = document.getElementById('app')!;
  const s = await createScene(app);
  const view = new TerrainView();
  s.garden.add(view.group);

  const worker = new Worker(new URL('../world/worker.ts', import.meta.url), { type: 'module' });
  const seed = 12345;
  worker.onmessage = (ev: MessageEvent<InitResult>) => {
    const r = ev.data;
    if (r.type !== 'init') return;
    view.setModels(r.models);
    view.setTerrain(r.world, r.chunks);
    view.setDecor(r.world.size, r.placements.flatMap((p) => toPlacements(p.trees)), r.placements.flatMap((p) => toPlacements(p.flowers)));
    const pr = plotRect(START_PLOT);
    s.frame((pr.x0 + pr.x1) / 2 - FRAME / 2, (pr.z0 + pr.z1) / 2 - FRAME / 2, PLOT);
  };
  worker.postMessage({ type: 'init', gen: 1, height: 64, seed, detail: 4, params: DEFAULT_PARAMS, plots: 1 << START_PLOT });

  // 仮：昼 12 時・春（Task 6 で時刻と季節に置き換える）
  const hour = 12, season = 0;
  const focus = new THREE.Vector3();
  const timer = new THREE.Timer();
  s.renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(0.1, timer.getDelta());
    U.now.value = timer.getElapsed();
    focus.copy(s.controls.target);
    s.daylight.apply(hour, focus, 80, WEATHER_PARAMS.clear);
    U.windowGlow.value = windowGlowAt(hour);
    U.grassColor.value.setHex(SEASON_COLORS[season].grass);
    U.leafColor.value.setHex(SEASON_COLORS[season].leaf);
    s.shadows.update();
    s.render(dt);
  });
}

start().catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<p style="position:fixed;top:16px;left:16px;background:#fff;padding:12px">うまく始められませんでした：${String(e)}</p>`);
});
