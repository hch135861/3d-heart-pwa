// node tests/check-luobu.mjs -- source and service-worker tests; no GPU required.
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const html = await read('luobu.html');
const named = '3D-爱心-V3.10-洛布辛苦啦.html';
assert.equal(html, await read(named));
const app = await read('assets/luobu.v7.2.mjs');
const core = await read('assets/luobu-core.v7.2.mjs');
const scene = await read('assets/luobu-scene.v7.2.mjs');
const pwa = await read('assets/luobu-pwa.v7.2.js');
const css = await read('assets/luobu.v7.2.css');
for (const pattern of [/visibilitychange/, /cancelAnimationFrame/, /pointercancel/, /prefers-reduced-motion/, /webglcontextlost/, /syncButtons/, /createFrameClock/, /uHeartScale/]) assert.match(app,pattern);
assert.match(core,/COUNT = 50000/);
assert.match(core,/TEXT_FIXED_WORLD_WIDTH = 7\.44/);
assert.match(core,/LOVE_TEXT = '洛布辛苦啦'/);
assert.match(scene,/position \* uHeartScale/);
// The persistent background is now a full-screen, continuous falloff, not a ring.
const ambient = scene.slice(scene.indexOf('// Screen-space nebula'),scene.indexOf('// Staggered meteor ribbons'));
assert.match(ambient,/new THREE\.PlaneGeometry\(2, 2\)/);
assert.match(ambient,/exp\(-3\.0 \* dot\(p, p\)\)/);
assert.match(ambient,/depthTest: false, depthWrite: false/);
assert.match(ambient,/renderOrder = -1000/);
assert.match(ambient,/frustumCulled = false/);
assert.doesNotMatch(ambient,/RingGeometry|discard/);
assert.match(scene.slice(scene.indexOf('const shock =')),/new THREE\.RingGeometry\(0\.92, 1\.0, 128\)/);
assert.doesNotMatch(app,/\.needsUpdate|idleFrameDebt/);
assert.match(html,/7\.2-luobu/);
assert.match(pwa,/const VERSION = '7\.2-luobu'/);
assert.match(css,/safe-area-inset-bottom/);
assert.match(pwa,/controllerchange/);
assert.match(html,/id="settings-dialog"/);
assert.match(app,/mountStudio/);
assert.match(scene,/uThemeMix/);
assert.match(scene,/target\.needsUpdate=true/);
assert.match(scene,/uniform vec4 uRipples\[4\]/);
assert.match(scene,/uChoreography/);
assert.match(app,/ripple\.tick\(dt\)/);
assert.match(html,/id="pref-anniversary"/);
assert.match(html,/id="sound-preview"/);
assert.match(scene,/galaxyTarget\(\)/);
assert.match(scene,/starTarget\(\)/);
assert.match(scene,/meteor-ribbons/);
assert.match(app,/film\.frame\(renderer\.domElement,timestamp\)/);
assert.match(html,/id="record-film"/);
assert.match(scene,/aPortraitPosition/);
assert.match(scene,/aPortraitColor/);
assert.match(app,/samplePortrait\(raster\.rgba/);
assert.match(html,/id="portrait-file"/);
assert.match(html,/id="portrait-delete"/);
assert.match(scene,/THREE\.CustomBlending/);
assert.match(scene,/THREE\.OneMinusSrcAlphaFactor/);
assert.match(scene,/aPortraitRadius/);
assert.match(html,/id="portrait-capture"/);
const {spawnSync} = await import('node:child_process');
const {fileURLToPath} = await import('node:url');
for (const path of ['assets/luobu.v7.2.mjs','assets/luobu-core.v7.2.mjs','assets/luobu-scene.v7.2.mjs','assets/luobu-pwa.v7.2.js','assets/luobu-preferences.v7.2.mjs','assets/luobu-studio.v7.2.mjs','assets/luobu-interaction.v7.2.mjs','assets/luobu-audio.v7.2.mjs','assets/luobu-film.v7.2.mjs','assets/luobu-portrait.v7.2.mjs','service-worker.js']) {
    const result = spawnSync(process.execPath,['--check',fileURLToPath(new URL(path,root))],{encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
}
await import('./luobu-core.test.mjs');
await import('./luobu-preferences.test.mjs');
await import('./luobu-interaction.test.mjs');
await import('./luobu-film.test.mjs');
await import('./luobu-portrait.test.mjs');
console.log('PASS: portrait alpha bounds, stratified 50k samples, RGB preservation, fit and local storage');
console.log('PASS: star geometry, film MIME selection, fixed dimensions and recorder lifecycle');
console.log('PASS: ripple lifetime and bounds, date math, opt-in audio scheduling and cancellation');
console.log('PASS: studio preference normalization, storage fallback and quality policy');
// CI validates all local URLs against the real checkout. Unit-only mode uses worker fixtures.
const fixtures = process.argv.includes('--unit-fixtures');
if (!fixtures) {
    for (const match of html.matchAll(/(?:src|href)="(\.\/[^"#]+)"/g)) await access(new URL(match[1], root));
    const manifest = JSON.parse(await read('luobu.webmanifest'));
    assert.equal(manifest.start_url, './luobu.html'); assert.equal(manifest.id, './luobu.html');
    assert.equal(manifest.scope, './');
}
const base = new URL('https://example.test/3d-heart-pwa/');
const handlers = new Map(), stores = new Map();
let online = true, skipWaiting = false, claimed = false, serverStatus = 200;
const key = value => new URL(value.url || value, base).href;
async function network(request) {
    if (!online) throw new TypeError('Offline');
    if (serverStatus !== 200) return new Response('Unavailable', { status: serverStatus });
    const url = new URL(key(request));
    const relative = decodeURIComponent(url.pathname.slice(base.pathname.length)) || 'index.html';
    if (fixtures && relative === 'index.html') return new Response("const LOVE_TEXT = 'I LOVE YOU'");
    if (fixtures && /^(vendor\/|icons\/)|\.webmanifest$/.test(relative)) return new Response('unit-test asset');
    try { return new Response(await read(relative)); }
    catch { return new Response('Not found', { status: 404 }); }
}
class MemoryCache {
    entries = new Map();
    async match(request) { return this.entries.get(key(request))?.clone(); }
    async put(request, response) { this.entries.set(key(request), response.clone()); }
    async addAll(requests) {
        const responses = await Promise.all(requests.map(network));
        if (responses.some(response => !response.ok)) throw new Error('Precache failed');
        for (let i = 0; i < requests.length; i++) await this.put(requests[i], responses[i]);
    }
}
const caches = {
    async open(name) { if (!stores.has(name)) stores.set(name, new MemoryCache()); return stores.get(name); },
    async keys() { return [...stores.keys()]; }, async delete(name) { return stores.delete(name); },
};
const oldScoped = 'heart-pwa-%2F3d-heart-pwa%2F-old';
for (const name of [oldScoped, 'heart-pwa-v3.12-bus21', 'heart-pwa-%2Fother-app%2F-old', 'unrelated-app']) await caches.open(name);
const context = vm.createContext({
    URL, Request, Response, AbortController, setTimeout, clearTimeout, console, caches, fetch: network,
    self: { registration: { scope: base.href }, addEventListener: (type, handler) => handlers.set(type, handler),
        skipWaiting: async () => { skipWaiting = true; }, clients: { claim: async () => { claimed = true; } } },
});
vm.runInContext(await read('service-worker.js'), context);
async function lifecycle(type) {
    let promise; handlers.get(type)({ waitUntil(value) { promise = value; } }); await promise;
}
async function request(path, mode = 'navigate', method = 'GET') {
    let response;
    handlers.get('fetch')({ request: { url: new URL(path, base).href, method, mode }, respondWith(value) { response = value; } });
    return response;
}
online = false;
await assert.rejects(lifecycle('install')); assert.equal(skipWaiting, false); assert.ok(stores.has(oldScoped));
online = true; await lifecycle('install'); assert.equal(skipWaiting, true);
await lifecycle('activate'); assert.equal(claimed, true); assert.ok(!stores.has(oldScoped));
for (const name of ['heart-pwa-v3.12-bus21', 'heart-pwa-%2Fother-app%2F-old', 'unrelated-app']) assert.ok(stores.has(name));
assert.match(await (await request('./luobu.html')).text(), /洛布辛苦啦/);
serverStatus = 503; assert.equal((await request('./luobu.html')).status, 200); serverStatus = 200;
online = false;
for (const path of ['./luobu.html', './' + named, './luobu.html?v=7.2']) {
    const response = await request(path); assert.equal(response.status, 200); assert.match(await response.text(), /7\.2-luobu/);
}
const home = await (await request('./index.html')).text();
assert.match(home, /const LOVE_TEXT = 'I LOVE YOU'/); assert.doesNotMatch(home, /洛布辛苦啦/);
for (const path of ['./vendor/three.module.js', './assets/luobu.v7.2.css', './assets/luobu.v7.2.mjs', './assets/luobu-pwa.v7.2.js', './assets/luobu-core.v7.2.mjs', './assets/luobu-scene.v7.2.mjs', './assets/luobu-preferences.v7.2.mjs', './assets/luobu-studio.v7.2.mjs', './assets/luobu-interaction.v7.2.mjs', './assets/luobu-audio.v7.2.mjs', './assets/luobu-film.v7.2.mjs', './assets/luobu-portrait.v7.2.mjs', './assets/luobu-scene.v7.1.mjs', './assets/luobu-scene.v7.0.mjs', './assets/luobu-scene.v6.0.mjs', './assets/luobu-scene.v5.0.mjs', './assets/luobu-scene.v4.1.mjs', './assets/luobu.v3.13.mjs', './assets/luobu-scene.v4.0.mjs', './assets/luobu.v4.0.mjs'])
    assert.equal((await request(path, 'cors')).status, 200);
assert.equal((await request('./never-cached.html')).status, 503);
assert.equal((await request('./unknown.js', 'cors')).status, 503);
const bus = await request('./bus/v2.html'); assert.equal(bus.status, 503); assert.match(await bus.text(), /公交查询需要联网/);
assert.equal(await request('https://example.test/other-app/page.html'), undefined);
assert.equal(await request('https://other.test/page.html'), undefined);
assert.equal(await request('./luobu.html', 'cors', 'POST'), undefined);
let version; handlers.get('message')({ data: { type: 'HEART_VERSION' }, ports: [{ postMessage(data) { version = data.version; } }] });
assert.equal(version, '7.2-luobu');
console.log('PASS: source invariants, entry equality, offline assets, failed install safety, scoped cache isolation, query URLs, 503 fallback, bus routing, version messages.');
