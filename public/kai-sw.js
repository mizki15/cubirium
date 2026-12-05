/**
 * 箱庭・改のサービスワーカー（キャッシュ）。本番のビルドの時だけ登録する（src/kai/main.ts）。
 * 今の版と同じサイトでは改のページ（/kai〜）だけを受け持ち、今の版のページ（/ や /index.html）は受け持たない。
 * Cubirium だけのサイトでは、サイト全体を受け持つ
 *
 * - /assets/（ビルドで名前に番号が付くプログラム・CSS）：一度取ったらキャッシュから出す（中身が変われば名前も変わる）
 * - /textures/・/hdri/・/fx/・/models/*.glb（画像と模型）：一度取ったらキャッシュから出す（取り直さない）
 * - ページ（/kai.html。Cubirium だけのサイトでは / と /index.html）と模型の一覧（/models/models.json）：まずネットから（更新や、届いた模型がすぐ読まれるように）。
 *   つながらない時はキャッシュから
 * 画像や模型を同じ名前のまま差し替えた時と、決まりを変えた時は、CACHE の番号を上げる（古いキャッシュは消える）
 */
const CACHE = 'kai-static-v4';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('kai-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

/** 取れた（200 の）返事だけキャッシュに入れる */
async function put(req, res) {
  if (res && res.ok && res.type === 'basic') {
    const c = await caches.open(CACHE);
    await c.put(req, res.clone());
  }
  return res;
}

async function cacheFirst(req) {
  const hit = await caches.match(req);
  return hit ?? put(req, await fetch(req));
}

async function networkFirst(req) {
  try {
    return await put(req, await fetch(req));
  } catch {
    return (await caches.match(req)) ?? Response.error();
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  if (p === '/kai.html' || p === '/kai' || p === '/' || p === '/index.html' || p === '/models/models.json') e.respondWith(networkFirst(req));
  else if (p.startsWith('/assets/') || /^\/(textures|hdri|models|fx)\//.test(p)) e.respondWith(cacheFirst(req));
});
