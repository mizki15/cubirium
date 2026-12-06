/**
 * 箱庭・改の入口（設計：docs/superpowers/specs/2026-12-01-kai-design.md）
 */
import * as THREE from 'three/webgpu';
import { createScene } from './scene';
import { TerrainView } from './view/terrainView';
import { ALL_PLOTS, FRAME, PLOT, START_PLOT, boundsOf, plotRect } from '../world/plots';
import type { WorldData } from '../world/terrain';
import type { BuildRequest, BuildResult } from './terrain/worker';
import { History, newGarden, type GardenState, type PlacedBuilding } from './state';
import { loadGarden, saveGarden, saveShelf } from './save';
import { cubiriumFileName, mergeShelf, parseCubirium, toCubirium } from './cubiriumFile';
import { U } from '../render/materials';
import { advance } from './clock';
import { applyLook } from './look';
import { Shelf } from './ui/shelf';
import { ClockDial } from './ui/clockDial';
import { ControlsGuide } from './ui/controlsGuide';
import { Effects } from '../render/effects';
import { buildingDoneFx, fxScaleFor, gardenFx, scaleBurst } from './gardenFx';
import { footprintOf } from './buildings';
import { Ghost } from './ui/ghost';
import { Interact } from './ui/interact';
import { createModeSwitch } from './ui/modes';
import { Photo } from './ui/photo';
import { loadLampAt, setupLampDrag } from './lampDrag';
import { AnimalGrab } from './life/grab';
import { shapePlaceable, shapeTool } from './placeShapes';
import { clearTool, occupied, plantOneTool, plantPlaceable, plantTool } from './brush';
import { pathEraseTool, pathPlaceable, pathTool } from './paths';
import { ShelfStore } from './shelfStore';
import { BuildingView } from './view/buildingView';
import { BuildingPreview } from './view/buildingPreview';
import { ConfirmPlace } from './ui/confirmPlace';
import { buildingColsOf, buildingFit, buildingFlats, buildingPlaceable, buildingTool, placeBuilding, placeReason } from './placeBuildings';
import { blockTool, levelTool, waterTool } from './level';
import type { Flat } from './terrain/shapes';
import { AiPanel } from './ui/aiPanel';
import { LifeManager } from './life/manager';
import { Fireflies } from '../creatures/fireflies';
import { SKY } from '../render/sky';
import type { Placement } from '../world/terrain';
import { GRAPHICS, GRAPHICS_KEY, loadGraphics, type GraphicsId } from './graphics';
import { Menus } from './ui/menus';
import { setupCameraInput } from './cameraInput';
import { Collection } from './ui/collection';
import { LandPlus } from './view/landPlus';
import { SiteSelector } from './ui/siteSelect';
import { sitePrompt } from './site';
import { afterPaint, type Loading } from './ui/loading';
import { GlassCase, caseBox, type CaseBox } from './view/glassCase';
import { baseHeight, buildingBase } from './buildings';
import { DebugPanel } from './ui/debug';
import { DeskLamp } from './view/deskLamp';
import { DeskClutter } from './view/clutterView';
import { LAMP_KEY, loadLampMode, type LampMode } from './settings';

