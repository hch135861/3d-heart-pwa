const VERSION = '22.0-luobu';
const scopeURL = new URL(self.registration.scope);
// Namespace caches by project path: GitHub Pages repositories share an origin.
const CACHE_PREFIX = `heart-pwa-${encodeURIComponent(scopeURL.pathname)}-`;
const CACHE_NAME = `${CACHE_PREFIX}${VERSION}`;
const CORE_ASSETS = [
    './', './index.html', './luobu.html', './3D-爱心-V3.10-洛布辛苦啦.html',
    './manifest.webmanifest', './luobu.webmanifest',
    './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
    './vendor/three.module.js', './vendor/OrbitControls.js',
    './assets/luobu.v3.13.css', './assets/luobu.v3.13.mjs', './assets/luobu-pwa.v3.13.js',
    './assets/luobu.v4.0.css', './assets/luobu.v4.0.mjs', './assets/luobu-pwa.v4.0.js',
    './assets/luobu-core.v4.0.mjs', './assets/luobu-scene.v4.0.mjs',
    './assets/luobu.v4.1.css', './assets/luobu.v4.1.mjs', './assets/luobu-pwa.v4.1.js',
    './assets/luobu-core.v4.1.mjs', './assets/luobu-scene.v4.1.mjs',
    './assets/luobu.v5.0.css', './assets/luobu.v5.0.mjs', './assets/luobu-pwa.v5.0.js',
    './assets/luobu-core.v5.0.mjs', './assets/luobu-scene.v5.0.mjs',
    './assets/luobu-preferences.v5.0.mjs', './assets/luobu-studio.v5.0.mjs',
    './assets/luobu.v6.0.css', './assets/luobu.v6.0.mjs', './assets/luobu-pwa.v6.0.js',
    './assets/luobu-core.v6.0.mjs', './assets/luobu-scene.v6.0.mjs',
    './assets/luobu-preferences.v6.0.mjs', './assets/luobu-studio.v6.0.mjs',
    './assets/luobu-interaction.v6.0.mjs', './assets/luobu-audio.v6.0.mjs',
    './assets/luobu.v7.0.css', './assets/luobu.v7.0.mjs', './assets/luobu-pwa.v7.0.js',
    './assets/luobu-core.v7.0.mjs', './assets/luobu-scene.v7.0.mjs',
    './assets/luobu-preferences.v7.0.mjs', './assets/luobu-studio.v7.0.mjs',
    './assets/luobu-interaction.v7.0.mjs', './assets/luobu-audio.v7.0.mjs', './assets/luobu-film.v7.0.mjs',
    './assets/luobu.v7.1.css', './assets/luobu.v7.1.mjs', './assets/luobu-pwa.v7.1.js',
    './assets/luobu-core.v7.1.mjs', './assets/luobu-scene.v7.1.mjs',
    './assets/luobu-preferences.v7.1.mjs', './assets/luobu-studio.v7.1.mjs',
    './assets/luobu-interaction.v7.1.mjs', './assets/luobu-audio.v7.1.mjs', './assets/luobu-film.v7.1.mjs', './assets/luobu-portrait.v7.1.mjs',
    './assets/luobu.v7.2.css', './assets/luobu.v7.2.mjs', './assets/luobu-pwa.v7.2.js',
    './assets/luobu-core.v7.2.mjs', './assets/luobu-scene.v7.2.mjs',
    './assets/luobu-preferences.v7.2.mjs', './assets/luobu-studio.v7.2.mjs',
    './assets/luobu-interaction.v7.2.mjs', './assets/luobu-audio.v7.2.mjs', './assets/luobu-film.v7.2.mjs', './assets/luobu-portrait.v7.2.mjs',
    './assets/luobu.v7.3.css', './assets/luobu.v7.3.mjs', './assets/luobu-pwa.v7.3.js',
    './assets/luobu-core.v7.3.mjs', './assets/luobu-scene.v7.3.mjs',
    './assets/luobu-preferences.v7.3.mjs', './assets/luobu-studio.v7.3.mjs',
    './assets/luobu-interaction.v7.3.mjs', './assets/luobu-audio.v7.3.mjs', './assets/luobu-film.v7.3.mjs', './assets/luobu-portrait.v7.3.mjs',
    './assets/luobu-portrait-builtin.v7.3.webp',
    './assets/luobu.v7.4.css', './assets/luobu.v7.4.mjs', './assets/luobu-pwa.v7.4.js',
    './assets/luobu-core.v7.4.mjs', './assets/luobu-scene.v7.4.mjs',
    './assets/luobu-preferences.v7.4.mjs', './assets/luobu-studio.v7.4.mjs',
    './assets/luobu-interaction.v7.4.mjs', './assets/luobu-audio.v7.4.mjs', './assets/luobu-film.v7.4.mjs', './assets/luobu-portrait.v7.4.mjs',
    './assets/luobu-portrait-builtin.v7.4.webp',
    './assets/luobu.v7.5.css', './assets/luobu.v7.5.mjs', './assets/luobu-pwa.v7.5.js',
    './assets/luobu-core.v7.5.mjs', './assets/luobu-scene.v7.5.mjs',
    './assets/luobu-preferences.v7.5.mjs', './assets/luobu-studio.v7.5.mjs',
    './assets/luobu-interaction.v7.5.mjs', './assets/luobu-audio.v7.5.mjs', './assets/luobu-film.v7.5.mjs', './assets/luobu-portrait.v7.5.mjs',
    './assets/luobu.v7.6.css', './assets/luobu.v7.6.mjs', './assets/luobu-pwa.v7.6.js',
    './assets/luobu-core.v7.6.mjs', './assets/luobu-scene.v7.6.mjs',
    './assets/luobu-preferences.v7.6.mjs', './assets/luobu-studio.v7.6.mjs',
    './assets/luobu-interaction.v7.6.mjs', './assets/luobu-audio.v7.6.mjs', './assets/luobu-film.v7.6.mjs', './assets/luobu-portrait.v7.6.mjs',
    './assets/luobu.v7.7.css', './assets/luobu.v7.7.mjs', './assets/luobu-pwa.v7.7.js',
    './assets/luobu-core.v7.7.mjs', './assets/luobu-scene.v7.7.mjs',
    './assets/luobu-preferences.v7.7.mjs', './assets/luobu-studio.v7.7.mjs',
    './assets/luobu-interaction.v7.7.mjs', './assets/luobu-audio.v7.7.mjs', './assets/luobu-film.v7.7.mjs', './assets/luobu-portrait.v7.7.mjs',
    './assets/luobu.v7.8.mjs', './assets/luobu-studio.v7.8.mjs', './assets/luobu-pwa.v7.8.js',
    './assets/luobu.v8.0.mjs', './assets/luobu-studio.v8.0.mjs', './assets/luobu-pwa.v8.0.js',
    './assets/luobu-scene.v8.0.mjs', './assets/luobu-preferences.v8.0.mjs',
    './assets/luobu-portrait.v8.0.mjs', './assets/luobu-galaxy.v8.0.mjs',
    './assets/luobu.v9.0.mjs', './assets/luobu-studio.v9.0.mjs', './assets/luobu-pwa.v9.0.js',
    './assets/luobu-portrait.v9.0.mjs', './assets/luobu-film.v9.0.mjs',
    './assets/luobu-cinema.v9.0.mjs', './assets/luobu-piano.v9.0.mp3',
    './assets/luobu.v9.1.mjs', './assets/luobu-cinema.v9.1.mjs', './assets/luobu-pwa.v9.1.js',
    './assets/luobu.v12.0.mjs', './assets/luobu-cinema.v12.0.mjs', './assets/luobu-pwa.v12.0.js',
    './assets/luobu.v13.0.mjs', './assets/luobu-cinema.v13.0.mjs', './assets/luobu-pwa.v13.0.js',
    './assets/luobu-stardust.v13.0.mjs', './assets/luobu-player.v13.0.css',
    './assets/luobu-export.v13.0.mjs', './vendor/mediabunny-1.66.8/mediabunny.min.mjs',
    './assets/luobu.v14.0.mjs', './assets/luobu-pwa.v14.0.js', './assets/luobu-scene.v14.0.mjs',
    './assets/luobu.v15.0.mjs', './assets/luobu-pwa.v15.0.js', './assets/luobu-home.v15.0.css', './assets/luobu-studio.v15.0.mjs',
    './assets/luobu.v16.0.mjs', './assets/luobu-pwa.v16.0.js', './assets/luobu-card.v16.0.mjs', './assets/luobu-card.v16.0.css',
    './assets/luobu.v17.0.mjs', './assets/luobu-pwa.v17.0.js', './assets/luobu-scene.v17.0.mjs', './assets/luobu-volume.v17.0.mjs',
    './assets/luobu.v18.0.mjs', './assets/luobu-pwa.v18.0.js', './assets/luobu-scene.v18.0.mjs', './assets/luobu-motion.v18.0.mjs', './assets/luobu-preferences.v18.0.mjs', './assets/luobu-studio.v18.0.mjs',
    './assets/luobu.v19.0.mjs', './assets/luobu-pwa.v19.0.js', './assets/luobu-cinema-heart.v19.0.mjs', './assets/luobu-cinema.v19.0.mjs', './assets/luobu-stardust.v19.0.mjs', './assets/luobu-card.v19.0.mjs',
    './assets/luobu.v20.0.mjs', './assets/luobu-pwa.v20.0.js', './assets/luobu-cinema.v20.0.mjs', './assets/luobu-ocean.v20.0.mjs', './assets/luobu-whale.v20.0.mjs', './assets/luobu-wings.v20.0.mjs', './assets/luobu-film.v20.0.mjs', './assets/luobu-moon.v20.0.mp3', './assets/luobu-programs.v20.0.css',
    './assets/luobu.v21.0.mjs', './assets/luobu-pwa.v21.0.js', './assets/luobu-motion.v21.0.mjs', './assets/luobu-volume.v21.0.mjs', './assets/luobu-optics.v21.0.mjs', './assets/luobu-scene.v21.0.mjs', './assets/luobu-preferences.v21.0.mjs', './assets/luobu-studio.v21.0.mjs',
    './assets/luobu-cinema.v21.0.mjs', './assets/luobu-stardust.v21.0.mjs',
    './assets/luobu.v22.0.mjs', './assets/luobu-pwa.v22.0.js', './assets/luobu-cinema.v22.0.mjs', './assets/luobu-viewport.v22.0.mjs', './assets/luobu-programs.v22.0.css',
];
const busPath = new URL('./bus/', scopeURL).pathname;

