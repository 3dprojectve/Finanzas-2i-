// Service worker de 3dproject.ve Finanzas.
// Debe subirse en la MISMA carpeta que index.html.
// Cambia el número de versión cuando quieras forzar que todos los teléfonos descarguen todo de nuevo.
const VERSION = '3dp-v47';
// Las librerías se guardan aparte y sobreviven a las actualizaciones de la app
const LIBS = '3dp-libs-1';

// Librerías que nunca cambian (tienen la versión en la dirección): se guardan una vez y se sirven desde el teléfono.
const STATIC_HOSTS = [
  'www.gstatic.com',        // Firebase
  'cdnjs.cloudflare.com',   // Font Awesome y jsPDF
  'cdn.jsdelivr.net',       // tipografía del PDF
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

// Versión de los archivos de la app (la cambia nueva-version.py junto con index.html)
const APP_VER = '2027.01.35';
const APP_FILES = ['./', 'app.css?v=' + APP_VER, 'app.js?v=' + APP_VER, 'logo-3dp.png?v=' + APP_VER, 'logo-3dp-icon.png?v=' + APP_VER];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(APP_FILES)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== LIBS).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const cacheable = r => r && (r.ok || r.type === 'opaque');

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // Lo que se pide expresamente "sin copia" (la búsqueda de versión nueva) va directo a internet y no se guarda.
  if (req.cache === 'no-store') return;
  const url = new URL(req.url);

  // 1) Librerías externas: primero la copia del teléfono; si no existe, se descarga y se guarda.
  if (STATIC_HOSTS.includes(url.hostname)) {
    e.respondWith(
      caches.open(LIBS).then(c =>
        c.match(req).then(hit => hit || fetch(req).then(res => {
          if (cacheable(res)) c.put(req, res.clone());
          return res;
        }))
      )
    );
    return;
  }

  // 2) Archivos con versión en la dirección (app.js?v=…): nunca cambian, se sirven desde el teléfono sin preguntar a internet.
  //    Al guardar uno nuevo se borran las versiones viejas del mismo archivo.
  if (url.origin === self.location.origin && url.searchParams.has('v')) {
    e.respondWith(
      caches.open(VERSION).then(c =>
        c.match(req).then(hit => hit || fetch(req).then(res => {
          if (res && res.ok) {
            c.put(req, res.clone());
            c.keys().then(ks => ks.forEach(k => { const u = new URL(k.url); if (u.pathname === url.pathname && u.search !== url.search) c.delete(k); }));
          }
          return res;
        }))
      )
    );
    return;
  }

  // 3) La app (index.html y archivos propios): se muestra la copia guardada al instante
  //    y se actualiza en segundo plano para la próxima apertura.
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.open(VERSION).then(c =>
        c.match(req, { ignoreSearch: req.mode === 'navigate' }).then(hit => {
          const net = fetch(req).then(res => {
            if (cacheable(res)) c.put(req, res.clone());
            return res;
          }).catch(() => hit);
          if (hit) { e.waitUntil(net); return hit; }
          return net;
        })
      )
    );
    return;
  }

  // 4) Todo lo demás (datos de Firebase, tasas del dólar) va directo a internet, sin guardarse aquí.
});

// ── Avisos con la app cerrada: llegan cifrados desde el servidor del cotizador ──
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { t: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(String(d.t || '3dproject.ve'), {
    body: String(d.b || ''), tag: String(d.tag || 'aviso'), icon: 'icono-192.png?v=2', badge: 'icono-192.png?v=2',
    data: { url: typeof d.url === 'string' && d.url.startsWith('./') ? d.url : './' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data && e.notification.data.url || './', self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ls => {
    for (const c of ls) if (c.url.startsWith(self.registration.scope) && 'focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); }
    return clients.openWindow(url);
  }));
});
