"""Browser regression tests. Install playwright==1.57.0 and its Chromium browser first.
Run: python tests/luobu-browser.py
Only localhost is used. Screenshots are saved under test-results/.
"""
from __future__ import annotations
import asyncio
import functools
import http.server
import json
import os
from pathlib import Path
import threading
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test-results'
OUT.mkdir(exist_ok=True)
class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

async def main() -> None:
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(ROOT.parent)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}/{ROOT.name}/'
    reports = []
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True, args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
            for name, width, height, reduced, mobile in [
                ('desktop', 1280, 800, 'no-preference', False),
                ('mobile', 390, 844, 'no-preference', True),
                ('reduced', 390, 844, 'reduce', True),
            ]:
                context = await browser.new_context(viewport={'width': width, 'height': height},
                    device_scale_factor=1, is_mobile=mobile, has_touch=mobile, reduced_motion=reduced)
                await context.add_init_script('''
                    window.__draws = 0;
                    for (const name of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
                        const proto = window[name]?.prototype;
                        if (!proto) continue;
                        for (const method of ['drawArrays', 'drawElements']) {
                            const original = proto[method];
                            proto[method] = function(...args) { window.__draws++; return original.apply(this, args); };
                        }
                    }
                ''')
                page = await context.new_page()
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                # Record shader errors separately from intentionally simulated offline HTTP failures.
                page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' and 'THREE' in msg.text else None)
                await page.goto(base + 'luobu.html')
                await page.wait_for_function("document.body.dataset.ready === 'true'", timeout=60000)
                assert await page.locator('body').get_attribute('data-particles') == '50000'
                assert await page.locator('#replay').is_enabled()
                await page.wait_for_timeout(200)
                await page.screenshot(path=str(OUT / f'{name}-heart.png'))
                if reduced == 'reduce':
                    # Render the real ambient layer in isolation and inspect GPU pixels.
                    # A center hole, hard radial edge, or camera-dependent plane would fail.
                    ambient = await page.evaluate("""async () => {
                        const THREE = await import('./vendor/three.module.js');
                        const {createVisuals} = await import('./assets/luobu-scene.v4.1.mjs');
                        const r = new THREE.WebGLRenderer({antialias:false, preserveDrawingBuffer:true});
                        try {
                            r.setSize(80,160,false);
                            const {scene} = createVisuals(r,0.2);
                            for (const child of scene.children)
                                child.visible = child.name === 'ambient-nebula';
                            const camera = new THREE.PerspectiveCamera(50,0.5,0.1,100);
                            camera.position.z = 12;
                            const gl = r.getContext();
                            const sample = (x,y) => {
                                const pixel = new Uint8Array(4);
                                gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
                                return pixel[2];
                            };
                            const read = () => [80,100,120,150].map(y=>sample(40,y));
                            r.render(scene,camera);
                            const front = read();
                            camera.position.set(5,3,-7); camera.lookAt(0,0,0);
                            r.render(scene,camera);
                            const rotated = read();
                            r.setSize(160,80,false);
                            camera.aspect=2; camera.updateProjectionMatrix();
                            r.render(scene,camera);
                            const landscape=[40,50,60,75].map(y=>sample(80,y));
                            return {front,rotated,landscape};
                        } finally { r.dispose(); r.forceContextLoss(); }
                    }""")
                    for view in ('front','rotated','landscape'):
                        values = ambient[view]
                        assert all(a >= b for a,b in zip(values,values[1:])), ambient
                        assert values[0] > values[-1] + 3, ambient
                    assert ambient['front'] == ambient['rotated'], ambient
                    a = await page.evaluate('window.__draws')
                    await page.wait_for_timeout(300)
                    assert await page.evaluate('window.__draws') == a, 'Reduced-motion idle must stop drawing'
                await page.locator('#replay').click()
                await page.wait_for_function("document.body.dataset.state === 'textHold'", timeout=60000)
                if reduced == 'reduce':
                    await page.wait_for_timeout(180)
                    draws = await page.evaluate('window.__draws')
                    await page.wait_for_timeout(250)
                    assert await page.evaluate('window.__draws') == draws, 'Static reduced-motion message must not redraw'
                await page.locator('#pause').click()
                assert await page.locator('#pause').get_attribute('aria-pressed') == 'true'
                assert await page.locator('#replay').is_disabled()
                draws = await page.evaluate('window.__draws')
                await page.wait_for_timeout(250)
                assert await page.evaluate('window.__draws') == draws, 'Paused animation must not redraw'
                assert await page.locator('body').get_attribute('data-state') == 'textHold'
                await page.screenshot(path=str(OUT / f'{name}-text.png'))
                if mobile:
                    await page.set_viewport_size({'width': 844, 'height': 390})
                    await page.wait_for_timeout(150)
                    await page.screenshot(path=str(OUT / f'{name}-landscape.png'))
                    await page.set_viewport_size({'width': width, 'height': height})
                # Context loss/recovery must keep pause state and re-enable the right buttons.
                await page.evaluate('''() => {
                    const c = document.querySelector('canvas');
                    const gl = c.getContext('webgl2') || c.getContext('webgl');
                    window.__loss = gl.getExtension('WEBGL_lose_context');
                    if (!window.__loss) throw new Error('Context-loss extension unavailable');
                    window.__loss.loseContext();
                }''')
                await page.wait_for_function("document.getElementById('loading').classList.contains('error')")
                assert await page.locator('#pause').is_disabled()
                await page.wait_for_timeout(150)
                await page.evaluate('window.__loss.restoreContext()')
                await page.wait_for_function("document.getElementById('loading').hidden", timeout=15000)
                assert await page.locator('#pause').is_enabled()
                assert await page.locator('#pause').get_attribute('aria-pressed') == 'true'
                await page.locator('#pause').click()
                await page.wait_for_function("document.body.dataset.state === 'idle'", timeout=60000)
                await page.locator('#reset-view').click()
                await page.locator('#install').click()
                assert await page.locator('#info-dialog').is_visible()
                await page.keyboard.press('Escape')
                # Exercise denied/unavailable Web Share and Clipboard fallback.
                await page.evaluate("Object.defineProperty(navigator, 'share', {value: undefined}); Object.defineProperty(navigator, 'clipboard', {value: undefined});")
                await page.locator('#share').click()
                assert await page.locator('#share-url').input_value() == base + 'luobu.html'
                await page.keyboard.press('Escape')
                await page.wait_for_function('!!navigator.serviceWorker.controller', timeout=30000)
                await context.set_offline(True)
                await page.reload()
                await page.wait_for_function("document.body.dataset.ready === 'true'", timeout=60000)
                await page.wait_for_function("document.getElementById('connection-status').textContent.includes('离线 · 星光已保存')", timeout=15000)
                assert not errors, errors
                reports.append({'case': name, 'result': 'PASS', 'checks': ['50k particles', 'story', 'pause', 'context recovery', 'install dialog', 'share fallback', 'offline reload']})
                await context.close()
            await browser.close()
    finally:
        server.shutdown()
        (OUT / 'results.json').write_text(json.dumps(reports, ensure_ascii=False, indent=2))
    print(json.dumps(reports, ensure_ascii=False, indent=2))

if __name__ == '__main__':
    asyncio.run(main())
