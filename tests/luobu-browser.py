"""Browser regression tests. Install playwright==1.57.0 and its Chromium browser first.
Run: python tests/luobu-browser.py
Only localhost is used. Screenshots are saved under test-results/.
"""
from __future__ import annotations
import asyncio
import base64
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
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript', '.js': 'text/javascript'}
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
                if os.getenv('LUOBU_PREVIEW_ONLY') == '1' and name != 'mobile':
                    continue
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
                assert await page.locator('#portrait-play').is_enabled()
                assert await page.locator('body').get_attribute('data-portrait-source') == 'builtin'
                assert await page.locator('body').get_attribute('data-portrait-frame') == '280x364'
                assert await page.locator('body').get_attribute('data-portrait-preset') == 'cutout'
                assert await page.locator('body').get_attribute('data-choreography') == 'portrait'
                assert await page.locator('body').get_attribute('data-portrait-style') == 'stardust'
                if name == 'desktop':
                    frame = await page.evaluate("""async () => {const m=await import('./assets/luobu-portrait.v9.0.mjs');const full=await m.loadBuiltinPortrait();const close=m.cropPortraitRaster(full,'closeup');const old=await m.loadBuiltinPortrait('cutout');return {full:[full.width,full.height],crop:close.crop,old:[old.width,old.height],hasTransparency:old.rgba.some((x,i)=>i%4===3&&x===0),focus:full.focus,oldFocus:old.focus,croppedFocus:close.focus};}""")
                    assert frame['full'] == [512,373], frame
                    assert frame['old'] == [280,364] and frame['hasTransparency'], frame
                    assert frame['focus']['cx'] == .28 and frame['oldFocus']['cx'] == .47, frame
                    assert 0 < frame['croppedFocus']['cx'] < 1, frame
                    assert frame['crop']['x'] == 38 and frame['crop']['y'] == 7, frame
                    assert frame['crop']['width'] == 249 and frame['crop']['height'] == 307, frame
                assert await page.evaluate("localStorage.getItem('luobu.portrait.v1')===null")
                await page.wait_for_timeout(200)
                await page.screenshot(path=str(OUT / f'{name}-heart.png'))
                if reduced == 'reduce':
                    # Render the real ambient layer in isolation and inspect GPU pixels.
                    # A center hole, hard radial edge, or camera-dependent plane would fail.
                    ambient = await page.evaluate("""async () => {
                        const THREE = await import('./vendor/three.module.js');
                        const {createVisuals} = await import('./assets/luobu-scene.v8.0.mjs');
                        const r = new THREE.WebGLRenderer({antialias:false, preserveDrawingBuffer:true});
                        try {
                            r.setSize(80,160,false);
                            const {scene,heart,heartU,meteors,meteorU,setPortrait,gu} = createVisuals(r,0.2);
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
                            // Verify that the real vertex shader changes actual rendered pixels.
                            r.setSize(160,160,false);camera.aspect=1;camera.updateProjectionMatrix();
                            camera.position.set(0,0,12);camera.lookAt(0,0,0);
                            for(const child of scene.children) child.visible=child===heart;
                            const pixels=()=>{const a=new Uint8Array(160*160*4);gl.readPixels(0,0,160,160,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};
                            r.render(scene,camera);const before=pixels();
                            heartU.uRipples.value.set([0,0,.19,1]);r.render(scene,camera);const after=pixels();
                            let waveDiff=0;for(let k=0;k<before.length;k++)waveDiff+=Math.abs(before[k]-after[k]);
                            heartU.uRipples.value.fill(0);r.render(scene,camera);const restored=pixels();
                            let restoreDiff=0;for(let k=0;k<before.length;k++)restoreDiff+=Math.abs(before[k]-restored[k]);
                            // Compare real GPU scene endpoints and confirm continuous stage handoff.
                            const difference=(a,b)=>{let n=0;for(let i=0;i<a.length;i++)n+=Math.abs(a[i]-b[i]);return n;};
                            // Isolate each new layer and verify it changes real GPU pixels.
                            const {createGalaxy}=await import('./assets/luobu-galaxy.v8.0.mjs');
                            const fx=createGalaxy(THREE,scene,heartU,gu);
                            const prefs={theme:'rose',stars:false,quality:'auto'};
                            heart.visible=false;
                            const draw=()=>{r.render(scene,camera);return pixels();};
                            const emptyLayer=draw();
                            fx.update(2,prefs,false,true,1);
                            const falling=draw();
                            fx.update(6.3,prefs,false,true,1);
                            if(difference(falling,draw())<5000)throw Error('Petals did not gather');
                            fx.update(7,prefs,true,true,1);
                            if(difference(emptyLayer,draw()))throw Error('Reduced motion showed petals');
                            fx.update(8,prefs,false,false,1);
                            fx.trace(0,0);
                            if(difference(emptyLayer,draw())<100)throw Error('Missing fingertip trail');
                            fx.update(9,prefs,false,false,1);
                            if(difference(emptyLayer,draw()))throw Error('Trail did not fade');
                            fx.update(10,{...prefs,stars:true},false,false,1);
                            if(difference(emptyLayer,draw())<5000)throw Error('Missing spiral');
                            fx.update(11,prefs,false,false,1);
                            heart.visible=true;
                            const shape=(phase,progress)=>{heartU.uPhase.value=phase;heartU.uProgress.value=progress;r.render(scene,camera);return pixels();};
                            heartU.uChoreography.value=3;
                            const galaxy=shape(2,1),galaxyStart=shape(3,0),star=shape(3,1),starStart=shape(4,0),message=shape(4,1);
                            const galaxyDiff=difference(galaxy,star),starDiff=difference(star,message);
                            const galaxySeam=difference(galaxy,galaxyStart),starSeam=difference(star,starStart);
                            // Synthetic RGBA only: no personal portrait is stored in source or CI.
                            const {samplePortrait}=await import('./assets/luobu-portrait.v9.0.mjs');
                            const rgba=new Uint8Array(32*64*4);
                            for(let y=4;y<60;y++)for(let x=4;x<28;x++){
                                const k=(y*32+x)*4;rgba.set(x<16?[240,25,35,255]:[25,70,240,255],k);
                            }
                            setPortrait(samplePortrait(rgba,32,64,50000));
                            heartU.uChoreography.value=4;heartU.uPortraitHeight.value=7;heartU.uPortraitPointSize.value=1.5;
                            const portraitEnd=shape(2,1),portraitHold=shape(3,0),portraitText=shape(4,0);
                            const portraitDiff=difference(portraitHold,before),portraitSeam=difference(portraitEnd,portraitHold),portraitTextSeam=difference(portraitHold,portraitText);
                            let red=0,blue=0;
                            for(let y=24;y<135;y++)for(let x=30;x<130;x++){const k=(y*160+x)*4;if(x<80&&portraitHold[k]>portraitHold[k+2]+20)red++;if(x>=80&&portraitHold[k+2]>portraitHold[k]+20)blue++;}
                            // Dense neutral swatches must retain shadow/highlight separation rather than add to white.
                            const tonal=new Uint8Array(32*64*4);
                            for(let y=4;y<60;y++)for(let x=4;x<28;x++){
                                const k=(y*32+x)*4,v=x<16?40:185;tonal.set([v,v,v,255],k);
                            }
                            setPortrait(samplePortrait(tonal,32,64,50000));
                            heartU.uPortraitPointSize.value=3;
                            heartU.uPortraitStyle.value=0;
                            const faithful=shape(3,0);
                            const grayAt=(pixels,x,y)=>{const k=(y*160+x)*4;return (pixels[k]+pixels[k+1]+pixels[k+2])/3;};
                            const mean=(pixels,x0,x1,y0,y1)=>{let sum=0,n=0;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){sum+=grayAt(pixels,x,y);n++;}return sum/n;};
                            const shadowMean=mean(faithful,62,76,75,103),highlightMean=mean(faithful,84,98,75,103);
                            heartU.uPortraitStyle.value=1;
                            const dust=shape(3,0),styleDiff=difference(faithful,dust);
                            heart.visible=false;meteors.visible=false;r.render(scene,camera);const blank=pixels();
                            meteors.visible=true;meteorU.uTime.value=0.65;meteorU.uAspect.value=1;r.render(scene,camera);
                            const meteorDiff=difference(blank,pixels());
                            return {front,rotated,landscape,waveDiff,restoreDiff,galaxyDiff,starDiff,galaxySeam,starSeam,meteorDiff,portraitDiff,portraitSeam,portraitTextSeam,red,blue,shadowMean,highlightMean,styleDiff};
                        } finally { r.dispose(); r.forceContextLoss(); }
                    }""")
                    for view in ('front','rotated','landscape'):
                        values = ambient[view]
                        assert all(a >= b for a,b in zip(values,values[1:])), ambient
                        assert values[0] > values[-1] + 3, ambient
                    assert ambient['front'] == ambient['rotated'], ambient
                    assert ambient['waveDiff'] > 1000, ambient
                    assert ambient['restoreDiff'] == 0, ambient
                    assert ambient['galaxyDiff'] > 10000 and ambient['starDiff'] > 10000, ambient
                    assert ambient['galaxySeam'] < 5000 and ambient['starSeam'] < 5000, ambient
                    assert ambient['meteorDiff'] > 100, ambient
                    assert ambient['portraitDiff'] > 10000 and ambient['red'] > 100 and ambient['blue'] > 100, ambient
                    assert ambient['portraitSeam'] < 5000 and ambient['portraitTextSeam'] < 5000, ambient
                    assert 10 < ambient['shadowMean'] < 70, ambient
                    assert 100 < ambient['highlightMean'] < 220 and ambient['highlightMean']-ambient['shadowMean'] > 70, ambient
                    assert ambient['styleDiff'] > 10000, ambient
                    a = await page.evaluate('window.__draws')
                    await page.wait_for_timeout(300)
                    assert await page.evaluate('window.__draws') == a, 'Reduced-motion idle must stop drawing'
                if mobile:
                    await page.click('#settings')
                    await page.select_option('#cinema-format','square')
                    await page.click('#cinema-play')
                    if reduced == 'reduce':
                        assert not await page.locator('#cinema').is_visible()
                        assert '静谧' in await page.locator('#cinema-note').inner_text()
                    else:
                        await page.wait_for_function("document.querySelector('#cinema').dataset.act === '1'")
                        await page.click('#cinema-toggle')
                        assert await page.get_attribute('#cinema','data-paused') == 'true'
                        assert await page.eval_on_selector('#playback', 'd=>d.scrollWidth<=d.clientWidth')
                        await page.select_option('#cinema-chapters','2')
                        assert await page.get_attribute('#cinema','data-act') == '3'
                        await page.press('#cinema-seek','ArrowRight')
                        assert abs(float(await page.input_value('#cinema-seek')) - 6.64) < .001
                        async with page.expect_download() as download:
                            await page.click('#cinema-still')
                        saved = await download.value
                        assert saved.suggested_filename == 'luobu-3-6640.png'
                        await saved.save_as(OUT / saved.suggested_filename)
                        png = (OUT / saved.suggested_filename).read_bytes()
                        assert png.startswith(b'\x89PNG') and len(png) > 10000
                        assert int.from_bytes(png[16:20],'big') == int.from_bytes(png[20:24],'big')
                        for act, second in enumerate([1.25, 4.5, 6.63, 10, 14.9, 16.45], start=1):
                            await page.locator('#cinema-seek').evaluate("""(slider,t)=>{
                                slider.value=t;
                                slider.dispatchEvent(new Event('input'));
                            }""",second)
                            assert await page.get_attribute('#cinema','data-act') == str(act)
                            await page.screenshot(path=OUT / f'cinema-{act}.png')
                        await page.press('#cinema-seek','End')
                        assert await page.inner_text('#cinema-toggle') == '重播'
                        await page.click('#cinema-toggle')
                        assert await page.get_attribute('#cinema','data-act') == '1'
                        assert await page.get_attribute('#cinema','data-paused') == 'false'
                        await page.click('#cinema-close')
                        assert not await page.locator('#cinema canvas').count()
                    await page.click('#settings-close')
                    if os.getenv('LUOBU_PREVIEW_ONLY') == '1':
                        assert not errors, errors
                        reports.append({'case': 'mobile preview', 'result': 'PASS'})
                        await context.close()
                        continue
                # Scenes are drafts until saved. Keep the user's text and portrait.
                await page.click('#settings')
                await page.fill('#pref-message', '洛布辛苦了')
                for key, theme, story in [('rose','rose','portrait'), ('sky','aurora','journey'),
                                          ('sun','gold','orbit'), ('night','moon','gentle')]:
                    await page.click(f'[data-scene="{key}"]')
                    assert await page.input_value('#pref-theme') == theme
                    assert await page.input_value('#pref-choreography') == story
                    assert await page.input_value('#pref-message') == '洛布辛苦了'
                    assert await page.input_value('#pref-portraitPreset') == 'cutout'
                    assert await page.locator('[data-scene][aria-pressed=true]').count() == 1
                assert await page.eval_on_selector('#settings-dialog','d=>d.scrollWidth<=d.clientWidth')
                await page.screenshot(path=OUT / f'{name}-scenes.png')
                await page.click('#settings-close')
                await page.click('#settings')
                assert await page.input_value('#pref-theme') == 'classic'
                await page.click('#settings-close')
                if reduced == 'reduce':
                    await page.click('#pause')
                    await page.click('#settings')
                    await page.click('[data-scene="night"]')
                    await page.click('#scene-play')
                    await page.wait_for_function("document.body.dataset.state === 'textHold' && document.body.dataset.paused === 'false'")
                    await page.wait_for_function("document.body.dataset.state === 'idle'", timeout=15000)
                    await page.click('#settings')
                    await page.click('#settings-reset')
                    await page.click('#settings-apply')
                # Studio settings, PNG capture, theme persistence and custom message.
                await page.locator('#settings').click()
                assert await page.locator('#settings-dialog').is_visible()
                await page.locator('#pref-choreography').select_option('classic')
                await page.locator('#pref-theme').select_option('gold')
                await page.locator('#pref-message').fill('谢谢洛布')
                await page.locator('#pref-quality').select_option('eco')
                await page.locator('#pref-motion').select_option('quiet')
                await page.locator('#pref-ambient').select_option('0.5')
                await page.locator('#pref-stars').uncheck()
                await page.locator('#snapshot').click()
                await page.locator('#snapshot-preview').wait_for(state='visible',timeout=15000)
                await page.wait_for_function("document.getElementById('snapshot-preview').naturalWidth > 0")
                assert (await page.locator('#snapshot-download').get_attribute('href')).startswith('blob:')
                assert await page.evaluate('''() => { const im=document.getElementById('snapshot-preview');const c=document.createElement('canvas');c.width=c.height=100;const g=c.getContext('2d');g.drawImage(im,0,0,100,100);const d=g.getImageData(0,0,100,100).data;let n=0;for(let i=0;i<d.length;i+=4)if(Math.max(d[i],d[i+1],d[i+2])>45)n++;return n>15; }'''), 'PNG must contain the rendered particles'
                assert await page.locator('body').get_attribute('data-theme') == 'gold'
                assert await page.locator('body').get_attribute('data-message') == '谢谢洛布'
                assert await page.locator('body').get_attribute('data-quality') == 'eco'
                assert await page.locator('body').get_attribute('data-motion') == 'reduced'
                await page.screenshot(path=str(OUT / f'{name}-studio.png'))
                await page.locator('#enter-focus').click()
                assert await page.locator('#exit-focus').is_visible()
                assert not await page.locator('#topbar').is_visible()
                await page.locator('#focus-pause').click()
                assert await page.locator('#focus-pause').get_attribute('aria-pressed') == 'true'
                await page.locator('#focus-pause').click()
                await page.locator('#exit-focus').click()
                await page.reload()
                await page.wait_for_function("document.body.dataset.ready === 'true'",timeout=60000)
                assert await page.locator('body').get_attribute('data-theme') == 'gold'
                assert await page.locator('body').get_attribute('data-message') == '谢谢洛布'
                await page.locator('#replay').click()
                await page.wait_for_function("document.body.dataset.state === 'textHold'",timeout=15000)
                assert '谢谢洛布' in await page.locator('#story-status').text_content()
                await page.wait_for_function("document.body.dataset.state === 'idle'",timeout=15000)
                await page.locator('#settings').click()
                await page.locator('#settings-reset').click()
                await page.locator('#settings-apply').click()
                assert await page.locator('body').get_attribute('data-theme') == 'classic'
                assert await page.locator('body').get_attribute('data-message') == '洛布辛苦啦'
                assert await page.locator('body').get_attribute('data-choreography') == 'portrait'
                assert await page.locator('body').get_attribute('data-portrait-preset') == 'cutout'
                assert await page.locator('body').get_attribute('data-portrait-style') == 'stardust'
                # Also retain the original classic-animation regression.
                await page.locator('#settings').click()
                await page.locator('#pref-choreography').select_option('classic')
                await page.locator('#settings-apply').click()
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
                if reduced == 'reduce':
                    # Both sources remain selectable; explicitly test the full rose photo.
                    await page.locator('#settings').click()
                    await page.locator('#pref-portraitPreset').select_option('rose')
                    await page.locator('#settings-apply').click()
                    await page.locator('#portrait-play').click()
                    await page.wait_for_function("document.body.dataset.state==='hold'",timeout=30000)
                    assert await page.locator('body').get_attribute('data-portrait-source') == 'builtin'
                    await page.wait_for_timeout(200)
                    await page.screenshot(path=str(OUT / 'mobile-builtin-full-photo.png'))
                    await page.wait_for_function("document.body.dataset.state==='textHold'",timeout=30000)
                    await page.wait_for_function("document.body.dataset.state==='idle'",timeout=30000)
                if reduced == 'reduce':
                    # Re-select the original transparent portrait without replacing either source.
                    await page.locator('#settings').click()
                    await page.locator('#pref-portraitPreset').select_option('cutout')
                    await page.locator('#pref-portraitCrop').select_option('full')
                    await page.locator('#pref-portraitHold').select_option('5')
                    await page.locator('#settings-apply').click()
                    assert await page.locator('body').get_attribute('data-portrait-preset') == 'cutout'
                    await page.reload()
                    await page.wait_for_function("document.body.dataset.ready === 'true'",timeout=60000)
                    assert await page.locator('body').get_attribute('data-portrait-preset') == 'cutout'
                    assert await page.locator('body').get_attribute('data-portrait-frame') == '280x364'
                    await page.locator('#portrait-play').click()
                    await page.wait_for_function("document.body.dataset.state==='hold'",timeout=30000)
                    await page.wait_for_timeout(200)
                    await page.screenshot(path=str(OUT / 'mobile-builtin-transparent-portrait.png'))
                    await page.wait_for_function("document.body.dataset.state==='idle'",timeout=30000)
                if name in ('desktop','reduced'):
                    # Upload a locally generated transparent PNG, verify persistence and the real story.
                    synthetic = await page.evaluate("""() => {
                        const c=document.createElement('canvas');c.width=100;c.height=160;const g=c.getContext('2d');
                        g.fillStyle='#1748c9';g.beginPath();g.ellipse(50,32,25,29,0,0,Math.PI*2);g.fill();
                        g.fillStyle='#f8bad5';g.beginPath();g.moveTo(28,59);g.lineTo(72,59);g.lineTo(94,154);g.lineTo(6,154);g.closePath();g.fill();
                        return c.toDataURL('image/png').split(',')[1];
                    }""")
                    await page.locator('#settings').click()
                    await page.locator('#portrait-file').set_input_files({'name':'synthetic-portrait.png','mimeType':'image/png','buffer':base64.b64decode(synthetic)})
                    await page.wait_for_function("document.body.dataset.portraitSource==='local'",timeout=15000)
                    await page.wait_for_function("document.getElementById('pref-portraitPreset').value==='local'",timeout=15000)
                    await page.wait_for_function("document.getElementById('pref-choreography').value==='portrait'",timeout=15000)
                    assert await page.locator('#portrait-preview').is_visible()
                    if name == 'desktop':
                        await page.locator('#pref-portraitPreset').select_option('cutout')
                        await page.locator('#settings-apply').click()
                        assert await page.locator('body').get_attribute('data-portrait-preset') == 'cutout'
                        assert await page.evaluate("localStorage.getItem('luobu.portrait.v1')!==null")
                        await page.locator('#settings').click()
                        await page.locator('#pref-portraitPreset').select_option('local')
                    await page.locator('#pref-portraitStyle').select_option('faithful')
                    await page.locator('#pref-portraitHold').select_option('8')
                    await page.locator('#pref-portraitCrop').select_option('closeup')
                    await page.locator('#portrait-capture').click()
                    await page.locator('#snapshot-result').wait_for(state='visible',timeout=15000)
                    await page.wait_for_function("document.getElementById('snapshot-preview').naturalWidth>0")
                    assert await page.locator('#snapshot-download').get_attribute('download') == 'luobu-portrait.png'
                    assert await page.locator('body').get_attribute('data-state') == 'idle'
                    assert await page.evaluate("""() => {
                        const c=document.createElement('canvas');c.width=c.height=100;
                        const g=c.getContext('2d');g.drawImage(document.getElementById('snapshot-preview'),0,0,100,100);
                        const d=g.getImageData(0,0,100,100).data;let blue=0,pink=0;
                        for(let i=0;i<d.length;i+=4){if(d[i+2]>d[i]+25&&d[i+2]>65)blue++;if(d[i]>d[i+1]+15&&d[i]>85)pink++;}
                        return blue>20&&pink>20;
                    }"""), 'Portrait preview must contain both source colors'
                    await page.screenshot(path=str(OUT / f'{name}-portrait-preview.png'))
                    await page.locator('#settings-apply').click()
                    await page.reload()
                    await page.wait_for_function("document.body.dataset.ready === 'true'",timeout=60000)
                    assert await page.locator('body').get_attribute('data-portrait-ready') == 'true'
                    assert await page.locator('body').get_attribute('data-choreography') == 'portrait'
                    assert await page.locator('body').get_attribute('data-portrait-hold') == '8'
                    assert await page.locator('body').get_attribute('data-portrait-style') == 'faithful'
                    assert await page.locator('body').get_attribute('data-portrait-source') == 'local'
                    assert await page.locator('body').get_attribute('data-portrait-crop') == 'closeup'
                    await page.locator('#replay').click()
                    await page.wait_for_function("document.body.dataset.state==='hold'",timeout=30000)
                    assert '她的样子' in await page.locator('#chapter-label').text_content()
                    await page.locator('#pause').click()
                    await page.screenshot(path=str(OUT / f'{name}-synthetic-portrait.png'))
                    if mobile:
                        await page.set_viewport_size({'width':844,'height':390})
                        await page.wait_for_timeout(150)
                        await page.screenshot(path=str(OUT / f'{name}-synthetic-portrait-landscape.png'))
                        await page.set_viewport_size({'width':width,'height':height})
                    await page.locator('#pause').click()
                    assert await page.locator('body').get_attribute('data-paused') == 'false'
                    await page.wait_for_function("document.body.dataset.state==='textHold'",timeout=30000)
                    await page.wait_for_function("document.body.dataset.state==='idle'",timeout=30000)
                    await page.locator('#settings').click()
                    await page.locator('#portrait-delete').click()
                    assert await page.locator('body').get_attribute('data-portrait-ready') == 'true'
                    assert await page.locator('body').get_attribute('data-portrait-source') == 'builtin'
                    assert await page.evaluate("localStorage.getItem('luobu.portrait.v1')===null")
                    assert await page.locator('#pref-choreography').input_value() == 'portrait'
                    await page.locator('#pref-choreography').select_option('classic')
                    await page.locator('#pref-portraitCrop').select_option('full')
                    await page.locator('#settings-apply').click()
                if name == 'desktop':
                    # Exercise the real desktop gesture and new choreography; the date stays local.
                    await page.locator('#settings').click()
                    await page.locator('#pref-quality').select_option('fluid')
                    await page.locator('#pref-gesture').select_option('ripple')
                    await page.locator('#pref-choreography').select_option('orbit')
                    await page.locator('#pref-anniversary').fill('2030-01-01')
                    await page.locator('#pref-sound').check()
                    await page.locator('#sound-preview').click()
                    await page.wait_for_function("!document.getElementById('sound-preview').disabled")
                    await page.locator('#settings-apply').click()
                    assert await page.locator('body').get_attribute('data-quality') == 'fluid'
                    assert await page.locator('body').get_attribute('data-gesture') == 'ripple'
                    assert await page.locator('body').get_attribute('data-choreography') == 'orbit'
                    assert await page.locator('#anniversary-badge').is_visible()
                    await page.mouse.move(width*.48,height*.5)
                    await page.mouse.down()
                    await page.mouse.move(width*.53,height*.51,steps=5)
                    await page.wait_for_function("Number(document.body.dataset.rippleCount)>0")
                    await page.mouse.up()
                    assert await page.locator('body').get_attribute('data-state') == 'idle'
                    await page.wait_for_function("document.body.dataset.rippleCount==='0'",timeout=15000)
                    await page.locator('#replay').click()
                    await page.wait_for_function("document.body.dataset.state === 'textHold'",timeout=60000)
                    await page.wait_for_function("document.body.dataset.state === 'idle'",timeout=60000)
                    await page.reload()
                    await page.wait_for_function("document.body.dataset.ready === 'true'",timeout=60000)
                    assert await page.locator('body').get_attribute('data-choreography') == 'orbit'
                    assert await page.locator('body').get_attribute('data-sound') == 'true'
                    assert await page.locator('#anniversary-badge').is_visible()
                    await page.locator('#settings').click()
                    await page.locator('#settings-reset').click()
                    await page.locator('#settings-apply').click()
                    assert not await page.locator('#anniversary-badge').is_visible()
                    # A glyph mask may use a font, but the visible canvas must draw particles.
                    particle_stats = await page.evaluate("""async () => {
                        const {makeShow}=await import('./assets/luobu-cinema.v12.0.mjs');
                        const c=document.createElement('canvas');c.width=390;c.height=720;
                        const ctx=c.getContext('2d',{willReadFrequently:true});
                        const raster={rgba:new Uint8Array(32*32*4).fill(255),width:32,height:32};
                        const draw=makeShow(c,raster,{message:'洛布辛苦啦愿星光一直伴你',portraitCrop:'full'},50000);
                        const rect=ctx.fillRect.bind(ctx);
                        let dots=0;
                        ctx.fillText=()=>{throw Error('Solid text in the movie');};
                        ctx.fillRect=(x,y,w,h)=>{if(w<6&&h<6)dots++;rect(x,y,w,h);};
                        return [6.3,8-0.6,12.6,14.9,16.8,5.4,8].map(t=>{
                            dots=0;draw(t);
                            const pixels=ctx.getImageData(0,0,c.width,c.height).data;
                            let upper=0,lower=0;
                            for(let i=0;i<pixels.length;i+=4){
                                if(pixels[i]>145&&pixels[i+1]>95){
                                    if(i/4/c.width<c.height*.48)upper++;else lower++;
                                }
                            }
                            return {dots,upper,lower};
                        });
                    }""")
                    for frame in particle_stats[:2]:
                        assert frame['dots'] > 10000 and min(frame['upper'],frame['lower']) > 100, frame
                    assert particle_stats[3]['dots'] > particle_stats[2]['dots']*2
                    for frame in particle_stats[3:5]:
                        assert frame['dots'] > 1400 and min(frame['upper'],frame['lower']) > 400, frame
                    for frame in particle_stats[5:]:
                        assert frame['dots'] > 10000 and min(frame['upper'],frame['lower']) > 50, frame
                    # Exercise the entire six-act export with a real piano track.
                    await page.click('#settings')
                    await page.select_option('#cinema-format','portrait')
                    await page.check('#cinema-piano')
                    # Collect chapter changes independently of screenshot/encoder latency.
                    await page.evaluate("""() => {
                        const d=document.querySelector('#cinema');
                        window.recordedActs=[];
                        const observer=new MutationObserver(()=>{
                            if(d.dataset.act!=='0')recordedActs.push(d.dataset.act);
                            if(d.dataset.act==='6')observer.disconnect();
                        });
                        observer.observe(d,{attributes:true,attributeFilter:['data-act']});
                    }""")
                    await page.click('#cinema-record')
                    assert not await page.locator('#playback').is_visible()
                    await page.locator('#cinema-save').wait_for(state='visible',timeout=35000)
                    assert await page.evaluate('recordedActs') == list('123456')
                    await page.wait_for_function("document.querySelector('#cinema-video').videoWidth>0")
                    assert await page.locator('#cinema-video').evaluate('v=>Math.abs(v.videoWidth/v.videoHeight-9/16)<.005')
                    audio_length = await page.evaluate("""async ()=>{
                        const data=await (await fetch(document.querySelector('#cinema-save').href)).arrayBuffer();
                        const audio=new AudioContext();
                        try{return (await audio.decodeAudioData(data)).duration;}finally{await audio.close();}
                    }""")
                    assert 16 < audio_length < 22, audio_length
                    await page.click('#cinema-close')
                    await page.click('#settings-close')
                    # V7: full multi-stage journey with real native canvas recording.
                    await page.locator('#settings').click()
                    await page.locator('#pref-choreography').select_option('journey')
                    await page.locator('#pref-meteors').check()
                    await page.locator('#pref-quality').select_option('eco')
                    await page.locator('#pref-speed').select_option('1.25')
                    assert await page.locator('#record-film').is_enabled(), 'Chromium test runner must support captureStream and MediaRecorder'
                    await page.locator('#record-film').click()
                    await page.wait_for_function("document.body.dataset.recording === 'true'",timeout=15000)
                    assert await page.locator('body').get_attribute('data-meteors') == 'true'
                    await page.wait_for_function("document.body.dataset.state === 'out'",timeout=20000)
                    assert '星河' in await page.locator('#chapter-label').text_content()
                    await page.screenshot(path=str(OUT / 'desktop-galaxy.png'))
                    await page.wait_for_function("document.body.dataset.state === 'hold'",timeout=20000)
                    await page.wait_for_function("document.body.dataset.state === 'textHold'",timeout=20000)
                    assert '寄语' in await page.locator('#chapter-label').text_content()
                    await page.locator('#film-dialog').wait_for(state='visible',timeout=35000)
                    await page.wait_for_function("document.getElementById('film-video').videoWidth > 0",timeout=15000)
                    result = await page.evaluate("""async () => {
                        const video=document.getElementById('film-video');
                        await video.play();
                        await new Promise(resolve=>setTimeout(resolve,250));
                        video.pause();
                        const canvas=document.createElement('canvas');canvas.width=canvas.height=100;
                        const ctx=canvas.getContext('2d');ctx.drawImage(video,0,0,100,100);
                        const d=ctx.getImageData(0,0,100,100).data;
                        let bright=0;for(let i=0;i<d.length;i+=4)if(Math.max(d[i],d[i+1],d[i+2])>45)bright++;
                        const blob=await fetch(video.src).then(r=>r.blob());
                        return {width:video.videoWidth,height:video.videoHeight,bytes:blob.size,bright,type:blob.type};
                    }""")
                    assert result['width'] <= 1080 and result['height'] <= 1080, result
                    assert result['bytes'] > 1000 and result['bright'] > 15, result
                    assert await page.locator('#film-download').get_attribute('href')
                    await page.screenshot(path=str(OUT / 'desktop-film.png'))
                    await page.locator('#film-close').click()
                    await page.wait_for_function("document.body.dataset.state === 'idle'",timeout=30000)
                    # Cancel a second recording and verify the preview is not opened.
                    await page.locator('#settings').click()
                    await page.locator('#record-film').click()
                    await page.wait_for_function("document.body.dataset.recording === 'true'",timeout=15000)
                    await page.locator('#film-cancel').click()
                    await page.wait_for_function("document.body.dataset.recording === 'false'",timeout=15000)
                    assert not await page.locator('#film-dialog').is_visible()
                    await page.locator('#film-dismiss').click()
                    await page.wait_for_function("document.body.dataset.state === 'idle'",timeout=30000)
                    await page.locator('#settings').click()
                    await page.locator('#settings-reset').click()
                    await page.locator('#settings-apply').click()
                    # Exercise the live loop at 30 FPS without scheduling a second RAF.
                    await page.locator('#settings').click()
                    await page.locator('#pref-quality').select_option('eco')
                    await page.locator('#pref-loop').check()
                    await page.locator('#settings-apply').click()
                    await page.wait_for_function("document.body.dataset.state !== 'idle'",timeout=35000)
                    await page.wait_for_function("document.body.dataset.state === 'idle'",timeout=35000)
                    await page.locator('#settings').click()
                    await page.locator('#settings-reset').click()
                    await page.locator('#settings-apply').click()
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
                assert await page.locator('body').get_attribute('data-portrait-source') == 'builtin'
                assert await page.locator('#portrait-play').is_enabled()
                # Both exact versioned image files are available offline and can be selected.
                if name == 'mobile':
                    await page.locator('#settings').click()
                    await page.locator('#pref-portraitPreset').select_option('cutout')
                    await page.locator('#settings-apply').click()
                    assert await page.locator('body').get_attribute('data-portrait-preset') == 'cutout'
                    await page.reload()
                    await page.wait_for_function("document.body.dataset.ready === 'true'",timeout=60000)
                    assert await page.locator('body').get_attribute('data-portrait-preset') == 'cutout'
                    await page.locator('#settings').click()
                    await page.locator('#pref-portraitPreset').select_option('rose')
                    await page.locator('#settings-apply').click()
                    assert await page.locator('body').get_attribute('data-portrait-preset') == 'rose'
                assert not errors, errors
                reports.append({'case': name, 'result': 'PASS', 'checks': ['50k particles', 'story', 'studio preferences', 'PNG capture', 'focus mode', 'local persistence', 'pause', 'context recovery', 'install dialog', 'share fallback', 'offline reload']})
                await context.close()
            await browser.close()
    finally:
        server.shutdown()
        (OUT / 'results.json').write_text(json.dumps(reports, ensure_ascii=False, indent=2))
    print(json.dumps(reports, ensure_ascii=False, indent=2))

if __name__ == '__main__':
    asyncio.run(main())
