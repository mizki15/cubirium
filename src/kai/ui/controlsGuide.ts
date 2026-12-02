/**
 * 画面の右下の、簡単な操作方法（背景なし）。マウスのボタンとキーの絵で示す。眺める・つくるで中身が変わる
 */
import { icon, type IconName } from './icon';

type Part = { mouse: IconName } | { key: string } | '+' | '/';
export type GuideRow = [Part[], string];

const k = (key: string): Part => ({ key });
const m = (mouse: IconName): Part => ({ mouse });

/** 両方のモードに出す行 */
const COMMON: GuideRow[] = [
  [[m('mouse-left')], '視点を回す'],
  [[m('mouse-left'), '+', k('Shift'), '/', m('mouse-middle')], '平行移動'],
  [[m('mouse-wheel')], '寄る・離れる'],
];
export const GUIDE: Record<'view' | 'build', GuideRow[]> = {
  view: [
    ...COMMON,
    [[k('W'), k('A'), k('S'), k('D')], '前後左右へ'],
    [[m('mouse-right'), m('mouse-right')], '動物を運ぶ（ダブルクリック）'],
    [[m('mouse-left')], 'ランプを点ける・消す（ランプの上で）'],
    [[k('Tab')], 'つくるへ'],
    [[k('H'), '/', k('P')], 'UI なし／キャプチャ'],
    [[k('Esc')], 'メニュー'],
  ],
  build: [
    ...COMMON,
    [[m('mouse-right')], '設置・破壊・選択・運搬'],
    [[k('R')], '向きを変える'],
    [[k('Ctrl'), '+', k('Z'), '/', k('Y')], '取り消し・やり直し'],
    [[k('Tab')], '眺めるへ'],
    [[k('Esc')], '手放す・メニュー'],
  ],
};

export class ControlsGuide {
  readonly el = document.createElement('div');

  constructor() {
    this.el.className = 'guide';
    this.el.setAttribute('aria-label', '操作方法');
    this.set('view');
  }

  set(mode: 'view' | 'build') {
    this.el.replaceChildren(...GUIDE[mode].map(([parts, text]) => {
      const row = document.createElement('div');
      const keys = document.createElement('span');
      keys.className = 'keys';
      for (const p of parts) {
        if (p === '+' || p === '/') { const s = document.createElement('span'); s.className = 'sep'; s.textContent = p; keys.append(s); }
        else if ('mouse' in p) keys.append(icon(p.mouse, 'mouse'));
        else { const kb = document.createElement('kbd'); kb.textContent = p.key; keys.append(kb); }
      }
      const t = document.createElement('span');
      t.className = 'what';
      t.textContent = text;
      row.append(keys, t);
      return row;
    }));
  }
}
