// Generates /sw.js at build time with the list of pages to keep offline.
import { lessonList, lessonUrl, units, dialects } from '../lib/content';

export function GET() {
  const pages = ['/', '/start/', ...dialects.map((d) => `/start/${d.id}/`), '/review/', '/phrasebook/', '/settings/', '/check/', '/account/', '/known/', '/privacy/', ...lessonList.map(({ lesson }) => lessonUrl(lesson.id)), ...units.map((u) => `/checkpoint/${u.id}/`)];
  const version = `istikan-${Date.now()}`;
  const body = `// Offline support. Pages: network first, so updates arrive; fall back to cache when offline.
// Built files under /_astro/ have hashed names, so they are cached forever.
const VERSION = ${JSON.stringify(version)};
const PAGES = ${JSON.stringify(pages)};
const EXTRA = ['/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    const assets = new Set(EXTRA);
    for (const url of PAGES) {
      const res = await fetch(url, { cache: 'reload' });
      if (!res.ok) continue;
      const html = await res.clone().text();
      for (const part of html.split('/_astro/').slice(1)) assets.add('/_astro/' + part.slice(0, part.search(/["') >]/)));
      await cache.put(url, res);
    }
    await Promise.all([...assets].map((a) => cache.add(a).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/party')) return;
  if (url.pathname.startsWith('/_astro/')) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }
  // Pages: try the network for up to 3 seconds, then use the cached copy. /lesson/x and /lesson/x/ are the same page.
  const key = url.pathname.endsWith('/') || url.pathname.includes('.') ? url.pathname : url.pathname + '/';
  const fromCache = () => caches.match(key).then((hit) => hit || caches.match('/'));
  e.respondWith(new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => fromCache().then((hit) => { if (!settled && hit) { settled = true; resolve(hit); } }), 3000);
    fetch(e.request).then((res) => {
      if (res.status === 200) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(key, copy)); }
      if (!settled) { settled = true; clearTimeout(timer); resolve(res); }
    }).catch(() => fromCache().then((hit) => { if (!settled) { settled = true; clearTimeout(timer); resolve(hit || Response.error()); } }));
  }));
});
`;
  return new Response(body, { headers: { 'Content-Type': 'text/javascript' } });
}