export async function start(loading: Loading, action: 'continue' | 'new') {
  const app = document.getElementById('app')!;
  const ui = document.getElementById('ui')!;
  loading.preparingGraphics();
  const s = await createScene(app);
  const onDeviceLost = s.renderer.onDeviceLost.bind(s.renderer);
  s.renderer.onDeviceLost = (info) => {
    onDeviceLost(info);
    if (!loading.done) loading.fail('グラフィック処理が中断されました。');
  };
  loading.gpuReady();
  await afterPaint();
  const view = new TerrainView();
  s.garden.add(view.group);

  const shelfStore = new ShelfStore();
  const saved = action === 'new' ? newGarden(Math.floor(Math.random() * 2 ** 31)) : loadGarden();
  const history = new History(saved ?? newGarden(Math.floor(Math.random() * 2 ** 31)));
  if (action === 'new') saveGarden(history.current);
  let world: WorldData | null = null;
  /** 地形のワーカーが作った木と花（生き物のすみかに使う） */
  let genDecor: { trees: Placement[]; flowers: Placement[] } = { trees: [], flowers: [] };
  /** 地形が作り直された時（建物・道・生き物の高さを合わせる） */
  const onWorld: ((w: WorldData) => void)[] = [];
  /** 状態が変わった時（置いた物の見た目を合わせる） */
  const onGarden: ((g: GardenState) => void)[] = [];

  const worker = new Worker(new URL('./terrain/worker.ts', import.meta.url), { type: 'module' });
  const workerError = () => { if (!loading.done) loading.fail('箱庭の地形を作れませんでした。'); };
  worker.addEventListener('error', workerError);
  worker.addEventListener('messageerror', workerError);
  let gen = 0;
  let readyToDraw = false;
  /** 作り直しの具合（デバッグ画面に出す） */
  const terrainStats = { ms: 0, chunks: 0, builds: 0 };
  // 作り直しは 1 つずつ。作っている間に来た依頼は最後の 1 つだけ待たせ、返事が来たらすぐ送る
  // （なぞっている間も、返事が届くたびに地形が変わって見える。ワーカーは前の返事からの差分の区画だけ送るので、返事は全部使う）
  let inFlight = false;
  let queued: BuildRequest | null = null;
  const send = (req: BuildRequest) => {
    if (inFlight) { queued = req; return; }
    inFlight = true;
    worker.postMessage(req);
  };
  const nextBuild = () => {
    inFlight = false;
    if (queued) { const q = queued; queued = null; send(q); }
  };
  const applyTerrain = (r: BuildResult) => {
    if (r.models) view.setModels(r.models);
    world = r.world;
    genDecor = { trees: r.trees, flowers: r.flowers };
    decorCols = new Set([...r.trees, ...r.flowers].map((p) => Math.floor(p.x) + Math.floor(p.z) * FRAME));
    terrainStats.ms = r.ms; terrainStats.chunks = r.chunks.length; terrainStats.builds++;
    view.setTerrain(r.world, r.chunks, r.all);
    view.setDecor(r.world.size, r.trees, r.flowers);
    for (const f of onWorld) f(r.world);
    for (const f of onGarden) f(history.current);
    interact.refreshGhost();
    const gb = boundsOf(history.current.plots);
    s.setExtent(Math.max(PLOT, gb.w, gb.d));
  };
  const prepareFirstFrame = async (r: BuildResult) => {
    loading.terrainReady();
    await afterPaint();
    if (loading.failed) return;
    const pr = plotRect(START_PLOT);
    s.frame((pr.x0 + pr.x1) / 2 - FRAME / 2, (pr.z0 + pr.z1) / 2 - FRAME / 2, PLOT);
    applyTerrain(r);
    s.controls.update();
    glass.update(s.camera);
    view.showFlowers(history.current.time.season !== 3);
    applyLook(history.current.time, s);
    loading.preparingView();
    await afterPaint();
    if (loading.failed) return;
    // 初描画で一斉にコンパイルするとブラウザの入力とアニメーションが止まる。
    // 実際の描画パスを準備する間は描き始めず、three.js に処理を分割させる。
    await s.post.compileScene();
    loading.drawing();
    await afterPaint();
    if (loading.failed) return;
    readyToDraw = true;
    nextBuild();
  };
  worker.onmessage = ({ data: r }: MessageEvent<BuildResult>) => {
    if (r.type !== 'built' || loading.failed) return;
    if (!world) {
      void prepareFirstFrame(r).catch((e) => {
        console.error(e);
        loading.fail('最初の景色を準備できませんでした。');
      });
      return;
    }
    nextBuild();
    applyTerrain(r);
  };
  /** 今、生成の木と花がある列（伐採に使う） */
  let decorCols = new Set<number>();
  // 地形を作り直すのは、種と形・ならす列・区画・伐採が変わった時だけ
  let builtKey = '';
  const rebuild = (g: GardenState) => {
    // 森・花畑がある時だけ、建物の足元と道（木や花を生やさない列）も作り直しの材料になる
    const plantShapes = g.shapes.some((sh) => sh.kind === 'forest' || sh.kind === 'flowerField');
    const blocked = plantShapes ? [...new Set([...buildingColsOf(g, shelfStore), ...g.paths.flatMap((p) => p.cols)])].sort((a, b) => a - b) : [];
    // ならす列：整地のなぞり → 建物の足元（建物が後なので、整地より建物の足元が勝つ）
    const flats: Flat[] = [...g.levels.map((l) => ({ cols: l.cols, h: l.h })), ...buildingFlats(g, shelfStore)];
    const key = JSON.stringify([g.seed, g.shapes, blocked, flats, g.plots, g.cleared]);
    if (key === builtKey) return false;
    builtKey = key;
    send({ type: 'build', gen: ++gen, seed: g.seed, shapes: g.shapes, blocked, flats, plots: g.plots, cleared: g.cleared });
    return true;
  };
  // 変更から 1 秒まとめて保存する
  let saveTimer = 0;
  // 建てた・片付けた・伐採した時などの粒（今の版のエフェクト。docs/エフェクト一覧.md）
  const effects = new Effects(`${import.meta.env.BASE_URL}fx/atlas.webp`);
  effects.fx.half = FRAME / 2;
  s.scene.add(effects.fx.object);
  {
    // 遠くから眺める箱庭に合わせて、粒を大きくする（今の版の Effects はそのまま使う）
    const burst = effects.fx.burst.bind(effects.fx);
    effects.fx.burst = (b) => burst(scaleBurst(b, fxScaleFor(s.camera.position.distanceTo(s.controls.target))));
  }
  let fxPrev = history.current;
  const fxDeps = () => {
    const w = world;
    return {
      top: (x: number, z: number) => (w && x >= 0 && z >= 0 && x < w.size && z < w.size ? w.heights[x + z * w.size] : 0),
      buildingCols: (b: PlacedBuilding) => { const d = shelfStore.design(b.designId); return d ? footprintOf(d, b.x, b.z, b.rot) : []; },
    };
  };
  const changed = () => {
    const g = history.current;
    for (const e of gardenFx(fxPrev, g, fxDeps())) effects.play(e);
    fxPrev = g;
    // 地形が変わらない変更は、すぐ見た目に反映する（変わる時は作り直しの返事で）
    if (!rebuild(g)) for (const f of onGarden) f(g);
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => saveGarden(history.current), 1000);
  };
  rebuild(history.current);

  // 置いた物の見た目：植物と道は地面の高さに合わせる
  onGarden.push((g) => {
    if (!world) return;
    view.setPlants(world.size, world.heights, g.plants);
    view.setPaths(world.size, world.heights, g.paths);
  });
  // 建物
  const buildingView = new BuildingView(view.buildingMat);
  view.onMaterials = () => buildingView.setMaterial(view.buildingMat);
  s.garden.add(buildingView.group);
  const buildingCols = (g: GardenState) => buildingColsOf(g, shelfStore);
  // 組み上がった時に、完成の紙吹雪
  buildingView.onComplete = (id) => {
    const b = history.current.buildings.find((x) => x.id === id);
    if (b) effects.play(buildingDoneFx(b, fxDeps()));
  };
  onGarden.push((g) => { if (world) buildingView.sync(g.buildings, (id) => shelfStore.design(id), world, Date.now()); });

  // ホイール・ピンチで寄る（カーソルの下へいつも同じ割合で）、トラックパッドの二本指・ホイールの押し込みで平行移動
  setupCameraInput(s, () => [view.group, buildingView.group, s.room.desk]);

  // 箱庭のガラスの側面と真鍮の底板・机（開いた区画・いちばん高い地面と建物に合わせる）
  const glass = new GlassCase();
  s.scene.add(glass.group);
  // 机の上のデスクランプ（夜に箱庭を照らす。点け消しは設定で選ぶ）
  const lamp = new DeskLamp();
  // 右ボタンでつかんで机の上を動かせる（置いた所は覚えておく。いつも箱庭を向く）
  lamp.moveTo(loadLampAt(localStorage));
  setupLampDrag(s, lamp, localStorage, () => !menus.open, () => {
    // 今点いていれば消す、消えていれば点ける（設定の「自動」は、設定の画面で戻せる）
    lampMode = lampMode === 'on' ? 'off' : lampMode === 'off' ? 'on' : lamp.level > 0.05 ? 'off' : 'on';
    localStorage.setItem(LAMP_KEY, lampMode);
  });
  s.scene.add(lamp.group);
  let lampMode: LampMode = loadLampMode(localStorage);
  // 机の上の小物（ケースのまわりに乱雑に。大きさはランプと同じ縮尺）
  let clutter: DeskClutter | null = null;
  onGarden.push((g) => {
    if (!world) return;
    let top = 0;
    for (const b of g.buildings) { const d = shelfStore.design(b.designId); if (d) top = Math.max(top, buildingBase(b, d, world.heights) + d.bounds.max[1]); }
    const box = caseBox(g.plots, world.heights, top);
    glass.set(box);
    s.room.fit(box);
    lamp.fit(box);
    caseNow = box;
  });
  let caseNow: CaseBox | null = null;

  // 生き物
  const fireflies = new Fireflies();
  s.scene.add(fireflies.mesh);
  const lifeGroup = new THREE.Group();
  s.garden.add(lifeGroup);
  const life = new LifeManager({ group: lifeGroup, history, design: (id) => shelfStore.design(id), treeShape: (p) => view.treeShape(p), fireflies });
  // 動物を右ダブルクリックで持ち上げ、右クリックで置く
  const grab = new AnimalGrab({ scene: s, life, lifeGroup, world: () => world, uiRoot: ui, enabled: () => !menus.open && !photo.active });
  onGarden.push((g) => { if (world) life.sync(g, world, genDecor); });

  // ---- 画面 ----
  const ghost = new Ghost();
  s.scene.add(ghost.mesh);
  const shelf = new Shelf();
  const dial = new ClockDial(() => history.current.time, (time) => { history.replace({ ...history.current, time }); saveGarden(history.current); dial.refresh(); });
  // 建てる場所を選んで AI に頼む（選んだ場所の地図・大きさ・高さから、AI に渡す文を作る）
  const siteSel = new SiteSelector({
    scene: s, world: () => world, uiRoot: ui,
    request: (site, idea) => { if (world) aiPanel.openForSite(sitePrompt(site, world), site, idea); },
    done: () => shelf.setTool(null),
  });
  // 建物の半透明の見本（建物を持っている時・動かす時・AI の案を選んだ場所に置く前）
  const buildingPreview = new BuildingPreview();
  s.garden.add(buildingPreview.group);
  let confirming = false;
  const showBuildingPreview = (b: { designId: string; x: number; z: number; rot: number } | null, except?: string, force = false) => {
    if (confirming && !force) return; // 置く前の確かめの間は、その見本のまま
    const d = b && shelfStore.design(b.designId);
    if (!b || !d || !world) { buildingPreview.hide(); return; }
    const f = buildingFit(shelfStore, history.current, world, b, except, () => decorCols);
    buildingPreview.show(d, b.x, b.z, b.rot, f.ok ? f.ground : baseHeight(world.heights, f.cols), world.size, f.ok);
  };
  const interact = new Interact({
    scene: s, history, world: () => world, ghost, shelf, uiRoot: ui, changed, buildingPreview: showBuildingPreview,
    placeables: [buildingPlaceable(shelfStore, () => decorCols), shapePlaceable((id) => shelfStore.design(id)), plantPlaceable(buildingCols), pathPlaceable],
    tools: { building: buildingTool(shelfStore, () => decorCols), shape: shapeTool((id) => shelfStore.design(id)), plant: plantTool(buildingCols), path: pathTool((g) => occupied(g, buildingCols)), level: levelTool(() => decorCols), clear: clearTool(() => decorCols), site: siteSel.handler,
      water: waterTool(() => decorCols, (g) => new Set([...buildingCols(g), ...g.paths.flatMap((p) => p.cols)])), block: blockTool(() => decorCols), plantOne: plantOneTool(buildingCols), pathErase: pathEraseTool() },
  });
  // AI に頼む窓
  const aiPanel = new AiPanel(shelfStore);
  // 選んだ場所に置く前に、半透明の見本と「ここに置く／やめる」の帯で確かめる（窓は隠し、やめたら戻す）
  const confirmAt = new ConfirmPlace(ui);
  // 「戻る」：選んだ場所と言葉のまま、場所選びの ③ に戻る
  aiPanel.onBack = (site, idea) => { shelf.setTool({ kind: 'site' }); siteSel.resume(site, idea); };
  aiPanel.onPreviewAt = (id, o) => {
    const d = shelfStore.design(id);
    if (!world || !d) return;
    confirming = true;
    showBuildingPreview({ designId: id, x: o.x, z: o.z, rot: 0 }, undefined, true);
    // カメラをその場所へ（向きと距離はそのまま、注視点を場所の真ん中へ）
    const to = new THREE.Vector3(o.x + 0.5 - world.size / 2, world.heights[o.x + o.z * world.size] + 2, o.z + 0.5 - world.size / 2);
    const shift = to.sub(s.controls.target);
    s.controls.target.add(shift);
    s.camera.position.add(shift);
    // 遠すぎる時は寄る（建物の大きさが分かるくらいに）
    const off = s.camera.position.clone().sub(s.controls.target);
    if (off.length() > 70) s.camera.position.copy(s.controls.target).add(off.setLength(70));
    const why = placeReason(shelfStore, history.current, world, id, o.x, o.z, 0, () => decorCols);
    confirmAt.ask(`「${d.name}」を選んだ場所に置きます`, why, (ok) => {
      confirming = false;
      buildingPreview.hide();
      if (!ok) { aiPanel.reopen(); return; }
      const next = world && placeBuilding(shelfStore, history.current, world, id, o.x, o.z, 0, () => decorCols);
      if (next) { history.push(next); changed(); }
    });
  };
  aiPanel.onPlace = (id) => shelf.setTool({ kind: 'building', designId: id });
  ui.append(aiPanel.root);
  // 建物のコレクション（左）：大きな見本の絵、名前はその下に小さく
  const collection = new Collection({
    shelf: shelfStore,
    current: () => shelf.current,
    pick: (id) => shelf.setTool({ kind: 'building', designId: id }),
    remove: (id) => {
      const g = history.current;
      if (g.buildings.some((q) => q.designId === id)) { history.push({ ...g, buildings: g.buildings.filter((q) => q.designId !== id) }); changed(); }
      shelfStore.remove(id);
      const t = shelf.current;
      if (t?.kind === 'building' && t.designId === id) shelf.setTool(null);
    },
    // 2 つの画面が重ならないよう、片方を開く時はもう片方を閉じる
    askSite: () => { aiPanel.close(); shelf.setTool({ kind: 'site' }); },
    askAi: () => { if (shelf.current?.kind === 'site') shelf.setTool(null); aiPanel.openDesignOnly(); },
  });
  // 土地を広げる「＋」（机の上。クリックでその区画を開く）
  const landPlus = new LandPlus(s.camera, s.renderer.domElement, (p) => { history.push({ ...history.current, plots: history.current.plots | (1 << p) }); changed(); });
  s.scene.add(landPlus.group);
  onGarden.push((g) => landPlus.update(g.plots));
  // 道具を持った・手放した時：場所を選ぶ画面の出し入れと、コレクションの選んだ印（Interact の onTool の後に）
  const interactOnTool = shelf.onTool;
  shelf.onTool = (t) => { interactOnTool(t); siteSel.setActive(t?.kind === 'site'); collection.render(); };
  const guide = new ControlsGuide();
  const modes = createModeSwitch((m) => { interact.setMode(m); guide.set(m); document.body.classList.toggle('building', m === 'build'); shelf.el.hidden = m !== 'build'; collection.el.hidden = m !== 'build'; landPlus.setVisible(m === 'build'); }, [
    { icon: 'fullscreen', title: 'UI なしで眺める（H）', onclick: () => photo.bare() },
    { icon: 'camera', title: 'キャプチャ（P）', onclick: () => photo.capture() },
  ]);
  // UI なしモードとキャプチャモード（入る時は眺めるモードにし、出る時に戻す）
  let modeBeforePhoto: 'view' | 'build' = 'view';
  let pixelRatioBeforeShot = 1;
  const photo = new Photo({
    canvas: s.renderer.domElement, uiRoot: ui,
    render: () => s.render(0),
    setScale: (k) => {
      if (k !== 1) { pixelRatioBeforeShot = s.renderer.getPixelRatio(); s.renderer.setPixelRatio(pixelRatioBeforeShot * k); } else s.renderer.setPixelRatio(pixelRatioBeforeShot);
    },
    onEnter: () => { modeBeforePhoto = modes.mode; modes.set('view'); },
    onExit: () => modes.set(modeBeforePhoto),
  });
  // 上の真ん中：時刻と季節・眺める／つくる・UI なし・キャプチャを 1 つの帯に
  const topBar = document.createElement('div');
  topBar.className = 'topBar';
  topBar.append(dial.el, modes.el);
  ui.append(topBar, shelf.el, collection.el, guide.el);
  modes.set('build');

  // 生き物にカーソルを合わせると、名前と一言
  const tip = document.createElement('div');
  tip.className = 'tip panel';
  tip.hidden = true;
  ui.append(tip);
  const tipRay = new THREE.Raycaster();
  const tipNdc = new THREE.Vector2();
  s.renderer.domElement.addEventListener('pointermove', (e) => {
    const r = s.renderer.domElement.getBoundingClientRect();
    tipNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    tipRay.setFromCamera(tipNdc, s.camera);
    const hit = tipRay.intersectObject(lifeGroup, true)[0];
    const text = life.hoverText(hit?.object ?? null);
    tip.hidden = !text;
    if (text) { tip.textContent = text; tip.style.left = `${e.clientX + 14}px`; tip.style.top = `${e.clientY + 10}px`; }
  });

  // グラフィックの設定（WebGL2 やスマホは「中」から）
  const backendIsWebGPU = !!(s.renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend;
  const light = !backendIsWebGPU || (navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 820);
  let graphics: GraphicsId = loadGraphics(localStorage, light);
  const applyGraphics = (g: GraphicsId) => {
    graphics = g;
    localStorage.setItem(GRAPHICS_KEY, g);
    s.setGraphics(GRAPHICS[g]);
    view.setGraphics(GRAPHICS[g]);
    lamp.setShadowSize(GRAPHICS[g].shadow);
  };
  applyGraphics(graphics);

  // 開発用のデバッグ画面（F3）
  const debug = new DebugPanel({
    scene: s, garden: () => history.current, terrain: terrainStats, life: () => life.debug,
    callVisitor: () => life.debugCall(), allVisitors: () => life.debugAll(), clearVisitors: () => life.debugClear(),
    openAllPlots: () => { history.push({ ...history.current, plots: ALL_PLOTS }); changed(); shelf.render(); },
    rebuild: () => { builtKey = ''; rebuild(history.current); },
    backend: backendIsWebGPU ? 'WebGPU' : 'WebGL2',
    lamp: { get: () => lamp.brightness, set: (v) => { lamp.brightness = v; } },
  });
  ui.append(debug.root);
  window.addEventListener('keydown', (e) => { if (e.key === 'F3') { e.preventDefault(); debug.toggle(); } });

  // タイトル画面と Esc のメニュー
  s.controls.autoRotateSpeed = 0.6;
  let titleWas = false;
  const menus = new Menus({
    hasSave: saved !== null,
    newGarden: () => {
      clearTimeout(saveTimer);
      saveGarden(newGarden(Math.floor(Math.random() * 2 ** 31)));
      sessionStorage.setItem('kai:skipTitle', '1');
      location.reload();
    },
    exportFile: () => {
      saveGarden(history.current);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([toCubirium(history.current, shelfStore.items)], { type: 'application/json' }));
      a.download = cubiriumFileName();
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    readFile: (text) => {
      const r = parseCubirium(text);
      if (!r) return null;
      return () => {
        clearTimeout(saveTimer);
        saveGarden(r.garden);
        saveShelf(mergeShelf(shelfStore.items, r.shelf));
        sessionStorage.setItem('kai:skipTitle', '1');
        location.reload();
      };
    },
    graphics: () => graphics,
    setGraphics: applyGraphics,
    lamp: () => lampMode,
    setLamp: (m) => { lampMode = m; localStorage.setItem(LAMP_KEY, m); },
    debug: { shown: () => debug.shown, set: (on) => debug.set(on) },
    onTitle: (shown) => {
      s.controls.autoRotate = shown;
      // タイトルの間は眺めるだけ。タイトルから始める時は「つくる」で始める（Esc のメニューを閉じた時は変えない）
      if (shown) { modes.set('view'); aiPanel.close(); titleWas = true; } else if (titleWas) { titleWas = false; modes.set('build'); }
    },
  });
  ui.append(menus.root);
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!loading.done) return;
    if (menus.open) { menus.toggleEsc(); e.stopImmediatePropagation(); return; }
    if (!aiPanel.root.hidden) { aiPanel.close(); e.stopImmediatePropagation(); return; }
    if (confirmAt.open) { confirmAt.answer(false); e.stopImmediatePropagation(); return; }
    if (interact.busy()) return; // 道具・選択を手放すのが先
    menus.toggleEsc();
    e.stopImmediatePropagation();
  }, { capture: true });
  // Tab：眺める ⇄ つくる。WASD：視点を前後左右へ動かす（文字を打っている時・メニューの間は効かない）
  const typing = (e: Event) => !!(e.target as HTMLElement)?.closest?.('input, textarea, select');
  const held = new Set<string>();
  window.addEventListener('keydown', (e) => {
    if (!loading.done || typing(e) || menus.open || !aiPanel.root.hidden) return;
    if (e.key === 'Tab') { e.preventDefault(); if (!photo.active) modes.toggle(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyH' && !e.repeat) { photo.bare(); return; }
    if (e.code === 'KeyP' && !e.repeat) { photo.capture(); return; }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());
  const camFwd = new THREE.Vector3(), camRight = new THREE.Vector3(), camMove = new THREE.Vector3();
  const walkCamera = (dt: number) => {
    if (!held.size || menus.open) { if (menus.open) held.clear(); return; }
    s.camera.getWorldDirection(camFwd);
    camFwd.y = 0;
    if (camFwd.lengthSq() < 1e-6) camFwd.set(0, 0, -1);
    camFwd.normalize();
    camRight.crossVectors(camFwd, s.camera.up).normalize();
    const f = (held.has('KeyW') ? 1 : 0) - (held.has('KeyS') ? 1 : 0), r = (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0);
    if (!f && !r) return;
    // 速さは注視点までの距離に比例（遠くから見ている時は速く）
    const speed = s.camera.position.distanceTo(s.controls.target) * 0.8;
    camMove.copy(camFwd).multiplyScalar(f).addScaledVector(camRight, r).normalize().multiplyScalar(speed * dt);
    // 注視点は開いた土地（と少しの外）から出さない
    const t = s.controls.target, m = 16, gb = boundsOf(history.current.plots);
    const nx = THREE.MathUtils.clamp(t.x + camMove.x, gb.x0 - FRAME / 2 - m, gb.x1 - FRAME / 2 + m);
    const nz = THREE.MathUtils.clamp(t.z + camMove.z, gb.z0 - FRAME / 2 - m, gb.z1 - FRAME / 2 + m);
    camMove.set(nx - t.x, 0, nz - t.z);
    t.add(camMove);
    s.camera.position.add(camMove);
  };

  // 開発用：コンソールから状態を見る・変える
  Object.assign(window as unknown as Record<string, unknown>, { __kai: { history, changed, interact, shelfStore, life, menus, applyGraphics, lamp, aiPanel, glass, effects, scene: s, get world() { return world; } } });

  const timer = new THREE.Timer();
  let timeSaveT = 0, dialT = 0;
  s.renderer.setAnimationLoop(() => {
    timer.update();
    if (!readyToDraw || loading.failed) return;
    const dt = Math.min(0.1, timer.getDelta());
    U.now.value = timer.getElapsed();
    // 時刻は記録せずに進める（取り消しの対象ではない）。30 秒ごとに保存
    const g = history.current;
    const time = advance(g.time, dt * 1000 * debug.timeScale, new Date());
    if (time !== g.time) history.replace({ ...g, time });
    timeSaveT += dt;
    if (timeSaveT > 30) { timeSaveT = 0; saveGarden(history.current); }
    dialT += dt;
    if (dialT > 0.5) { dialT = 0; dial.refresh(); }
    lamp.update(dt, SKY.night.value, lampMode);
    // 小物はランプの縮尺に合わせる（ランプの模型が後から届いて縮尺が変わっても合わせ直す）
    if (caseNow && lamp.pose) clutter?.fit(caseNow, lamp.pose.scale, lamp.home ?? lamp.pose.base);
    applyLook(history.current.time, s, dt, lamp.level);
    view.showFlowers(history.current.time.season !== 3);
    walkCamera(dt);
    glass.update(s.camera);
    landPlus.tick(dt);
    clutter?.nixie.show(history.current.time.hour);
    debug.update(dt);
    interact.placeBar();
    buildingView.update(Date.now());
    buildingPreview.tick(dt);
    grab.update(dt);
    effects.season = history.current.time.season;
    effects.update(dt);
    const t = history.current.time;
    life.update(dt, t.hour, t.season);
    // ホタル：夜・春〜秋（夏が一番多い）
    fireflies.update(timer.getElapsed(), Math.max(0, (SKY.night.value - 0.6) / 0.4) * [0.4, 1, 0.35, 0][t.season]);
    if (loading.done) {
      s.render(dt);
    } else {
      try {
        if (!s.render(dt)) return;
        loading.finish(() => {
          // 操作できるようになってから、机の装飾を加える。
          void s.room.loadDetails();
          void lamp.loadDetails();
          clutter = new DeskClutter();
          s.scene.add(clutter.group);
          void clutter.loadDetails();
        });
      } catch (e) {
        console.error(e);
        loading.fail('最初の景色を描けませんでした。');
      }
    }
  });
}
