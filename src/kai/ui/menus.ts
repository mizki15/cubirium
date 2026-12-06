/**
 * タイトル画面（続きから・新しい箱庭・読み込む・設定・遊び方）と、遊んでいる間に Esc で開くメニュー（再開・書き出す・読み込む・設定・遊び方・タイトルへ）
 */
import { GRAPHICS, GRAPHICS_NAMES, type GraphicsId } from '../graphics';
import { KEY_STORAGE, LAMP_MODES, LAMP_MODE_NAMES, type LampMode } from '../settings';
import { icon, type IconName } from './icon';
import { CUBIRIUM_EXT } from '../gardenStorage';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...kids);
  return e;
}

export interface MenuDeps {
  /** 保存した箱庭があるか（「続きから」を出す） */
  hasSave: boolean;
  continueGarden?: () => void;
  /** 新しい箱庭を始める（今の箱庭は消える。棚は残る） */
  newGarden: () => void;
  /** 今の箱庭を .cubirium ファイルに書き出す */
  exportFile?: () => void;
  /** 読み込んだファイルの中身を確かめる（読めれば、置き換える関数。読めなければ null） */
  readFile: (text: string) => (() => void) | null | Promise<(() => void) | null>;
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

const HOWTO: [IconName, string, string][] = [
  ['view', '眺める', '左ドラッグで回す・Shift＋左ドラッグかホイールの押し込みで平行移動・ホイールで寄る。WASD で前後左右へ。生き物にカーソルを合わせると名前が出ます。右下に操作の早見があります。'],
  ['build', 'つくる', 'Tab か上のボタンで「眺める」と「つくる」を切り替えます。棚から選んで、右クリックで置きます。地形・植物・伐採・整地・道は右ボタンを押したままなぞれます。机の上の「＋」で、となりの区画を開いて土地を広げられます。R で向きを変え、Esc で手放します。'],
  ['house', '建物', '岩や道の上・段差・水の上にも置けます（足元は自動でならします）。島の外にはみ出す時だけ置けません。'],
  ['move', '置いた物', '道具を持たずに右クリックすると、その物のメニューが出ます。「動かす・回す」でカーソルについてきて、R で向きを変え、クリックで置きます。Ctrl+Z で取り消し、Ctrl+Y でやり直し。'],
  ['paw', '動物を運ぶ', '動物を右ボタンでダブルクリックすると持ち上がります。持ったまま、置きたい地面を右クリックすると置けます。Esc で元の所へ。'],
  ['lamp', 'デスクランプ', '左クリックで点ける・消す。右ボタンでつかんで、机の上を好きな所へ動かせます。いつも箱庭の方を向きます。'],
  ['camera', '眺める・撮る', 'H で UI なしの全画面、P でキャプチャ（比率と三分割の線を選んで Space で撮る）。Esc で戻ります。'],
  ['ai', 'AIと建物を作る', 'コレクションの「AIと建物を作る」で、建てる場所を右ドラッグで選び（長方形・楕円・塗る。Ctrl+Z で戻せます）、上下のドラッグで高さを決めてから、何を作るかを書いて Enter。頼む文がコピーされるので、ChatGPT・Claude・Gemini に送り、返事を②に貼ります。「設計のみ」なら場所を選ばずに頼めます。設定で API キーを入れると、アプリの中で 3 案を作れます。'],
  ['export', '書き出す・読み込む', 'メニューから、箱庭を .cubirium ファイルに書き出せます。読み込むと、今の箱庭がそのファイルの箱庭に置き換わります（棚の建物は足されます）。'],
  ['rabbit', '生き物', '家を置くと住人が引っ越してきます。森・草原・水辺・灯りの多さで、来る生き物の顔ぶれが変わります。'],
  ['clock', '時刻と季節', '画面の上のバーで時刻を、春夏秋冬で季節を選びます。再生で時間が流れ、「現実の時刻」でこの端末の時刻に合わせます。夜は机のデスクランプが点きます。'],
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

  private btn(label: string, f: () => void, cls = '', ic?: IconName) { return el('button', { onclick: f, className: cls }, ...(ic ? [icon(ic)] : []), label); }

  /** ファイルを選んで読み込む（確かめてから置き換える） */
  private pickFile(back: () => void) {
    const input = el('input', { type: 'file', accept: CUBIRIUM_EXT });
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      this.screen(el('p', { className: 'loading-status', role: 'status' },
        el('span', { className: 'loading-icon', ariaHidden: 'true' }), '箱庭のファイルを読み込んでいます'));
      const apply = await f.text().then(this.d.readFile).catch(() => null);
      if (!apply) {
        this.screen(el('h2', {}, '読み込めませんでした'), el('p', {}, `「${f.name}」は Cubirium の箱庭のファイルではないか、壊れています。`), this.btn('戻る', back, '', 'back'));
        return;
      }
      this.screen(
        el('h2', {}, '箱庭を読み込む'),
        el('p', {}, `今の箱庭は「${f.name}」の箱庭に置き換わります。棚の建物は足されます。`),
        this.btn('読み込む', apply, 'primary', 'import'),
        this.btn('やめる', back),
      );
    };
    input.click();
  }

  showTitle() {
    this.titleShown = true; this.escShown = false;
    document.body.classList.add('title');
    this.d.onTitle(true);
    this.screen(
      el('h1', {}, 'Cubirium'),
      el('p', { className: 'sub' }, 'AI と一緒に建てて、眺める、小さな自然'),
      ...(this.d.hasSave ? [this.btn('続きから', this.d.continueGarden ?? (() => this.close()), 'primary', 'play')] : []),
      this.btn('新しい箱庭', () => this.confirmNew(), '', 'sprout'),
      this.btn('読み込む', () => this.pickFile(() => this.showTitle()), '', 'import'),
      this.btn('設定', () => this.showSettings(() => this.showTitle()), '', 'gear'),
      this.btn('遊び方', () => this.showHowto(() => this.showTitle()), '', 'book'),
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
      this.btn('再開', () => this.close(), 'primary', 'play'),
      ...(this.d.exportFile ? [this.btn('書き出す', this.d.exportFile, '', 'export')] : []),
      this.btn('読み込む', () => this.pickFile(() => this.showEsc()), '', 'import'),
      this.btn('設定', () => this.showSettings(() => this.showEsc()), '', 'gear'),
      this.btn('遊び方', () => this.showHowto(() => this.showEsc()), '', 'book'),
      this.btn('タイトルへ', () => this.showTitle(), '', 'house'),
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
      this.btn('戻る', back, '', 'back'),
    );
  }

  private showHowto(back: () => void) {
    this.screen(
      el('h2', {}, '遊び方'),
      el('dl', {}, ...HOWTO.flatMap(([ic, t, d]) => [el('dt', {}, icon(ic), t), el('dd', {}, d)])),
      this.btn('戻る', back, '', 'back'),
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
