/**
 * タイトル画面（続きから・新しい箱庭・設定・遊び方）と、遊んでいる間に Esc で開くメニュー（再開・設定・遊び方・タイトルへ）
 */
import { GRAPHICS, GRAPHICS_NAMES, type GraphicsId } from '../graphics';
import { KEY_STORAGE } from './aiPanel';
import { LAMP_MODES, LAMP_MODE_NAMES, type LampMode } from '../lamp';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...kids);
  return e;
}

export interface MenuDeps {
  /** 保存した箱庭があるか（「続きから」を出す） */
  hasSave: boolean;
  /** 新しい箱庭を始める（今の箱庭は消える。棚は残る） */
  newGarden: () => void;
  graphics: () => GraphicsId;
  setGraphics: (g: GraphicsId) => void;
  /** 机のデスクランプの点け消し */
  lamp: () => LampMode;
  setLamp: (m: LampMode) => void;
  /** タイトルの間は眺めるだけ（カメラをゆっくり回す） */
  onTitle: (shown: boolean) => void;
  /** 開発用のデバッグ画面（F3 でも切り替え） */
  debug?: { shown: () => boolean; set: (on: boolean) => void };
  store?: Storage;
}

const HOWTO: [string, string][] = [
  ['👀 眺める', '左ドラッグで回す・Shift＋左ドラッグで平行移動・ホイールで寄る。WASD で前後左右へ。生き物にカーソルを合わせると名前が出ます。'],
  ['🛠 つくる', 'Tab か右上のボタンで「眺める」と「つくる」を切り替えます。棚から選んで、右クリックで置きます。地形・木と花・伐採・整地・道は右ボタンを押したままなぞれます（なぞった所がその場で変わります）。置けない時は、カーソルのそばに理由が出ます。「土地」のタブで、となりの区画を開いて土地を広げられます。R で向きを変え、Esc で手放します。'],
  ['🏠 建物', '少しの段差なら足元を自動でならして置けます。陸に足が着いていれば、橋のように水の上へ架けられ、低い床の上は生き物が歩けます。'],
  ['✋ 置いた物', '道具を持たずに右クリックすると、その物のメニューが出ます。「動かす・回す」でカーソルについてきて、R で向きを変え、クリックで置きます。ほかの所をクリックするとメニューは消えます。Ctrl+Z で取り消し、Ctrl+Y でやり直し。'],
    ['🐾 動物を運ぶ', '動物を右ボタンでダブルクリックすると持ち上がります。持ったまま、置きたい地面を右クリックすると置けます。Esc で元の所へ。'],
    ['💡 デスクランプ', '右ボタンでつかんで、机の上を好きな所へ動かせます。いつも箱庭の方を向きます。'],
    ['⛶ 📷 眺める・撮る', 'H で UI なしの全画面、P でキャプチャ（比率と三分割の線を選んで Space で撮る）。Esc で戻ります。'],
  ['📐 場所を選んで頼む', '建物の棚の「場所を選んで頼む」で、建てる場所を右ドラッグで選び（長方形・楕円・塗る。離れた所を何か所か選ぶと橋や門の足場に）、上下のドラッグで高さを決めてから、何を作るかを書きます。場所に合う大きさで AI が作り、できた案は棚に入ります。'],
  ['✨ AI に頼む', '建物の棚の「AI に頼む」から。API キーを入れるとアプリの中で 3 案を作り、言葉で手直しもできます。キーが無くても、頼む文をコピーして ChatGPT や Claude に頼めます。'],
  ['🐇 生き物', '家を置くと住人が引っ越してきます。森・草原・水辺・灯りの多さで、来る生き物の顔ぶれが変わります。'],
  ['🕰 時刻と季節', '左上のつまみで選びます。時間はゆっくり流れます（⏸ で止める）。夜は机のデスクランプが点きます（設定で点け消しを選べます）。'],
];

export class Menus {
  readonly root = el('div', { className: 'menus' });
  private titleShown = false;
  private escShown = false;

  constructor(private d: MenuDeps) {}

  get open() { return this.titleShown || this.escShown; }

  private screen(...kids: (Node | string)[]) {
    this.root.replaceChildren(el('div', { className: 'menuBox panel' }, ...kids));
  }

  private btn(label: string, f: () => void, cls = '') { return el('button', { textContent: label, onclick: f, className: cls }); }