self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE_NAME)
        .then(cache => cache.addAll(CORE_ASSETS.map(path => new Request(new URL(path, scopeURL), { cache: 'reload' }))))
        .then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
    event.waitUntil(caches.keys()
        .then(keys => Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map(key => caches.delete(key))))
        .then(() => self.clients.claim()));
    // Legacy unscoped caches are deliberately preserved; they may belong to another app.
});
self.addEventListener('message', event => {
    if (event.data?.type === 'HEART_VERSION') event.ports?.[0]?.postMessage({ version: VERSION });
});
async function save(cache, key, response) {
    if (response.ok && !response.redirected) {
        try { await cache.put(key, response.clone()); } catch (error) { console.warn('离线缓存写入失败', error); }
    }
    return response;
}
function offlinePage() {
    return new Response('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>暂时离线</title><body style="background:#050510;color:#f9dcec;font:18px sans-serif;padding:3rem"><h1>星光暂时离线了</h1><p>这个页面还没有保存，请恢复网络后重新打开。</p></body></html>', {
        status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
}
self.addEventListener('fetch', event => {
    const request = event.request, url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== scopeURL.origin || !url.pathname.startsWith(scopeURL.pathname)) return;
    // Preserve the separate bus application's network-only routing and offline warning.
    if (url.pathname.startsWith(busPath) || url.pathname === busPath.slice(0, -1)) {
        event.respondWith(fetch(request, { cache: 'no-store' }).catch(() => new Response(
            request.mode === 'navigate'
                ? '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>公交查询需要联网</title><body style="background:#09131c;color:#edf5f8;font:18px sans-serif;padding:2rem"><h1>公交查询需要联网</h1><p>未使用旧页面或旧到站时间。请恢复网络后刷新。</p></body></html>' : '',
            { status: 503, headers: { 'Cache-Control': 'no-store', 'Content-Type': request.mode === 'navigate' ? 'text/html; charset=utf-8' : 'text/plain' } }
        )));
        return;
    }
    const pageKey = new URL(url.pathname, url.origin).href;
    if (request.mode === 'navigate') {
        event.respondWith((async () => {
            const cache = await caches.open(CACHE_NAME);
            const cached = await cache.match(pageKey);
            const abort = new AbortController();
            const timer = setTimeout(() => abort.abort(), 4500);
            try {
                const response = await fetch(request, { signal: abort.signal, cache: 'no-cache' });
                if (response.status >= 500 && cached) return cached;
                return await save(cache, pageKey, response);
            } catch {
                return cached || offlinePage();
            } finally { clearTimeout(timer); }
        })());
        return;
    }
    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        if (cached) return cached;
        try { return await save(cache, request, await fetch(request)); }
        catch { return new Response('', { status: 503, statusText: 'Offline' }); }
    })());
});
self.addEventListener('notificationclick', event => {
    // Keep existing bus notifications, but never open a cross-origin payload URL.
    const candidate = new URL(event.notification?.data?.url || './bus/v2.html', scopeURL);
    const target = candidate.origin === scopeURL.origin && candidate.pathname.startsWith(scopeURL.pathname)
        ? candidate.href : new URL('./bus/v2.html', scopeURL).href;
    event.notification?.close();
    event.waitUntil((async () => {
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of windows) {
            if (client.url === target && 'focus' in client) return client.focus();
        }
        return self.clients.openWindow ? self.clients.openWindow(target) : undefined;
    })());
});
