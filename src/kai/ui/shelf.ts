/**
 * つくるモードの棚（画面の下）：地形・木と花・道のタブ。選んだ道具を知らせる。
 * 建物は画面の左の棚（collection.ts）、土地は机の上の「＋」（view/landPlus.ts）で扱う。
 * 地形は「まとめて（丘・水場・整地）」と「1 ブロックずつ（盛る・掘る）」、
 * 木と花は「まとめて（ブラシ）」と「ひとつずつ」のモードを持つ。道は種類と太さを選び、はがすこともできる
 */
import type { ShapeKind, ShapeSize } from '../terrain/shapes';
import type { PlantKind } from '../state';
import type { PathWidth } from '../paths';
import { PATHS, type PathKind } from '../../game/paths';
import { icon, type IconName } from './icon';

export type Tool =
  | { kind: 'shape'; shape: ShapeKind; size: ShapeSize }
  | { kind: 'plant'; plant: PlantKind }
  | { kind: 'plantOne'; plant: PlantKind }
  | { kind: 'path'; width: PathWidth; type: PathKind }
  | { kind: 'level' }
  | { kind: 'water'; size: ShapeSize }
  | { kind: 'block'; op: 'up' | 'down' }
  | { kind: 'clear'; one?: boolean }
  | { kind: 'site' }
  | { kind: 'pathErase' }
  | { kind: 'building'; designId: string };

export type ShelfTab = 'shape' | 'plant' | 'path';
const TAB_NAMES: Record<ShelfTab, string> = { shape: '地形', plant: '木と花', path: '道' };
const SIZE_NAMES: Record<ShapeSize, string> = { s: '小', m: '中', l: '大' };
export const PLANT_NAMES: Record<PlantKind, string> = { broadleaf: '広葉樹', conifer: '針葉樹', flower: '花' };
const PATH_ICON: Record<PathKind, IconName> = { dirt: 'path-dirt', gravel: 'path-gravel', cobble: 'path-cobble', plank: 'path-plank', brick: 'path-brick' };

export class Shelf {
  readonly el = document.createElement('div');
  private tab: ShelfTab = 'shape';
  /** 地形・木と花の、まとめて／ひとつずつ */
  private bulk: Record<'shape' | 'plant', boolean> = { shape: true, plant: true };
  private size: ShapeSize = 'm';
  private pathWidth: PathWidth = 1;
  private pathType: PathKind = 'dirt';
  private tool: Tool | null = null;
  onTool: (t: Tool | null) => void = () => {};

  constructor() {
    this.el.className = 'shelf panel';
    this.render();
  }

  get current() { return this.tool; }

  setTool(t: Tool | null) {
    this.tool = t;
    this.onTool(t);
    this.render();
  }

  showTab(t: ShelfTab) { this.tab = t; this.render(); }

  /** アイコンつきのボタン */
  private ibtn(ic: IconName, label: string, active: boolean, onclick: () => void, title = '') {
    const b = this.btn(label, active, onclick, title);
    b.prepend(icon(ic));
    return b;
  }

  private btn(label: string, active: boolean, onclick: () => void, title = '', cls = '') {
    const b = document.createElement('button');
    b.textContent = label;
    b.title = title;
    if (cls) b.className = cls;
    if (active) b.classList.add('on');
    b.onclick = onclick;
    return b;
  }

  /** まとめて／ひとつずつの切り替え */
  private modeSwitch(key: 'shape' | 'plant', one: string) {
    const span = document.createElement('span');
    span.className = 'mode';
    span.append(
      this.btn('まとめて', this.bulk[key], () => { this.bulk[key] = true; this.setTool(null); }),
      this.btn(one, !this.bulk[key], () => { this.bulk[key] = false; this.setTool(null); }),
    );
    return span;
  }

  /** 大きさ（小・中・大）。今の道具が大きさを持てば、それも変える */
  private sizes() {
    const span = document.createElement('span');
    span.className = 'sizes';
    for (const s of ['s', 'm', 'l'] as ShapeSize[]) {
      span.append(this.btn(SIZE_NAMES[s], s === this.size, () => {
        this.size = s;
        const t = this.tool;
        if (t && (t.kind === 'shape' || t.kind === 'water')) this.setTool({ ...t, size: s }); else this.render();
      }));
    }
    return span;
  }