  showTitle() {
    this.titleShown = true; this.escShown = false;
    document.body.classList.add('title');
    this.d.onTitle(true);
    this.screen(
      el('h1', {}, 'Cubirium'),
      el('p', { className: 'sub' }, 'AI と一緒に建てて、眺める、小さな自然'),
      ...(this.d.hasSave ? [this.btn('▶ 続きから', () => this.close(), 'primary')] : []),
      this.btn('🌱 新しい箱庭', () => this.confirmNew()),
      this.btn('⚙ 設定', () => this.showSettings(() => this.showTitle())),
      this.btn('📖 遊び方', () => this.showHowto(() => this.showTitle())),
    );
  }

  private confirmNew() {
    if (!this.d.hasSave) { this.d.newGarden(); return; }
    this.screen(
      el('h2', {}, '新しい箱庭'),
      el('p', {}, '今の箱庭は消えて、新しい島から始まります。棚の建物は残ります。'),
      this.btn('新しく始める', () => this.d.newGarden(), 'primary'),
      this.btn('やめる', () => this.showTitle()),
    );
  }

  showEsc() {
    this.escShown = true;
    this.screen(
      el('h2', {}, 'メニュー'),
      this.btn('▶ 再開', () => this.close(), 'primary'),
      this.btn('⚙ 設定', () => this.showSettings(() => this.showEsc())),
      this.btn('📖 遊び方', () => this.showHowto(() => this.showEsc())),
      this.btn('🏠 タイトルへ', () => this.showTitle()),
    );
  }

  private debugCheck(d: NonNullable<MenuDeps['debug']>) {
    const c = el('input', { type: 'checkbox', checked: d.shown() });
    c.onchange = () => d.set(c.checked);
    return el('label', { className: 'check' }, c, ' デバッグ画面を出す（F3 でも切り替え）');
  }

  private showSettings(back: () => void) {
    const store = this.d.store ?? localStorage;
    const gfx = el('div', { className: 'choices' });
    const draw = () => {
      gfx.replaceChildren(...(Object.keys(GRAPHICS) as GraphicsId[]).map((g) =>
        this.btn(GRAPHICS_NAMES[g], () => { this.d.setGraphics(g); draw(); }, g === this.d.graphics() ? 'on' : '')));
    };
    draw();
    const lamp = el('div', { className: 'choices' });
    const drawLamp = () => {
      lamp.replaceChildren(...LAMP_MODES.map((m) =>
        this.btn(LAMP_MODE_NAMES[m], () => { this.d.setLamp(m); drawLamp(); }, m === this.d.lamp() ? 'on' : '')));
    };
    drawLamp();
    const key = el('input', { type: 'password', placeholder: 'sk-ant-…', value: store.getItem(KEY_STORAGE) ?? '' });
    const keyMsg = el('span', { className: 'hint' });
    this.screen(
      el('h2', {}, '設定'),
      el('h3', {}, 'グラフィック'), gfx,
      el('p', { className: 'hint' }, '重い時は「中」「低」か、トゥーンにしてください。'),
      el('h3', {}, 'デスクランプ'), lamp,
      el('p', { className: 'hint' }, '机の上のランプが、ガラスの外から箱庭を照らします。'),
      el('h3', {}, 'AI の API キー'),
      el('div', { className: 'keyRow' }, key, this.btn('保存', () => {
        const v = key.value.trim();
        if (v) store.setItem(KEY_STORAGE, v); else store.removeItem(KEY_STORAGE);
        keyMsg.textContent = v ? '保存しました' : '消しました';
      })),
      el('p', { className: 'hint' }, 'キーはこの端末にだけ保存し、Anthropic 以外には送りません。利用料はキーの持ち主にかかります。', keyMsg),
      ...(this.d.debug ? [el('h3', {}, '開発用'), this.debugCheck(this.d.debug)] : []),
      this.btn('← 戻る', back),
    );
  }

  private showHowto(back: () => void) {
    this.screen(
      el('h2', {}, '遊び方'),
      el('dl', {}, ...HOWTO.flatMap(([t, d]) => [el('dt', {}, t), el('dd', {}, d)])),
      this.btn('← 戻る', back),
    );
  }

  close() {
    this.titleShown = false; this.escShown = false;
    this.root.replaceChildren();
    document.body.classList.remove('title');
    this.d.onTitle(false);
  }

  /** Esc：開いていれば閉じる（タイトルは閉じない）、閉じていればメニューを開く */
  toggleEsc() {
    if (this.titleShown) return;
    if (this.escShown) this.close(); else this.showEsc();
  }
}
