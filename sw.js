// Service worker: เก็บไฟล์แอพไว้ในเครื่อง เปิดได้แม้ออฟไลน์
// ถ้าแก้ไฟล์แอพแล้วอัพโหลดใหม่ ให้เปลี่ยนเลข VERSION เพื่อบังคับอัปเดต
const VERSION = 'v201';
const CACHE = 'money-app-' + VERSION;
// the slip reader (ocr/, about 11 MB) has its own cache that survives app updates; bump OCR_CACHE only when ocr/ changes
const OCR_CACHE = 'lemoney-ocr-1';
const FILES = [
  './', './index.html', './style.css', './webui.css', './app.js', './webui.js', './qrcode.min.js', './avatars.js', './symbols.js', './i18n.js', './firebase.js',
  './auth-google.png', './auth-icons.png',
  './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== OCR_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  // ไม่แตะคำขอไป Google Apps Script (ข้ามโดเมน) — ให้ไปเน็ตตรง ๆ
  if (req.method !== 'GET' || url.origin !== location.origin) return;

  // the slip reader's files never change under the same name: cache first, downloaded once
  if (url.pathname.includes('/ocr/')) {
    e.respondWith(caches.open(OCR_CACHE).then(c => c.match(req).then(hit => hit || fetch(req).then(res => { if (res && res.ok) c.put(req, res.clone()); return res; }))));
    return;
  }

  // network first (friends always get the newest version when online), cached copy when offline
  e.respondWith(
    fetch(req).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match('./index.html')))
  );
});
