// Generates /sw.js at build time with the list of pages to keep offline.
import { lessonList, lessonUrl } from '../lib/content';

export function GET() {
  const pages = ['/', '/review/', '/phrasebook/', '/settings/', '/check/', ...lessonList.map(({ lesson }) => lessonUrl(lesson.id))];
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
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/_astro/')) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return res;
    })));
    return;
  }
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(url.pathname, copy)); }
    return res;
  }).catch(() => caches.match(url.pathname).then((hit) => hit || caches.match('/'))));
});
`;
  return new Response(body, { headers: { 'Content-Type': 'text/javascript' } });
}
