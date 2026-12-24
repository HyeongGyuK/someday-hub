// 공유 허브 — 오프라인 대비 (이 파일은 킹키부츠·썸데이가 똑같아요. 공연 이름은 show.js)
// 인터넷이 되면 항상 서버의 최신 파일을 받고(그때 한 부 저장), 인터넷이 안 될 때만 저장해 둔 걸 보여줘요.
// 그래서 예전 버전이 붙잡히는 일이 없어요. 음원·악보·녹음은 각 페이지가 기기 저장소에 따로 보관해요.
try { importScripts('show.js'); } catch (e) {}
const SP = (self.SHOW && self.SHOW.store) || '';   // 같은 주소(hyeonggyuk.github.io)의 다른 공연 허브와 저장소가 섞이지 않게
const CACHE = SP + 'kb-hub-v1';   // 이름은 그대로 (저장해 둔 정리본을 다시 받지 않게)
const LIBS = /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com)\//;   // 글꼴만 (외부 도구 파일은 브라우저에 맡겨요)

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'index.html', 'app.js', 'config.js', 'show.js', 'scriptlib.js', 'manifest.webmanifest', 'icon-192.png']).catch(() => {})));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(SP + 'kb-hub') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same && !LIBS.test(req.url)) return;          // 구글 시트·드라이브 요청은 건드리지 않아요
  if (!same) {                                        // 글꼴: 저장본이 있으면 바로, 없으면 받아서 저장
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req); if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r;
    }));
    return;
  }
  // 동선·대본 정리본(6MB)은 저장해 둔 걸 바로 열고, 뒤에서 새 버전을 받아 다음에 쓰게 해요
  // (?v= 없이 부르는 대사 연습의 대본 읽기는 아래 일반 규칙: 항상 최신, 안 되면 저장본)
  if (/\/staging\.html$/.test(url.pathname) && url.searchParams.get('v')) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(req);   // 같은 버전(?v=)이 저장돼 있으면 바로
      const net = fetch(req.url, { cache: 'no-cache' }).then(async r => {
        if (r.ok) {
          await c.put(req, r.clone());
          // 예전 버전 정리본(?v=다른 숫자)은 지워서 휴대폰 저장공간을 아껴요
          (await c.keys()).forEach(k => { const u = new URL(k.url); if (/\/staging\.html$/.test(u.pathname) && u.searchParams.get('v') && k.url !== req.url) c.delete(k); });
        }
        return r;
      });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net.catch(async () => (await c.match(req, { ignoreSearch: true })) || Response.error());   // 새 버전이면 받아오고, 인터넷이 없으면 예전 버전이라도
    })());
    return;
  }
  e.respondWith((async () => {
    try {
      const r = req.mode === 'navigate' ? await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : await fetch(req, { cache: 'no-cache' });
      if (r.ok) { const c = await caches.open(CACHE); c.put(req, r.clone()); }
      return r;
    } catch (err) {
      const c = await caches.open(CACHE);
      return (await c.match(req)) || (await c.match(req, { ignoreSearch: true })) ||
        (req.mode === 'navigate' ? (await c.match('index.html')) : undefined) || Response.error();
    }
  })());
});
