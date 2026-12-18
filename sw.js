/* 면접픽 웹 v1.3.1 — 오프라인 앱 셸 캐시 (서비스 워커) */
const CACHE = 'myeonjeop-pick-web-v1.3.1';
const CORE = [
  './', './index.html', './styles.css', './app.js',
  './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; /* 폰트 CDN 등 외부는 네트워크로 */
  /* 오디오 Range 요청(Safari 등)은 그대로 네트워크로 */
  if (req.headers.has('range')) return;

  const isShell = /\.(?:css|js|html|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/') || req.mode === 'navigate';
  if (isShell){
    /* 앱 셸(HTML·JS·CSS)은 네트워크 우선 — 새 배포가 바로 반영되고, 오프라인일 때만 캐시로 폴백 */
    event.respondWith(
      fetch(req).then(res => {
        if (res && res.ok && (url.pathname.endsWith('.css') || url.pathname.endsWith('.js') || url.pathname.endsWith('.html') || url.pathname.endsWith('.webmanifest') || url.pathname.endsWith('/'))){
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
    );
    return;
  }

  /* 오디오 등 정적 자산은 캐시 우선 */
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        if (res && res.ok && url.pathname.endsWith('.mp3')){
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
