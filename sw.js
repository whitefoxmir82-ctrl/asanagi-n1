/* 朝凪日本語学院 PWA service worker（工單 v1.3 第 4 階段）
 *
 * 分層快取，理由寫在各層：
 *   shell —— 引擎本體與 manifest／icons。改版就要整批換掉，所以走 network-first：
 *             有網路時拿新的並更新快取，離線才吃舊的。這樣使用者不會卡在舊版引擎上。
 *   content —— content/ 下的 JSON（劇本、題庫、文法、設定）。和引擎同批發布，改動頻率一樣，
 *             但檔案多又大，走 stale-while-revalidate：先給快取讓畫面立刻出來，背景再更新。
 *   media —— audio/（預錄語音）與 art/（立繪）。內容一旦發布就不會改（改了會換檔名），
 *             走 cache-first，而且**不預先下載**：第一次播到哪一句才存哪一句，
 *             免得一開 App 就灌爆行動網路（全部語音超過一百 MB）。
 *
 * 版本換號：改 CACHE_VERSION 就會在 activate 時清掉舊版快取。
 */
// v2（2026-10-06）：立繪肩膀留白重生後沿用原檔名，media 層 cache-first 會一直給舊圖，所以換號清快取
const CACHE_VERSION = 'v2';
const SHELL = `n1quiz-shell-${CACHE_VERSION}`;
const CONTENT = `n1quiz-content-${CACHE_VERSION}`;
const MEDIA = `n1quiz-media-${CACHE_VERSION}`;
const ALL = [SHELL, CONTENT, MEDIA];

// 安裝時只預抓外殼與一定用得到的 content（其餘等用到再抓）。
// **每個檔案要存進 layerOf() 判給它的那一層**：以前全部塞進 SHELL，但讀 content/ 時只查 CONTENT，
// 於是「預抓成功卻離線讀不到」（2026-09-26 程式驗證 中-7 實測 OFFLINE_CONFIG_REJECT）。
const PRECACHE = [
  './',
  'engine/index.html',
  'manifest.webmanifest',
  'content/config.json',
  'content/characters.json',
  'content/grammar.json',
  'content/bank.json',
];

// 首次離線也要開得起來，所以連第一章的劇本一起預抓。章節 id 不寫死在 sw 裡，
// 安裝時讀 config.json 的 chapters[0]（讀不到就跳過，安裝不因此失敗）。
async function firstChapterUrl() {
  try {
    const res = await fetch('content/config.json', {cache: 'reload'});
    if (!res.ok) return null;
    const cfg = await res.json();
    const first = Array.isArray(cfg.chapters) ? cfg.chapters[0] : null;
    return typeof first === 'string' && first ? `content/script/${first}.json` : null;
  } catch (err) {
    console.warn('[sw] 讀 config.json 失敗，第一章的劇本不預抓', err);
    return null;
  }
}

async function precacheOne(url) {
  try {
    const res = await fetch(url, {cache: 'reload'});
    if (!res || !res.ok) throw new Error(`HTTP ${res && res.status}`);
    const cache = await caches.open(layerOf(new URL(url, self.location.href)));
    await cache.put(url, res);
  } catch (err) {
    // 個別檔案抓失敗不要讓整個安裝失敗（例如還沒產生 icons）
    console.warn('[sw] 預抓失敗', url, err);
  }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const first = await firstChapterUrl();
    const urls = first ? [...PRECACHE, first] : PRECACHE;
    await Promise.all(urls.map(precacheOne));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('n1quiz-') && !ALL.includes(key)) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

function layerOf(url) {
  if (url.pathname.includes('/audio/') || url.pathname.includes('/art/')) return MEDIA;
  if (url.pathname.includes('/content/')) return CONTENT;
  return SHELL;
}

// 快取寫入一律接住拒絕：配額滿或 opaque response 會讓 cache.put 拋錯，
// 沒接住就是一個沒人處理的 Promise rejection（2026-09-26 程式驗證 中-8）。
function put(cache, request, res) {
  return cache.put(request, res).catch(err => console.warn('[sw] 快取寫入失敗', request.url, err));
}

// 向伺服器確認最新版：一律 cache:'no-cache'（沒變就 304，成本很低）。
// 原本直接 fetch(request)，瀏覽器的 HTTP 快取會依 Last-Modified 推算「還新鮮」而回舊檔，
// 結果「網路優先」實際上拿到的還是舊引擎——2026-10-04 修完正解範讀後，Chrome 實測頁面仍跑舊的 makeLine。
// 導覽請求（mode:'navigate'）不能帶 init 重建 Request（會丟 TypeError），所以改用網址字串。
function fetchFresh(request) {
  return fetch(request.mode === 'navigate' ? request.url : request, {cache: 'no-cache'});
}

async function networkFirst(event, request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetchFresh(request);
    if (res && res.ok) event.waitUntil(put(cache, request, res.clone()));
    return res;
  } catch (err) {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw err;
  }
}

async function staleWhileRevalidate(event, request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  const fresh = fetchFresh(request).then(async res => {
    if (res && res.ok) await put(cache, request, res.clone());
    return res;
  }).catch(err => {
    if (!hit) throw err;
    console.warn('[sw] 背景更新失敗，沿用快取', request.url, err);
    return hit;
  });
  // 先回快取、背景繼續更新——但那個背景工作要交給 waitUntil，
  // 否則回應一送出，事件就可能被瀏覽器結束，更新做一半
  if (hit) {
    event.waitUntil(fresh);
    return hit;
  }
  return fresh;
}

async function cacheFirst(event, request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res && res.ok) event.waitUntil(put(cache, request, res.clone()));
  return res;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // 外部資源（來源頁的連結）不攔
  const layer = layerOf(url);
  if (layer === MEDIA) event.respondWith(cacheFirst(event, req, MEDIA));
  else if (layer === CONTENT) event.respondWith(staleWhileRevalidate(event, req, CONTENT));
  else event.respondWith(networkFirst(event, req, SHELL));
});
