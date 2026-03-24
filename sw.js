// sw.js - 알바냥 Pro Service Worker
const CACHE_NAME = 'albanyang-pro-v3';
const STATIC_FILES = [
  '/',
  '/index.html',
  '/css/main.css',
  '/js/premium.js',
  '/js/attendance.js',
  '/js/salary.js',
  '/js/budget.js',
  '/js/backup.js',
  '/js/main.js',
  '/manifest.json',
];

// 설치: 정적 파일 캐시
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(STATIC_FILES))
      .then(() => self.skipWaiting())
  );
});

// 활성화: 오래된 캐시 삭제
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Fetch: 캐시 우선, 네트워크 폴백
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(cached => {
      if (cached) return cached;
      return fetch(e.request).then(res => {
        if (res.ok && e.request.url.startsWith(self.location.origin)) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(e.request, clone));
        }
        return res;
      }).catch(() => cached || new Response('오프라인', { status: 503 }));
    })
  );
});
