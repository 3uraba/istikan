// Generates /sw.js at build time with the list of pages to keep offline.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { byteRange } from '../lib/range';
import { lessonList, lessonUrl, units, dialects } from '../lib/content';

export function GET() {
  const pages = ['/', '/start/', ...dialects.map((d) => `/start/${d.id}/`), '/review/', '/phrasebook/', '/settings/', '/check/', '/account/', '/known/', '/privacy/', ...lessonList.map(({ lesson }) => lessonUrl(lesson.id)), ...units.map((u) => `/checkpoint/${u.id}/`)];
  // Clips by address, each with a hash of its sound, so a device only downloads the ones that are new or changed.
  const clips = Object.fromEntries(units.flatMap((u) => u.phrases.filter((p) => p.audio).map((p) => [`/audio/${p.audio}`, createHash('sha256').update(fs.readFileSync(`content/${u.dialect}/audio/${p.audio}`)).digest('hex').slice(0, 12)])));
  const version = `istikan-${Date.now()}`;
  const body = `// Offline support. Pages: network first, so updates arrive; fall back to cache when offline.
// Built files under /_astro/ have hashed names, so they are cached forever.
const VERSION = ${JSON.stringify(version)};
const PAGES = ${JSON.stringify(pages)};
// Clips have their own cache, which outlives a new version of the site.
const AUDIO = 'istikan-audio';
const CLIPS = ${JSON.stringify(clips)};
const clipKey = (path) => path + '?v=' + CLIPS[path];
const EXTRA = ['/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png'];

const byteRange = ${byteRange.toString()};

async function saveClip(path) {
  const cache = await caches.open(AUDIO);
  const hit = await cache.match(clipKey(path));
  if (hit) return hit;
  const res = await fetch(path, { cache: 'no-cache' });
  if (res.status === 200) await cache.put(clipKey(path), res.clone());
  return res;
}

async function saveClips() {
  if (navigator.connection && navigator.connection.saveData) return; // then only the ones played are kept
  const queue = Object.keys(CLIPS);
  await Promise.all([1, 2, 3, 4, 5, 6].map(async () => { for (let path; (path = queue.shift());) await saveClip(path).catch(() => {}); }));
}

async function playClip(request, path) {
  const res = await saveClip(path);
  if (res.status !== 200) return res;
  const sound = await res.arrayBuffer();
  const type = res.headers.get('Content-Type') || 'audio/mpeg';
  const part = byteRange(request.headers.get('Range'), sound.byteLength);
  if (!part) return new Response(sound, { headers: { 'Content-Type': type, 'Accept-Ranges': 'bytes' } });
  return new Response(sound.slice(part[0], part[1] + 1), { status: 206, headers: { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes ' + part[0] + '-' + part[1] + '/' + sound.byteLength } });
}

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
    // Scripts load other scripts (a lesson page loads the runner): keep those too, or the page is blank offline.
    const save = async (a) => {
      const res = await fetch(a).catch(() => null);
      if (!res || !res.ok) return;
      if (a.endsWith('.js')) {
        const more = [...(await res.clone().text()).matchAll(/["'\`]\\.\\/([\\w.-]+\\.js)["'\`]/g)].map((m) => '/_astro/' + m[1]).filter((x) => !assets.has(x));
        for (const x of more) assets.add(x);
        await Promise.all(more.map(save));
      }
      await cache.put(a, res);
    };
    await Promise.all([...assets].map(save));
    await saveClips();
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION && k !== AUDIO) await caches.delete(k);
    const audio = await caches.open(AUDIO), wanted = new Set(Object.keys(CLIPS).map(clipKey));
    for (const r of await audio.keys()) { const u = new URL(r.url); if (!wanted.has(u.pathname + u.search)) await audio.delete(r); }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/party')) return;
  if (url.pathname.startsWith('/audio/')) {
    if (CLIPS[url.pathname]) e.respondWith(playClip(e.request, url.pathname));
    return;
  }
  if (url.pathname.startsWith('/_astro/')) {
    e.respondWith(caches.match(e.request, { ignoreVary: true }).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }
  // Pages: try the network for up to 3 seconds, then use the cached copy. /lesson/x and /lesson/x/ are the same page.
  const key = url.pathname.endsWith('/') || url.pathname.includes('.') ? url.pathname : url.pathname + '/';
  const fromCache = () => caches.match(key, { ignoreVary: true }).then((hit) => hit || caches.match('/'));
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
