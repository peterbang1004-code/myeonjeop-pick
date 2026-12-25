/* 면접픽 웹 v1.6.2 — 앱 셸 Network-First 캐시 (서비스 워커) · v1.6 캐시 자동 정리 */
const CACHE = 'myeonjeop-pick-web-v1.6.2';
const OLD_CACHES = ['myeonjeop-pick-web-v1.6.1', 'myeonjeop-pick-web-v1.6', 'myeonjeop-pick-web-v1.5.3', 'myeonjeop-pick-web-v1.5.2', 'myeonjeop-pick-web-v1.5.1', 'myeonjeop-pick-web-v1.5.0', 'myeonjeop-pick-web-v1.4.18'];
const CORE = [
  './', './index.html', './styles.css', './app.js', './v15.js', './live.js',
  './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png',
  './assets/picky-coach.png', './assets/pickmon.png', './assets/exec-male.png', './assets/exec-female.png', './assets/picky-poster.jpg'
];
/* v1.4.14 — 앱 셸(index.html·app.js·styles.css·v15.js·live.js·./)은 항상 Network-First:
   네트워크 성공 시 최신본 즉시 사용 + 캐시 갱신, 오프라인일 때만 캐시 폴백 */
const NETWORK_FIRST = ['./', './index.html', './app.js', './v15.js', './styles.css', './manifest.webmanifest'];

function isNetworkFirst(req, url){
  if (req.mode === 'navigate') return true;
  if (NETWORK_FIRST.includes(url.pathname) || url.pathname.endsWith('/')) return true;
  return /\.(?:html|js|css|webmanifest)$/.test(url.pathname);
}

function netFetch(req){
  /* v1.5.1 — 종전의 ‘저장 안 함’ 캐시 옵션은 HTTP 캐시·ETag 조건부 요청(304)까지 버려서
     앱을 열 때마다 app.js(645KB)·v15.js·CSS 수백 KB 를 매번 새로 받았다(모바일 체감 버퍼링).
     cache:'no-cache' 는 서버에 항상 재검증하되 변함없으면 304(본문 0)로 끝나고, 배포 즉시 새 본을 받는다. */
  try { return fetch(req, { cache: 'no-cache' }); }
  catch(e){ return fetch(req); }
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => Promise.all(CORE.map(u =>
        fetch(new Request(u, { cache: 'reload' }))
          .then(res => { if (res && res.ok) return cache.put(u, res); })
          .catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && (k.indexOf('myeonjeop-pick-web-') === 0 || OLD_CACHES.includes(k))).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; /* 폰트 CDN · 보안 API(workers.dev) 등 외부는 네트워크로만 — 민감 API 응답은 캐시하지 않는다 */
  /* 오디오 Range 요청(Safari 등)은 그대로 네트워크로 */
  if (req.headers.has('range')) return;

  if (isNetworkFirst(req, url)){
    /* 앱 셸: 네트워크 우선 → 성공 시 캐시 갱신, 실패(오프라인) 시에만 캐시 폴백 */
    event.respondWith(
      netFetch(req).then(res => {
        if (res && res.ok){
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit =>
        hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
    );
    return;
  }

  /* 오디오·오프닝 클립 등 정적 자산은 캐시 우선 (v1.4.14: intro-*.mp4 는 CORE 프리캐시에 넣지 않고 첫 재생 때만 캐시) */
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        if (res && res.ok && (url.pathname.endsWith('.mp3') || url.pathname.endsWith('.mp4'))){
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
