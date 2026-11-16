/* NurTech: network-only business data; no offline write queue and no private cache. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || event.request.mode !== 'navigate') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(fetch(event.request).catch(() => new Response(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ghiyaro · Offline</title><style>body{font:17px -apple-system,system-ui,sans-serif;background:#f5f6f7;color:#202523;margin:0;padding:32px;line-height:1.7}main{max-width:520px;margin:10vh auto;background:white;border-radius:24px;padding:28px}a{display:inline-block;background:#17694f;color:white;padding:12px 22px;border-radius:14px;text-decoration:none}@media(prefers-color-scheme:dark){body{background:#121715;color:#eff3f0}main{background:#1c2420}}</style></head><body><main><h1>غيارو · Ghiyaro</h1><p>لا يوجد اتصال. أعد الاتصال لعرض الأسعار والرسائل. لم يتم إرسال أي طلب من هذه الشاشة.</p><p lang="en" dir="ltr">You are offline. Reconnect to view prices and messages. No request was sent from this screen.</p><p lang="ru" dir="ltr">Нет подключения. Подключитесь к интернету, чтобы увидеть цены и сообщения. С этого экрана ничего не отправлено.</p><a href="/">إعادة المحاولة · Retry · Повторить</a></main></body></html>`, {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
