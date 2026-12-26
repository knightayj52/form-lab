// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
const prefix = 'form-lab-shell-',
  cacheName = prefix + '071a'
const shell = [
  '',
  'index.html',
  'style.css',
  'squat.webp',
  'mark.svg',
  'manifest.webmanifest',
  'icon192.png',
  'icon512.png',
  'app.js',
  'media.js',
  'draw.js',
  'engine.js',
  'squat.js',
  'profiles.js',
  'motion.js',
  'movie.js',
  'coach.js',
  'compare.js',
  'views.js',
  'store.js'
].map(x => new URL(x, self.registration.scope).href)
self.addEventListener('install', e =>
  e.waitUntil(
    caches
      .open(cacheName)
      .then(c => c.addAll(shell))
      .then(() => self.skipWaiting())
  )
)
self.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  )
)
self.addEventListener('fetch', e => {
  const r = e.request
  if (r.method !== 'GET' || r.headers.has('Authorization') || !shell.includes(r.url)) return
  e.respondWith(
    fetch(r, { cache: 'no-cache' })
      .then(async response => {
        if (response.ok && !response.redirected) {
          const c = await caches.open(cacheName)
          await c.put(r, response.clone())
        }
        return response
      })
      .catch(() => caches.match(r))
  )
})
