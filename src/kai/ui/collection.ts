/**
 * 建物のコレクション（つくるモードの時、画面の左）。棚の建物を大きな見本の絵で並べ、名前はその下に小さく出す。
 * 押すとその建物を置く道具になる。上には「AIと建物を作る」（場所を選んでから頼む）、その下に小さく「設計のみ」（場所なしで頼む文を作る）
 */
import type { ShelfStore } from '../shelfStore';
import type { Tool } from './shelf';
import { thumbFor } from './aiPanel';
import { icon } from './icon';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...kids);
  return e;
}

/** 見本の絵の大きさ（画素） */
export const THUMB = 120;

export interface CollectionDeps {
  shelf: ShelfStore;
  current: () => Tool | null;
  pick: (designId: string) => void;
  /** 棚から消す（置いた分も片付ける） */
  remove: (designId: string) => void;
  askSite: () => void;
  askAi: () => void;
}

export class Collection {
  readonly el = el('aside', { className: 'collection panel' });

  constructor(private d: CollectionDeps) {
    d.shelf.onChange(() => this.render());
    this.render();
  }

  render() {
    const cur = this.d.current();
    const items = this.d.shelf.items.map((it) => {
      const on = cur?.kind === 'building' && cur.designId === it.id;
      const del = el('button', { className: 'del', textContent: '×', title: '棚から消す（置いた分も片付けます）', onclick: (e: MouseEvent) => { e.stopPropagation(); this.d.remove(it.id); } });
      return el('div', { className: on ? 'card on' : 'card', title: `${it.name}（${it.design.cubes.length} 個の部品）`, onclick: () => this.d.pick(it.id) },
        el('img', { src: thumbFor(it.design, THUMB), alt: '', width: THUMB, height: THUMB }),
        el('span', { className: 'name' }, it.name),
        del);
    });
    this.el.replaceChildren(
      el('h2', {}, '建物'),
      el('div', { className: 'ask' },
        el('button', { className: cur?.kind === 'site' ? 'make on' : 'make', title: '建てる場所と高さを選んでから、何を作るかを AI に頼みます', onclick: () => this.d.askSite() }, icon('ai'), 'AIと建物を作る'),
        el('button', { className: 'only', title: '場所を選ばずに、建物の設計だけを AI に頼みます', onclick: () => this.d.askAi() }, '設計のみ')),
      el('div', { className: 'grid' }, ...items),
      ...(items.length ? [] : [el('p', { className: 'hint' }, 'まだ建物がありません。「AIと建物を作る」から作りましょう')]),
    );
  }
}
