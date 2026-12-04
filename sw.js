/* SushiFit — copia local de la app para que abra sin conexión.
   Con señal siempre se usa la versión de la red; la copia es solo el respaldo. */
const CACHE = 'sushifit-v1';

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    try {
      /* Lee la página y guarda todo lo que ella referencia, con su misma versión. */
      const r = await fetch('./', { cache: 'no-cache' });
      const html = await r.clone().text();
      await c.put('./', r);
      const urls = [...html.matchAll(/(?:href|src)="([^"#:]+)"/g)].map(m => m[1]);
      await Promise.all([...new Set([...urls, 'assets/bg.jpg'])].map(u => c.add(u).catch(() => {})));
    } catch (err) { /* sin red al instalar: se llenará al navegar */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

const espera = ms => new Promise((_, rechazar) => setTimeout(() => rechazar(new Error('red lenta')), ms));

async function redPrimero(req) {
  const c = await caches.open(CACHE);
  const red = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; });
  red.catch(() => {});
  try {
    return await Promise.race([red, espera(4000)]);
  } catch (err) {
    const guardado = (await c.match(req)) || (await c.match(req, { ignoreSearch: true })) ||
      (req.mode === 'navigate' ? await c.match('./') : null);
    return guardado || red.catch(() => Response.error());
  }
}

async function cachePrimero(req) {
  const c = await caches.open(CACHE);
  const guardado = await c.match(req);
  if (guardado) return guardado;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') c.put(req, r.clone());
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) e.respondWith(redPrimero(req));
  else if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) e.respondWith(cachePrimero(req));
});
