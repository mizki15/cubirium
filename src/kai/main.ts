/**
 * 箱庭・改の入口（設計：docs/superpowers/specs/2026-12-01-kai-design.md）
 */
import './style.css';
import * as THREE from 'three/webgpu';
import { createScene } from './scene';
import { TerrainView } from './view/terrainView';
import { FRAME, PLOT, START_PLOT, plotRect } from '../world/plots';
import type { BuildRequest, BuildResult } from './terrain/worker';
import { History, newGarden, type GardenState } from './state';
import { loadGarden, saveGarden } from './save';
import { U, windowGlowAt } from '../render/materials';
import { WEATHER_PARAMS } from '../weather';
import { SEASON_COLORS } from '../calendar';

async function start() {
  const app = document.getElementById('app')!;
  const s = await createScene(app);
  const view = new TerrainView();
  s.garden.add(view.group);

  const worker = new Worker(new URL('./terrain/worker.ts', import.meta.url), { type: 'module' });
  const history = new History(loadGarden() ?? newGarden(Math.floor(Math.random() * 2 ** 31)));
  let gen = 0;
  let framed = false;
  worker.onmessage = (ev: MessageEvent<BuildResult>) => {
    const r = ev.data;
    if (r.type !== 'built' || r.gen !== gen) return; // 古い依頼の返事は捨てる
    if (r.models) view.setModels(r.models);
    view.setTerrain(r.world, r.chunks);
    view.setDecor(r.world.size, r.trees, r.flowers);
    if (!framed) {
      framed = true;
      const pr = plotRect(START_PLOT);
      s.frame((pr.x0 + pr.x1) / 2 - FRAME / 2, (pr.z0 + pr.z1) / 2 - FRAME / 2, PLOT);
    }
  };
  // 地形を作り直すのは、種と形が変わった時だけ
  let builtKey = '';
  const rebuild = (g: GardenState) => {
    const key = JSON.stringify([g.seed, g.shapes]);
    if (key === builtKey) return;
    builtKey = key;
    worker.postMessage({ type: 'build', gen: ++gen, seed: g.seed, shapes: g.shapes } satisfies BuildRequest);
  };
  // 変更から 1 秒まとめて保存する
  let saveTimer = 0;
  const changed = () => {
    rebuild(history.current);
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => saveGarden(history.current), 1000);
  };
  rebuild(history.current);
  // 仮：丘を足すボタン（Task 7 で棚に置き換える）
  const tmp = document.createElement('button');
  tmp.textContent = '仮：丘を足す';
  tmp.style.cssText = 'position:fixed;top:12px;left:12px';
  tmp.onclick = () => {
    const pr = plotRect(START_PLOT), g = history.current;
    history.push({ ...g, shapes: [...g.shapes, { id: `h${Date.now()}`, kind: 'hill', size: 'l', rot: 0, x: pr.x0 + 16 + Math.floor(Math.random() * 32), z: pr.z0 + 16 + Math.floor(Math.random() * 32) }] });
    changed();
  };
  document.getElementById('ui')!.append(tmp);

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
