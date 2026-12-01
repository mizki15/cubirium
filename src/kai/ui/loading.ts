/**
 * ローディング画面。kai.html に最初から置いてあり（JavaScript を読む前から出る）、ここで進み具合を出して、
 * 準備ができたらフェードで消す。進み具合：グラフィックの準備 → 地形の組み立て → テクスチャと模型（three.js の読み込みの数）
 */
import * as THREE from 'three/webgpu';

/** 進み具合の割合（グラフィック・地形・テクスチャと模型） */
const W_GPU = 0.15, W_TERRAIN = 0.45, W_ASSETS = 0.4;

export class Loading {
  private bar: HTMLElement | null;
  private label: HTMLElement | null;
  private gpu = false;
  private terrain = false;
  private loaded = 0;
  private total = 0;
  private finished = false;

  constructor(private root: HTMLElement | null) {
    this.bar = root?.querySelector('.bar > i') ?? null;
    this.label = root?.querySelector('.label') ?? null;
    // テクスチャ・模型（GLTFLoader・TextureLoader）は、three.js の共通の読み込み係を通る。見つからない模型（まだ無い小物）も数に入る
    const m = THREE.DefaultLoadingManager;
    m.onStart = (_u, l, t) => { this.loaded = l; this.total = t; this.draw(); };
    m.onProgress = (_u, l, t) => { this.loaded = l; this.total = t; this.draw(); };
    m.onError = () => this.draw();
  }

  get done() { return this.finished; }

  private warm = false;
  gpuReady() { this.gpu = true; this.draw(); }
  /** シェーダーを用意している間 */
  warming() { this.warm = true; this.draw(); }
  terrainReady() { this.terrain = true; this.draw(); }

  /** テクスチャと模型を読み終えたか */
  get assetsIdle() { return this.total === 0 || this.loaded >= this.total; }

  private draw() {
    const assets = this.total ? this.loaded / this.total : 0;
    const f = (this.gpu ? W_GPU : 0) + (this.terrain ? W_TERRAIN : 0) + W_ASSETS * assets;
    if (this.bar) this.bar.style.width = `${Math.round(Math.min(1, f) * 100)}%`;
    if (this.label) this.label.textContent = !this.gpu ? 'グラフィックを準備しています' : !this.terrain ? '箱庭を組み立てています' : !this.assetsIdle ? `机と小物を並べています（${this.loaded}/${this.total}）` : this.warm ? '質感を整えています' : 'もうすぐです';
  }

  /** 準備ができたら呼ぶ：少し待って（最初の数フレームを描いてから）フェードで消す */
  finish() {
    if (this.finished) return;
    this.finished = true;
    if (this.bar) this.bar.style.width = '100%';
    const r = this.root;
    if (!r) return;
    r.classList.add('out');
    setTimeout(() => r.remove(), 700);
  }

  /** 始められなかった時：エラーの文を出す */
  fail(msg: string) {
    if (this.label) this.label.textContent = msg;
  }
}
