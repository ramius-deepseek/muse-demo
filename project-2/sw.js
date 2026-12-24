/* 우주 탐사대 대작전 서비스 워커: 오프라인 캐시 (PWA) */
const CACHE = "space-expedition-v11";
const ASSETS = [
  "./", "./index.html", "./styles.css", "./script.js",
  "./vendor/matter.min.js", "./manifest.webmanifest",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-512.png",
];
self.addEventListener("install", event => {
  /* 파일 하나가 없어도(예: 아이콘 미배포) 설치 전체가 실패하지 않게 개별 캐시 */
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => Promise.allSettled(ASSETS.map(url => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  /* 페이지·CSS·JS는 네트워크 우선: 새 버전 배포 시 구버전 캐시 화면이 남지 않는다.
     오프라인이면 캐시로 폴백. 아이콘·라이브러리 등 나머지는 캐시 우선 + 백그라운드 갱신 */
  const freshFirst = event.request.mode === "navigate" ||
    /\.(html|css|js)$/.test(url.pathname) || url.pathname.endsWith("/");
  event.respondWith(
    caches.match(event.request).then(cached => {
      const network = fetch(event.request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => cached);
      return freshFirst ? network.then(r => r || cached) : (cached || network);
    })
  );
});
