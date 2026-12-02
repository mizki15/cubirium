/**
 * 置く前に確かめる帯（画面の下）：「〜を置きます」と、置けない時はその理由、「ここに置く」「やめる」。
 * 半透明の見本（view/buildingPreview.ts）を見ながら答える。Esc は「やめる」
 */
import { icon } from './icon';

export class ConfirmPlace {
  readonly el = document.createElement('div');
  private done: ((ok: boolean) => void) | null = null;

  constructor(uiRoot: HTMLElement) {
    this.el.className = 'confirmPlace panel';
    this.el.hidden = true;
    uiRoot.append(this.el);
  }

  get open() { return !!this.done; }

  /** why：置けない理由（置ける時は null）。置けない時は「ここに置く」を押せない */
  ask(text: string, why: string | null, done: (ok: boolean) => void) {
    this.done = done;
    const msg = document.createElement('span');
    msg.textContent = why ? `${text}が、置けません：${why}` : `${text}。半透明の姿で確かめてください`;
    if (why) msg.className = 'bad';
    const yes = document.createElement('button');
    yes.append(icon('site'), 'ここに置く');
    yes.className = 'primary';
    yes.disabled = !!why;
    yes.onclick = () => this.answer(true);
    const no = document.createElement('button');
    no.textContent = why ? '戻る' : 'やめる';
    no.onclick = () => this.answer(false);
    this.el.replaceChildren(msg, yes, no);
    this.el.hidden = false;
  }

  answer(ok: boolean) {
    const f = this.done;
    this.done = null;
    this.el.hidden = true;
    f?.(ok);
  }
}
