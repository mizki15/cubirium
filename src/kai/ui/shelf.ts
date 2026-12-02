/**
 * つくるモードの棚（画面の下）：建物・地形・木と花・道のタブ。選んだ道具を知らせる
 */
import { SHAPE_NAMES, type ShapeKind, type ShapeSize } from '../terrain/shapes';
import type { PlantKind } from '../state';
import type { PathWidth } from '../paths';

export type Tool =
  | { kind: 'shape'; shape: ShapeKind; size: ShapeSize }
  | { kind: 'plant'; plant: PlantKind }
  | { kind: 'path'; width: PathWidth }
  | { kind: 'level' }
  | { kind: 'clear' }
  | { kind: 'site' }
  | { kind: 'building'; designId: string };

export type ShelfTab = 'building' | 'shape' | 'plant' | 'path' | 'land';
const TAB_NAMES: Record<ShelfTab, string> = { building: '🏠 建物', shape: '⛰ 地形', plant: '🌳 木と花', path: '🛤 道', land: '🗺 土地' };
const SHAPE_ICONS: Record<ShapeKind, string> = { pond: '💧', hill: '⛰', stream: '〰', flowerField: '🌼', forest: '🌲' };
const SIZE_NAMES: Record<ShapeSize, string> = { s: '小', m: '中', l: '大' };
export const PLANT_NAMES: Record<PlantKind, string> = { broadleaf: '🌳 広葉樹', conifer: '🌲 針葉樹', flower: '🌷 花' };

export class Shelf {
  readonly el = document.createElement('div');
  private tab: ShelfTab = 'shape';
  private size: ShapeSize = 'm';
  private pathWidth: PathWidth = 1;
  private tool: Tool | null = null;
  /** 建物のタブの中身（建物の棚が描く） */
  buildingPane: HTMLElement = document.createElement('div');
  /** 建物のタブを描く（棚の中身は建物の棚が持つ） */
  renderBuilding: (pane: HTMLElement, current: Tool | null) => void = () => {};
  /** 土地のタブ（区画を開く）を描く */
  renderLand: (pane: HTMLElement) => void = () => {};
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

  /** 今のタブを開き直す（建物の棚が変わった時など） */
  showTab(t: ShelfTab) { this.tab = t; this.render(); }

  private btn(label: string, active: boolean, onclick: () => void, title = '') {
    const b = document.createElement('button');
    b.textContent = label;
    b.title = title;
    if (active) b.classList.add('on');
    b.onclick = onclick;
    return b;
  }

  render() {
    this.el.replaceChildren();
    const tabs = document.createElement('div');
    tabs.className = 'tabs';
    for (const t of Object.keys(TAB_NAMES) as ShelfTab[]) tabs.append(this.btn(TAB_NAMES[t], t === this.tab, () => { this.tab = t; this.setTool(null); }));
    const body = document.createElement('div');
    body.className = 'items';
    const tool = this.tool;
    if (this.tab === 'shape') {
      for (const k of Object.keys(SHAPE_NAMES) as ShapeKind[]) {
        body.append(this.btn(`${SHAPE_ICONS[k]} ${SHAPE_NAMES[k]}`, tool?.kind === 'shape' && tool.shape === k, () => this.setTool({ kind: 'shape', shape: k, size: this.size })));
      }
      const sizes = document.createElement('span');
      sizes.className = 'sizes';
      for (const s of ['s', 'm', 'l'] as ShapeSize[]) {
        sizes.append(this.btn(SIZE_NAMES[s], s === this.size, () => {
          this.size = s;
          if (tool?.kind === 'shape') this.setTool({ ...tool, size: s }); else this.render();
        }));
      }
      body.append(sizes);
      body.append(this.btn('🟫 整地', tool?.kind === 'level', () => this.setTool({ kind: 'level' }), '押し始めた所の高さに、なぞった地面をそろえます'));
      body.append(hint(tool?.kind === 'level' ? '右ドラッグでならします' : '右クリックで置きます。右ドラッグでなぞると続けて置けます'));
    } else if (this.tab === 'plant') {
      for (const k of Object.keys(PLANT_NAMES) as PlantKind[]) body.append(this.btn(PLANT_NAMES[k], tool?.kind === 'plant' && tool.plant === k, () => this.setTool({ kind: 'plant', plant: k })));
      body.append(this.btn('🪓 伐採', tool?.kind === 'clear', () => this.setTool({ kind: 'clear' }), 'なぞった所の木と花を消します'));
      body.append(hint(tool?.kind === 'clear' ? '右ドラッグで木と花を消します' : '右ドラッグでまとめて植えます'));
    } else if (this.tab === 'path') {
      body.append(this.btn('🛤 土の道', tool?.kind === 'path', () => this.setTool({ kind: 'path', width: this.pathWidth })));
      const widths = document.createElement('span');
      widths.className = 'sizes';
      for (const [wd, name] of [[1, '細'], [2, '中'], [3, '太']] as [PathWidth, string][]) {
        widths.append(this.btn(name, wd === this.pathWidth, () => {
          this.pathWidth = wd;
          if (tool?.kind === 'path') this.setTool({ kind: 'path', width: wd }); else this.render();
        }, `太さ ${wd} マス`));
      }
      body.append(widths, hint('右ボタンを押したまま、なぞった所が道になります'));
    } else if (this.tab === 'land') {
      const pane = document.createElement('div');
      this.renderLand(pane);
      body.append(pane);
    } else {
      this.renderBuilding(this.buildingPane, tool);
      body.append(this.buildingPane);
    }
    this.el.append(tabs, body);
  }
}

export function hint(text: string) {
  const s = document.createElement('span');
  s.className = 'hint';
  s.textContent = text;
  return s;
}
