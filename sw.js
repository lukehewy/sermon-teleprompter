'use strict';
importScripts('./catalog.js');

const CACHE = 'sermon-tp-v35';
const CORE = [
  'index.html', 'reader.html', 'catalog.js', 'manifest.webmanifest',
  'sermon-teleprompter.html', 'christmas2026.html'
];
// 由目录生成所有正文文件名。浏览器检查更新时也会检查 importScripts 的依赖。
const FILES = [
  ...CORE, ...self.SERMON_CATALOG.map(item => item.id + '.js'),
  'icon-192.png', 'icon-512.png'
];
const base = self.registration.scope;
const urls = new Set(FILES.map(file => new URL(file, base).href));
const oldVersion = name => name.startsWith('sermon-tp-') && name !== CACHE;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const older = (await caches.keys()).filter(oldVersion);
    // 主界面必须齐全。某篇或图标暂时缺失，不阻塞其他讲章的离线使用。
    await Promise.all(FILES.map(async file => {
      const key = new URL(file, base).href;
      try {
        const response = await fetch(key, { cache: 'no-cache' });
        if (!response.ok) throw new Error(file + ' ' + response.status);
        await cache.put(key, response);
      } catch (error) {
        if (CORE.includes(file)) throw error;
        if (await cache.match(key)) return;
        for (const name of older) {
          const saved = await (await caches.open(name)).match(key);
          if (saved) return cache.put(key, saved);
        }
        console.warn('未能预缓存', file, error);
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter(oldVersion).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

// 目录根地址与 index.html 共用缓存。所有 ?s=… 复用 reader.html，正文单独缓存。
function cacheKey(request) {
  if (request.method !== 'GET') return null;
  const url = new URL(request.url);
  url.search = url.hash = '';
  if (url.href === base) return new URL('index.html', base).href;
  return urls.has(url.href) ? url.href : null;
}

async function networkFirst(request, key) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 6500);
  try {
    const response = await fetch(request, { cache: 'no-cache', signal: abort.signal });
    if (!response.ok) return (await caches.match(key, { cacheName: CACHE })) || response;
    try {
      const cache = await caches.open(CACHE);
      await cache.put(key, response.clone());
    } catch (error) {
      console.warn('本次未能写入离线缓存', error);
    }
    return response;
  } catch {
    return (await caches.match(key, { cacheName: CACHE })) ||
      new Response('当前离线且尚未缓存，请联网后重试。', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('fetch', event => {
  const key = cacheKey(event.request);
  if (key) event.respondWith(networkFirst(event.request, key));
});
