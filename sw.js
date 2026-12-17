'use strict';
// Tiene una copia dell'app sul telefono, così si apre anche senza internet.
// Si apre subito la copia salvata; intanto, se c'è rete, si scarica la versione nuova
// che comparirà alla riapertura successiva. Qui non passano mai la lista né le spese.
const CACHE = 'spesa-mamma-app-v1';
const scope = self.registration.scope;
const PAGE = new URL('index.html', scope).href;
const EXTRA = ['manifest.webmanifest', 'icona.jpg', 'icona-192.png', 'icona-512.png', 'icona-maskable-512.png']
  .map(file => new URL(file, scope).href);

// si salva solo una risposta buona: niente errori, reindirizzamenti o pagine tagliate a metà
async function refresh(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok || res.redirected) return null;
  if (url === PAGE) {
    const text = await res.clone().text();
    if (!/^\s*<!doctype html>/i.test(text) || !/<\/html>\s*$/i.test(text)) return null;
  }
  await (await caches.open(CACHE)).put(url, res.clone());
  return res;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    if (!await refresh(PAGE)) throw new Error('pagina non scaricata');
    await Promise.all(EXTRA.map(url => refresh(url).catch(() => null)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // cancella solo le vecchie copie di questa app, non quelle di altri siti dello stesso account
    for (const name of await caches.keys()) {
      if (name.startsWith('spesa-mamma-app-') && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  url.hash = '';
  const key = url.href === scope ? PAGE : url.href;
  if (key !== PAGE && !EXTRA.includes(key)) return; // tutto il resto va in rete come sempre
  const update = refresh(key).catch(() => null);
  event.waitUntil(update);
  event.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(key, { ignoreVary: true });
    return saved || (await update) || fetch(event.request);
  })());
});