  render() {
    this.el.replaceChildren();
    const tabs = document.createElement('div');
    tabs.className = 'tabs';
    for (const t of Object.keys(TAB_NAMES) as ShelfTab[]) tabs.append(this.btn(TAB_NAMES[t], t === this.tab, () => { this.tab = t; this.setTool(null); }));
    const body = document.createElement('div');
    body.className = 'items';
    const t = this.tool;
    const is = (k: Tool['kind']) => t?.kind === k;
    if (this.tab === 'shape') {
      body.append(this.modeSwitch('shape', '1 ブロックずつ'));
      if (this.bulk.shape) {
        body.append(
          this.ibtn('hill', '丘', is('shape') && t?.kind === 'shape' && t.shape === 'hill', () => this.setTool({ kind: 'shape', shape: 'hill', size: this.size }), '右クリックで置く。なぞると連なる'),
          this.ibtn('water', '水場', is('water'), () => this.setTool({ kind: 'water', size: this.size }), 'なぞった所が水になる（小川も池も）'),
          this.ibtn('level', '整地', is('level'), () => this.setTool({ kind: 'level' }), '押し始めた所の高さに、なぞった地面をそろえる'),
          this.sizes(),
          hint(is('water') ? '右ドラッグでなぞった所が水場になります' : is('level') ? '右ドラッグでならします（木と花は消えます）' : '右クリックで置きます。なぞると続けて置けます'),
        );
      } else {
        body.append(
          this.ibtn('raise', '盛る', is('block') && t?.kind === 'block' && t.op === 'up', () => this.setTool({ kind: 'block', op: 'up' })),
          this.ibtn('dig', '掘る', is('block') && t?.kind === 'block' && t.op === 'down', () => this.setTool({ kind: 'block', op: 'down' })),
          hint('右クリック（なぞると通った列）を 1 段ずつ。水面より下まで掘ると水になります'),
        );
      }
    } else if (this.tab === 'plant') {
      body.append(this.modeSwitch('plant', 'ひとつずつ'));
      const kinds = Object.keys(PLANT_NAMES) as PlantKind[];
      const PLANT_ICON: Record<PlantKind, IconName> = { broadleaf: 'broadleaf', conifer: 'conifer', flower: 'flower' };
      if (this.bulk.plant) {
        body.append(
          ...kinds.map((k) => this.ibtn(PLANT_ICON[k], PLANT_NAMES[k], is('plant') && t?.kind === 'plant' && t.plant === k, () => this.setTool({ kind: 'plant', plant: k }))),
          this.ibtn('axe', '伐採', is('clear'), () => this.setTool({ kind: 'clear' }), 'なぞった所の木と花を消す'),
          hint(is('clear') ? '右ドラッグで木と花を消します' : '右ドラッグでまとめて植えます'),
        );
      } else {
        body.append(
          ...kinds.map((k) => this.ibtn(PLANT_ICON[k], PLANT_NAMES[k], is('plantOne') && t?.kind === 'plantOne' && t.plant === k, () => this.setTool({ kind: 'plantOne', plant: k }))),
          this.ibtn('axe', '伐採', is('clear'), () => this.setTool({ kind: 'clear', one: true }), 'その 1 本を消す'),
          hint('右クリックで 1 本ずつ。なぞると通った所に 1 本ずつ'),
        );
      }
    } else {
      body.append(...PATHS.map((p) => this.ibtn(PATH_ICON[p.id], p.name, is('path') && t?.kind === 'path' && t.type === p.id, () => { this.pathType = p.id; this.setTool({ kind: 'path', width: this.pathWidth, type: p.id }); }, p.help.replace(/（.*）/, ''))));
      const widths = document.createElement('span');
      widths.className = 'sizes';
      for (const [wd, name] of [[1, '細'], [2, '中'], [3, '太']] as [PathWidth, string][]) {
        widths.append(this.btn(name, wd === this.pathWidth, () => {
          this.pathWidth = wd;
          if (t?.kind === 'path') this.setTool({ ...t, width: wd }); else this.render();
        }, `太さ ${wd} マス`));
      }
      body.append(widths, this.btn('はがす', is('pathErase'), () => this.setTool({ kind: 'pathErase' }), 'なぞった所の道を外す'),
        hint(is('pathErase') ? '右ドラッグでなぞった所の道をはがします' : '右ボタンを押したまま、なぞった所が道になります'));
    }
    this.el.append(tabs, body);
    void this.pathType;
  }
}

export function hint(text: string) {
  const s = document.createElement('span');
  s.className = 'hint';
  s.textContent = text;
  return s;
}
