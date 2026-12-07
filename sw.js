/* بيتي – service worker: يخلّي التطبيق يفتح بدون نت.
   لو عدّلت index.html، غيّر رقم النسخة تحت عشان الموبايل يحدّث. */
const V = 'bayti-v33';
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './config.js', './sync.js', './vendor/supabase.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (r.mode === 'navigate') {
    // الصفحة: النت الأول، ولو مفيش نت من الكاش
    e.respondWith(fetch(r).then(res => { const c = res.clone(); caches.open(V).then(x => x.put('./index.html', c)); return res; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  // الإعدادات وكود المزامنة: النت الأول عشان أي تعديل يوصل فورًا
  if (u.origin === location.origin && /\/(config|sync)\.js$/.test(u.pathname)) {
    e.respondWith(fetch(r).then(res => { if (res && res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); } return res; }).catch(() => caches.match(r)));
    return;
  }
  // موديل إزالة الخلفية (ملفات كبيرة): من الكاش أولاً ومن غير تحديث في الخلفية
  if (/(^|\.)(cdn\.jsdelivr\.net|staticimgly\.com)$/.test(u.hostname)) {
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res && res.ok && res.status === 200) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); } return res; })));
    return;
  }
  // باقي الملفات (أيقونات، خط، مكتبة السكان): من الكاش وتتحدّث في الخلفية
  const ok = u.origin === location.origin || /(^|\.)((cdnjs\.cloudflare\.com)|(fonts\.googleapis\.com)|(fonts\.gstatic\.com))$/.test(u.hostname);
  if (!ok) return;
  e.respondWith(
    caches.match(r).then(hit => {
      const net = fetch(r).then(res => { if (res && (res.ok || res.type === 'opaque')) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); } return res; }).catch(() => hit);
      return hit || net;
    })
  );
});
