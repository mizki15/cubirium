/**
 * 「眺める」と「つくる」の切り替え（画面の右上。Tab でも）。その右に UI なしとキャプチャ
 */
import { icon, type IconName } from './icon';

export type Mode = 'view' | 'build';

export function createModeSwitch(onChange: (m: Mode) => void, extras: { icon: IconName; title: string; onclick: () => void }[] = []) {
  const el = document.createElement('div');
  el.className = 'modes panel';
  const mk = (m: Mode, label: string) => {
    const b = document.createElement('button');
    b.append(icon(m), label);
    b.onclick = () => set(m);
    return b;
  };
  const view = mk('view', '眺める'), build = mk('build', 'つくる');
  el.append(view, build);
  for (const x of extras) {
    const b = document.createElement('button');
    b.append(icon(x.icon));
    b.title = x.title;
    b.className = 'iconBtn';
    b.onclick = x.onclick;
    el.append(b);
  }
  let now: Mode = 'view';
  const set = (m: Mode) => {
    now = m;
    view.classList.toggle('on', m === 'view');
    build.classList.toggle('on', m === 'build');
    onChange(m);
  };
  /** 眺める ⇄ つくる（Tab） */
  const toggle = () => set(now === 'view' ? 'build' : 'view');
  return { el, set, toggle, get mode() { return now; } };
}
