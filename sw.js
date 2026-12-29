// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
const prefix = 'form-lab-shell-',
  cacheName = prefix + '0320a'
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
  'intro.js',
  'account.js',
  'dashboard.js',
  'drive.js',
  'google-config.js',
  'media.js',
  'draw.js',
  'engine.js',
  'squat.js',
  'profiles.js',
  'motion.js',
  'movie.js',
  'scenes.js',
  'coach.js',
  'patterns.js',
  'patternCoach.js',
  'examples.js',
  'compare.js',
  'growth.js',
  'personal.js',
  'journal.js',
  'realtime.js',
  'live.js',
  'planner.js',
  'equipment.js',
  'guidePair.js',
  'insight.js',
  'training.js',
  'workout.js',
  'vault.js',
  'dynamics.js',
  'share.js',
  'sessionCompare.js',
  'playback.js',
  'editor.js',
  'views.js',
  'store.js'
].map(x => new URL(x, self.registration.scope).href)
self.addEventListener('install', e =>
  e.waitUntil(
    caches
      .open(cacheName)
      .then(c => c.addAll(shell.map(url => new Request(url, { cache: 'reload' }))))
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
    caches
      .open(cacheName)
      .then(async cache => {
        const hit = await cache.match(r)
        if (hit) return hit
        const response = await fetch(r, { cache: 'no-cache' })
        if (response.ok && !response.redirected) await cache.put(r, response.clone()).catch(() => {})
        return response
      })
      .catch(() => fetch(r))
  )
})
