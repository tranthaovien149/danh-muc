/* Chỉ lưu khung trang để mở nhanh. Không lưu số liệu (yêu cầu POST tới API không đi qua bộ đệm). */
const CACHE = 'danhmuc-v3';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', e => {
  self.skipWaiting();   // bản mới dùng ngay, không đợi đóng hết trang
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // mạng trước để luôn nhận bản mới, mất mạng thì dùng bản đã lưu
  // 'no-cache': luôn hỏi lại máy chủ, bỏ qua thời hạn 10 phút của GitHub Pages
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request)));
});
