/**
 * 画面のアイコン（src/kai/ui/icons/*.svg。gpt-6.2-sol が描いた線画。色は文字の色 currentColor）。
 * 名前で呼ぶ。SVG が無い名前は、仮に絵文字を出す
 */
const files = import.meta.glob('./icons/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const SVG = new Map(Object.entries(files).map(([p, svg]) => [p.replace(/^.*\/(.*)\.svg$/, '$1'), svg]));

const FALLBACK: Record<string, string> = {
  view: '👀', build: '🛠', fullscreen: '⛶', camera: '📷', ai: '✨', close: '✕', site: '📐', check: '✓', warn: '△', wait: '⏳',
  pause: '⏸', play: '▶', paw: '🐾', move: '✋', trash: '🗑', house: '🏠', lamp: '💡', rabbit: '🐇', clock: '🕰', sprout: '🌱',
  gear: '⚙', book: '📖', back: '←', next: '→', hill: '⛰', water: '💧', level: '▱', raise: '⬆', dig: '⬇', broadleaf: '🌳',
  conifer: '🌲', flower: '🌷', axe: '🪓', 'path-dirt': '🟫', 'path-gravel': '⚪', 'path-cobble': '🪨', 'path-plank': '🪵',
  'path-brick': '🧱', rect: '▭', ellipse: '◯', brush: '🖌', eraser: '🧽', export: '⇪', import: '⇩', 'key-copy': '⧉',
  mouse: '🖱', 'mouse-left': '🖱', 'mouse-right': '🖱', 'mouse-middle': '🖱', 'mouse-wheel': '🖱',
};

export type IconName = keyof typeof FALLBACK;

/** アイコンの要素（<span class="icon">） */
export function icon(name: IconName, cls = ''): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = `icon ${cls}`.trim();
  const svg = SVG.get(name);
  if (svg) s.innerHTML = svg;
  else s.textContent = FALLBACK[name] ?? '';
  s.setAttribute('aria-hidden', 'true');
  return s;
}

/** アイコンと文字のボタンの中身 */
export function labeled(name: IconName, text: string): (Node | string)[] {
  return text ? [icon(name), text] : [icon(name)];
}

export const hasIcon = (name: string) => SVG.has(name);
