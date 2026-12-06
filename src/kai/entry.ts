import './style.css';
import { loadGraphics, GRAPHICS_KEY } from './graphics';
import { readGardenRecord } from './gardenStorage';
import { LAMP_KEY, loadLampMode } from './settings';
import { Loading } from './ui/loading';
import { Menus } from './ui/menus';
import { allowsContextMenu } from './ui/contextMenu';

// 本番のブラウザ版はサイト全体をキャッシュする。
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const base = import.meta.env.BASE_URL;
  void navigator.serviceWorker.register(`${base}kai-sw.js`, { scope: base }).catch(() => {});
}

const loadingRoot = document.getElementById('loading');
const loading = new Loading(loadingRoot);
document.addEventListener('contextmenu', (e) => { if (!allowsContextMenu(e.target)) e.preventDefault(); });
let title: Menus | null = null;
let starting = false;

function startGarden(action: 'continue' | 'new') {
  if (starting) return;
  starting = true;
  title?.root.remove();
  title = null;
  document.body.classList.remove('landing', 'title');
  loading.show();
  // 読み込みの表示を描けるよう、次の描画を待ってから 3D を読み込む。
  requestAnimationFrame(() => window.setTimeout(() => {
    void import('./main').then(({ start }) => start(loading, action)).catch((e) => {
      console.error(e);
      loading.fail('うまく始められませんでした。');
    });
  }, 0));
}

if (sessionStorage.getItem('kai:skipTitle')) {
  sessionStorage.removeItem('kai:skipTitle');
  startGarden('continue');
} else {
  const light = !('gpu' in navigator) || (navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 820);
  title = new Menus({
    hasSave: !!readGardenRecord(localStorage),
    continueGarden: () => startGarden('continue'),
    newGarden: () => startGarden('new'),
    readFile: async (text) => {
      const [{ parseCubirium, mergeShelf }, { loadShelf, saveShelf, saveGarden }] = await Promise.all([import('./cubiriumFile'), import('./save')]);
      const file = parseCubirium(text);
      if (!file) return null;
      return () => {
        saveGarden(file.garden);
        saveShelf(mergeShelf(loadShelf(), file.shelf));
        startGarden('continue');
      };
    },
    graphics: () => loadGraphics(localStorage, light),
    setGraphics: (g) => localStorage.setItem(GRAPHICS_KEY, g),
    lamp: () => loadLampMode(localStorage),
    setLamp: (m) => localStorage.setItem(LAMP_KEY, m),
    onTitle: () => {},
  });
  document.body.classList.add('landing');
  document.getElementById('ui')!.append(title.root);
  title.showTitle();
  if (loadingRoot) loadingRoot.hidden = true;
}
