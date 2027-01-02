// node tests/check-luobu.mjs -- source and service-worker tests; no GPU required.
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const html = await read('luobu.html');
const named = '3D-爱心-V3.10-洛布辛苦啦.html';
assert.equal(html, await read(named));
const app = await read('assets/luobu.v22.0.mjs');
const {particleHeart,movieSize}=await import('../assets/luobu-cinema.v22.0.mjs');
const {pointFrame,makeOpening,tonesFor}=await import('../assets/luobu-stardust.v21.0.mjs');
{
    // Exact subpixel footprints at both edges, no horizontal wrap, saturating RGB.
    const blank=new Uint8ClampedArray(3*2*4);
    let result;
    const context={createImageData(){return {data:blank.slice()};},putImageData(image){result=image.data;}};
    const frame=pointFrame(context,{getImageData(){return {data:blank};}},3,2);
    frame.clear();
    frame.dot(-1.5,-.46,1,1,[200,80,20]);
    frame.dot(1.5,.54,1,1,[240,8,0]);
    frame.present();
    assert.deepEqual([...result],[100,40,10,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,120,4,0,0]);
    frame.dot(-1,-.46,1,1,[255,15,30]);frame.present();
    assert.deepEqual([...result.slice(0,3)],[255,55,40]);
    frame.clear();frame.present();assert.deepEqual(result,blank);
}
// Overlapping cold points retain chroma and the sky cannot be darkened.
{
    let image;
    const sky=new Uint8ClampedArray([4,12,19,255,231,204,221,255]);
    const f=pointFrame({createImageData(){return {data:sky.slice()}},putImageData(i){image=i.data}},
        {getImageData(){return {data:sky}}},2,1);
    f.clear();f.setExposure(1);
    for(let i=0;i<32;i++)f.orb(-.5,.02,1.4,.75,[35,185,255],.63);
    f.orb(.5,.02,1,.05,[25,4,7],.12);
    f.present();
    assert.ok(image[2]>image[1] && image[1]>image[0] && image[2]<250);
    assert.ok([...image].every((v,i)=>v>=sky[i]));
    f.clear();f.setExposure(0);f.present();assert.deepEqual(image,sky);
}
assert.equal(new Set(['classic','moon','aurora','gold','rose'].map(t=>JSON.stringify(tonesFor(t).heart))).size,5);
assert.deepEqual(tonesFor('invalid'),tonesFor('classic'));
for(const eco of [true,false]){
    const opening=makeOpening(390,eco,tonesFor('classic'));
    for(const time of [0,1.25,2.4,4.5,5.06]){
        let n=0;
        opening.draw((x,y,d,a,color)=>{
            assert.ok(Number.isFinite(x+y+d) && d>0 && a>0 && a<=1);
            assert.ok(color.length===3 && color.every(v=>v>=0&&v<=255));
            if(time===5.06)assert.ok(Math.abs(x-opening.end[n*2])<1e-4&&Math.abs(y-opening.end[n*2+1])<1e-4);
            n++;
        },time,1);
        assert.equal(n*2,opening.end.length);
    }
}
console.log('PASS: clipping, additive coverage, palette selection, galaxy and rose endpoints');
assert.deepEqual(movieSize('portrait',390,844,3,false),[608,1080]);
assert.deepEqual(movieSize('wide',390,844,3,false),[1080,608]);
assert.deepEqual(movieSize('square',390,844,3,true),[720,720]);
assert.deepEqual(movieSize('auto',390,844,1,true),[332,720]);
// No path, image, line, gradient or mesh API is available to the heart.
for(const eco of [true,false]){
    const render=particleHeart(390,eco);
    let points=0,top=0,bottom=0,gap=0;
    const dot=(x,y,size,alpha,color)=>{
        assert.ok(Number.isFinite(x+y+size) && size>0 && size<4);
        assert.ok(alpha>=0 && alpha<=1);
        assert.equal(color.length,3);
        points++;
        if(y < -110){top++;if(Math.abs(x)<15)gap++;}
        if(y > 90)bottom++;
    };
    render(dot,1.23,1);
    assert.equal(points,eco?16000:28000);
    assert.ok(top>500 && bottom>100 && gap===0,'two lobes, open notch and pointed base');
    const full=points;
    points=0;render(dot,1.23,1,2);assert.equal(points,full/2);
}
// Check both polar matches with distinct source and target sizes. The
// endpoints must contain actual source samples and not interpolated holes.
{
    const m=720, rose=new Float32Array([-180,-130,75,186,130,-126,-50,12]);
    const plate={height:300,points:new Float32Array([.12,.05,.2,.22,.23,.1,-.18,-.11,.6])};
    const heart=particleHeart(m,false,rose,plate);
    for(const t of [-.2,1.23,2.89]){
        let count=0,sum=0,bright=0;
        const endpoints=new Set();
        heart((x,y,d,alpha,rgb)=>{
            assert.ok(Number.isFinite(x+y+d+alpha));
            if(t===-.2)assert.ok([...rose].some((v,i)=>i%2===0&&x===v&&y===rose[i+1]));
            if(t===2.89)assert.ok([0,3,6].some(i=>Math.abs(x-plate.points[i]*279)<.001&&Math.abs(y+plate.points[i+1]*279)<.001));
            if(t!==1.23)endpoints.add(x);
            if(alpha>.44)bright++;
            sum+=alpha;
            count++;
        },t,1);
        assert.equal(count,50000);
        assert.ok(sum>0 && (t===1.23?bright>800:endpoints.size===(t===-.2?4:3)));
    }
}
console.log('PASS: point-only heart, open notch, 50k high-res, polar endpoints and adaptive point count');
const core = await read('assets/luobu-core.v7.7.mjs');
const scene = await read('assets/luobu-scene.v21.0.mjs');
const pwa = await read('assets/luobu-pwa.v22.0.js');
const css = await read('assets/luobu.v7.7.css');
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
assert.match(html,/22\.0-luobu/);
assert.match(pwa,/const VERSION = '22\.0-luobu'/);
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
assert.match(app,/samplePortrait\(framed\.rgba,framed\.width,framed\.height,COUNT,undefined,framed\.focus\)/);
assert.match(core,/heartSilhouetteRows/);
assert.match(app,/elapsed \+= timelineDt/);
assert.match(scene,/float smoother\(float t\)/);
assert.match(app,/loadBuiltinPortrait\('rose'\)/);
assert.match(app,/loadBuiltinPortrait\('cutout'\)/);
assert.match(html,/id="pref-portraitPreset"/);
assert.match(html,/<option value="cutout" selected>/);
assert.match(html,/<option value="stardust" selected>/);
assert.match(html,/<option value="portrait" selected>/);
assert.match(html,/id="portrait-play"/);
assert.match(html,/id="pref-portraitCrop"/);
assert.match(html,/id="portrait-file"/);
assert.match(html,/id="portrait-delete"/);
assert.match(scene,/THREE\.CustomBlending/);
assert.match(scene,/THREE\.OneMinusSrcAlphaFactor/);
assert.match(scene,/aPortraitRadius/);
assert.match(html,/id="portrait-capture"/);
const {spawnSync} = await import('node:child_process');
const {fileURLToPath} = await import('node:url');
for (const path of ['assets/luobu-card.v19.0.mjs','assets/luobu.v22.0.mjs','assets/luobu-cinema.v22.0.mjs','assets/luobu-viewport.v22.0.mjs','assets/luobu-stardust.v21.0.mjs','assets/luobu-optics.v21.0.mjs','assets/luobu-studio.v21.0.mjs','assets/luobu-motion.v21.0.mjs','assets/luobu-volume.v21.0.mjs','assets/luobu-preferences.v21.0.mjs','assets/luobu-cinema-heart.v19.0.mjs','assets/luobu-motion.v18.0.mjs','assets/luobu-volume.v17.0.mjs','assets/luobu-cinema.v20.0.mjs','assets/luobu-cinema.v19.0.mjs','assets/luobu-stardust.v19.0.mjs','assets/luobu-export.v13.0.mjs','assets/luobu-galaxy.v8.0.mjs','assets/luobu-core.v7.7.mjs','assets/luobu-scene.v21.0.mjs','assets/luobu-pwa.v22.0.js','assets/luobu-preferences.v18.0.mjs','assets/luobu-studio.v18.0.mjs','assets/luobu-interaction.v7.7.mjs','assets/luobu-audio.v7.7.mjs','assets/luobu-film.v20.0.mjs','assets/luobu-film.v9.0.mjs','assets/luobu-ocean.v20.0.mjs','assets/luobu-whale.v20.0.mjs','assets/luobu-wings.v20.0.mjs','assets/luobu-portrait.v9.0.mjs','service-worker.js']) {
    const result = spawnSync(process.execPath,['--check',fileURLToPath(new URL(path,root))],{encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
}
await import('./luobu-core.test.mjs');
await import('./luobu-volume.test.mjs');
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
    const builtin = await readFile(new URL('assets/luobu-portrait-builtin.v7.4.webp',root));
    const {createHash} = await import('node:crypto');
    const muxer=(await read('vendor/mediabunny-1.66.8/mediabunny.min.mjs')).replaceAll('\r\n','\n');
    assert.equal(createHash('sha256').update(muxer).digest('hex'),'e3792bdb58f6ea8de3d74a30b380057661a7621447a54df21090a0b3c8da8d8b');
    assert.match(await read('vendor/mediabunny-1.66.8/LICENSE'),/Mozilla Public License/);
    assert.equal(builtin.length,22836);
    assert.equal(builtin.subarray(8,12).toString(),'WEBP');
    assert.equal(createHash('sha1').update('blob '+builtin.length+'\0').update(builtin).digest('hex'),'afee6e05c8278cc555e5d88b11d3fe48a46ff199');
    const cutout = await readFile(new URL('assets/luobu-portrait-builtin.v7.3.webp',root));
    assert.equal(cutout.length,8896);assert.equal(cutout.subarray(8,12).toString(),'WEBP');
    assert.equal(createHash('sha1').update('blob '+cutout.length+'\0').update(cutout).digest('hex'),'1788776e7e30641f4d81480eae4b272b9926cb17');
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
    try { return new Response(/\.(webp|mp3)$/.test(relative)?await readFile(new URL(relative,root)):await read(relative)); }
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
for (const path of ['./luobu.html', './' + named, './luobu.html?v=22.0']) {
    const response = await request(path); assert.equal(response.status, 200); assert.match(await response.text(), /22\.0-luobu/);
}
const home = await (await request('./index.html')).text();
assert.match(home, /const LOVE_TEXT = 'I LOVE YOU'/); assert.doesNotMatch(home, /洛布辛苦啦/);
for (const path of ['./assets/luobu-scene.v21.0.mjs','./assets/luobu-home.v15.0.css','./assets/luobu-studio.v18.0.mjs','./assets/luobu-card.v19.0.mjs','./assets/luobu-card.v16.0.css','./assets/luobu-scene.v21.0.mjs','./assets/luobu-volume.v17.0.mjs','./assets/luobu-scene.v21.0.mjs','./assets/luobu-motion.v18.0.mjs','./assets/luobu-preferences.v18.0.mjs','./assets/luobu-studio.v18.0.mjs','./assets/luobu-cinema-heart.v19.0.mjs','./assets/luobu-cinema.v19.0.mjs','./assets/luobu-stardust.v19.0.mjs','./assets/luobu-card.v19.0.mjs','./assets/luobu-cinema.v20.0.mjs','./assets/luobu-ocean.v20.0.mjs','./assets/luobu-whale.v20.0.mjs','./assets/luobu-wings.v20.0.mjs','./assets/luobu-film.v20.0.mjs','./assets/luobu-moon.v20.0.mp3','./assets/luobu-programs.v20.0.css','./assets/luobu-motion.v21.0.mjs','./assets/luobu-volume.v21.0.mjs','./assets/luobu-optics.v21.0.mjs','./assets/luobu-scene.v21.0.mjs','./assets/luobu-preferences.v21.0.mjs','./assets/luobu-studio.v21.0.mjs','./assets/luobu-cinema.v21.0.mjs','./assets/luobu-stardust.v21.0.mjs','./assets/luobu-cinema.v22.0.mjs','./assets/luobu-viewport.v22.0.mjs','./assets/luobu-programs.v22.0.css','./vendor/three.module.js', './assets/luobu.v7.7.css', './assets/luobu.v22.0.mjs', './assets/luobu-stardust.v19.0.mjs', './assets/luobu-player.v13.0.css', './assets/luobu-export.v13.0.mjs', './vendor/mediabunny-1.66.8/mediabunny.min.mjs', './assets/luobu.v12.0.mjs', './assets/luobu-cinema.v12.0.mjs', './assets/luobu-pwa.v12.0.js', './assets/luobu.v9.1.mjs', './assets/luobu.v9.0.mjs', './assets/luobu.v8.0.mjs', './assets/luobu-cinema.v19.0.mjs', './assets/luobu-piano.v9.0.mp3', './assets/luobu-galaxy.v8.0.mjs', './assets/luobu.v7.8.mjs', './assets/luobu-pwa.v22.0.js', './assets/luobu-core.v7.7.mjs', './assets/luobu-scene.v21.0.mjs', './assets/luobu-preferences.v18.0.mjs', './assets/luobu-studio.v18.0.mjs', './assets/luobu-interaction.v7.7.mjs', './assets/luobu-audio.v7.7.mjs', './assets/luobu-film.v9.0.mjs', './assets/luobu-portrait.v9.0.mjs', './assets/luobu-portrait-builtin.v7.4.webp', './assets/luobu-portrait-builtin.v7.3.webp', './assets/luobu-scene.v7.6.mjs', './assets/luobu-scene.v7.5.mjs', './assets/luobu-scene.v7.4.mjs', './assets/luobu-scene.v7.3.mjs', './assets/luobu-scene.v7.2.mjs', './assets/luobu-scene.v7.1.mjs', './assets/luobu-scene.v7.0.mjs', './assets/luobu-scene.v6.0.mjs', './assets/luobu-scene.v5.0.mjs', './assets/luobu-scene.v4.1.mjs', './assets/luobu.v3.13.mjs', './assets/luobu-scene.v4.0.mjs', './assets/luobu.v4.0.mjs'])
    assert.equal((await request(path, 'cors')).status, 200);
const bundled = await request('./assets/luobu-portrait-builtin.v7.4.webp','cors');
assert.equal(bundled.status,200);assert.equal((await bundled.arrayBuffer()).byteLength,22836);
const oldPortrait=await request('./assets/luobu-portrait-builtin.v7.3.webp','cors');
assert.equal(oldPortrait.status,200);assert.equal((await oldPortrait.arrayBuffer()).byteLength,8896);
assert.equal((await request('./never-cached.html')).status, 503);
assert.equal((await request('./unknown.js', 'cors')).status, 503);
const bus = await request('./bus/v2.html'); assert.equal(bus.status, 503); assert.match(await bus.text(), /公交查询需要联网/);
assert.equal(await request('https://example.test/other-app/page.html'), undefined);
assert.equal(await request('https://other.test/page.html'), undefined);
assert.equal(await request('./luobu.html', 'cors', 'POST'), undefined);
let version; handlers.get('message')({ data: { type: 'HEART_VERSION' }, ports: [{ postMessage(data) { version = data.version; } }] });
assert.equal(version, '22.0-luobu');
console.log('PASS: source invariants, entry equality, offline assets, failed install safety, scoped cache isolation, query URLs, 503 fallback, bus routing, version messages.');
