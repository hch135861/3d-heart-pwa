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
LIGHT_ONLY = os.getenv('LUOBU_LIGHT_ONLY')=='1'
LIVE_ONLY = os.getenv('LUOBU_LIVE_ONLY') == '1'
MOON_ONLY = os.getenv('LUOBU_MOON_ONLY') == '1' or LIVE_ONLY or LIGHT_ONLY
HEART_ONLY = os.getenv('LUOBU_HEART_ONLY') == '1'
MOVIE_ONLY = os.getenv('LUOBU_MOVIE_ONLY') == '1'
WEBKIT = os.getenv('LUOBU_WEBKIT') == '1'
PREVIEW_ONLY = WEBKIT or os.getenv('LUOBU_PREVIEW_ONLY') == '1'
OUT = ROOT / 'test-results'
if WEBKIT:
    OUT = OUT / 'webkit'
OUT.mkdir(exist_ok=True, parents=True)
class QuietHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript', '.js': 'text/javascript'}
    def log_message(self, *_):
        pass

async def check_depth(page):
    # Use the production shader and the same camera, distance and pixel ratio
    # for every view. Render selected angles, never a flat rotation of a PNG.
    result = await page.evaluate("""async compare => {
        const THREE = await import('./vendor/three.module.js');
        const {createVisuals} = await import('./assets/luobu-scene.v21.0.mjs');
        const builds = [createVisuals];
        if(compare) builds.unshift((await import('./assets/luobu-scene.v14.0.mjs')).createVisuals);
        const w=420,h=420, angles=[0,37,90];
        const camera=new THREE.PerspectiveCamera(50,1,.1,100);
        const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
        const sheet=document.createElement('canvas');
        sheet.width=w*angles.length;sheet.height=h*builds.length;
        const g=sheet.getContext('2d',{willReadFrequently:true}), stats=[];
        try {
            renderer.setSize(w,h,false);
            for(const [row,build] of builds.entries()){
                const {scene,heart,heartU}=build(renderer,.269);
                for(const child of scene.children) child.visible=child===heart;
                heartU.uTime.value=1.6;
                for(const [col,angle] of angles.entries()){
                    const yaw=angle*Math.PI/180;
                    camera.position.set(12*Math.sin(yaw),1.5,12*Math.cos(yaw));
                    camera.lookAt(0,.3,0);
                    renderer.render(scene,camera);
                    g.drawImage(renderer.domElement,w*col,h*row);
                    const pixels=g.getImageData(w*col,h*row,w,h).data;
                    let left=w,right=0,top=h,bottom=0,lit=0,clipped=0;
                    for(let i=0;i<pixels.length;i+=4){
                        const max=Math.max(pixels[i],pixels[i+1],pixels[i+2]);
                        if(max<42)continue;
                        const x=i/4%w,y=Math.floor(i/4/w);
                        left=Math.min(left,x);right=Math.max(right,x);
                        top=Math.min(top,y);bottom=Math.max(bottom,y);
                        lit++;
                        if(Math.min(pixels[i],pixels[i+1],pixels[i+2])>=250)clipped++;
                    }
                    if(row===builds.length-1)stats.push({angle,width:right-left,height:bottom-top,lit,clipped});
                }
            }
            return {stats,image:sheet.toDataURL()};
        } finally {renderer.dispose();renderer.forceContextLoss();}
    }""", HEART_ONLY)
    (OUT / 'heart-angles.png').write_bytes(base64.b64decode(result['image'].split(',')[1]))
    front,oblique,side=result['stats']
    assert front['width']>300 and front['height']>265, result['stats']
    assert .42<side['width']/front['width']<.68, result['stats']
    assert side['width']<oblique['width']<front['width'], result['stats']
    assert all(s['lit']>4000 and s['clipped']<s['lit']*.08 for s in result['stats']), result['stats']
    return result['stats']

async def check_optics(page):
    result=await page.evaluate("""async benchmark=>{
        const measured=[];
        const THREE=await import('./vendor/three.module.js');
        const {createVisuals}=await import('./assets/luobu-scene.v21.0.mjs');
        const {createOptics}=await import('./assets/luobu-optics.v21.0.mjs');
        const {createComets}=await import('./assets/luobu-motion.v21.0.mjs');
        const width=400,height=400;
        const film=document.createElement('canvas');
        film.width=3*width;film.height=3*height;
        const ctx=film.getContext('2d',{willReadFrequently:true});
        const modes=['clear','depth','glow'];
        const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
        renderer.setSize(width,height,false);
        const camera=new THREE.PerspectiveCamera(50,1,.1,100);
        const visuals=createVisuals(renderer,.274);
        const {scene,heart,heartU}=visuals;
        for(const child of scene.children)child.visible=child===heart;
        const comets=createComets(THREE,heart,heartU);
        const optics=createOptics(renderer,visuals,camera);
        const stats=[];
        try{
            for(const [row,angle] of [0,.68,1.36].entries()){
                camera.position.set(12*Math.sin(angle),1.5,12*Math.cos(angle));
                camera.lookAt(0,.3,0);
                heartU.uTime.value=1.55;
                comets(.8+row,1,false);
                const energies=[];
                for(const [col,mode] of modes.entries()){
                    const actual=optics.draw(mode,1);
                    if(actual!==mode || renderer.getRenderTarget()!==null)throw Error('Optics: '+actual+' vs '+mode);
                    ctx.drawImage(renderer.domElement,col*width,row*height);
                    const p=ctx.getImageData(col*width,row*height,width,height).data;
                    let light=0,white=0,dark=0;
                    for(let i=0;i<p.length;i+=4){
                        light+=p[i]+p[i+1]+p[i+2];
                        if(Math.min(p[i],p[i+1],p[i+2])>249)white++;
                        if(Math.max(p[i],p[i+1],p[i+2])<22)dark++;
                    }
                    energies.push({light,white,dark,corner:p[2]});
                }
                stats.push(energies);
            }
                // Force a pixel readback to include GPU completion. Compare
                // medians within a single context, not hardware promises.
                if(benchmark){
                    const gl=renderer.getContext(), pixel=new Uint8Array(4);
                    for(const [w,h] of [[390,844],[1280,800]]){
                        renderer.setSize(w,h,false);
                        camera.aspect=w/h;camera.updateProjectionMatrix();
                        camera.position.set(4,1.5,11.3);camera.lookAt(0,.3,0);
                        heartU.uHeartScale.value=w<h?.14:.236;
                        const samples=[];
                        for(const mode of modes){
                            const read=[];
                            for(let i=0;i<11;i++){
                                const time=performance.now();
                                heartU.uTime.value=i*.05;
                                optics.draw(mode,1);
                                gl.readPixels(w>>1,h>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
                                if(i>=2)read.push(performance.now()-time);
                            }
                            samples.push([mode,Math.round(10*read.sort((a,b)=>a-b)[4])/10]);
                        }
                        measured.push([w,h,samples]);
                    }
                }
            renderer.setPixelRatio(1.5);renderer.setSize(360,500,false);
            optics.draw('glow',1);
            const released=optics.draw('clear',1)==='clear'&&heartU.heartDepth.value===null;
            const silent=optics.draw('glow',0)==='clear';
            return {image:film.toDataURL(),stats,released,silent,measured,code:renderer.getContext().getError()};
        } finally { optics.release(); renderer.dispose(); renderer.forceContextLoss(); }
    }""",os.getenv('LUOBU_BENCHMARK') == '1')
    if result['measured']:
        print('GPU timings (ms):',result['measured'],flush=True)
    (OUT / 'heart-optics.png').write_bytes(base64.b64decode(result.pop('image').split(',')[1]))
    assert result['code']==0 and result['released'] and result['silent'], result
    for clear,depth,glow in result['stats']:
        assert depth['light'] < clear['light'] and depth['light'] < glow['light'], result
        assert abs(clear['corner']-glow['corner'])<=2 and glow['white']<1500, result
    return result['stats']

async def check_motion(page):
    result=await page.evaluate("""async()=>{
        const THREE=await import('./vendor/three.module.js');
        const {createVisuals}=await import('./assets/luobu-scene.v21.0.mjs');
        const {createComets,BEAT_PERIOD}=await import('./assets/luobu-motion.v21.0.mjs');
        const r=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
        const side=352, sheet=document.createElement('canvas');
        sheet.width=4*side; sheet.height=2*side;
        const g=sheet.getContext('2d',{willReadFrequently:true});
        try{
            r.setSize(side,side,false);
            const camera=new THREE.PerspectiveCamera(50,1,.1,100);
            const {scene,heart,heartU}=createVisuals(r,.271);
            for(const obj of scene.children)obj.visible=obj===heart;
            const trails=createComets(THREE,heart,heartU);
            function render(time,angle,withTrails,i) {
                camera.position.set(12*Math.sin(angle),1.5,12*Math.cos(angle));
                camera.lookAt(0,.3,0);
                heartU.uPulsePhase.value=time%BEAT_PERIOD;
                heartU.uBeatStrength.value=1;
                trails(time,withTrails?1:0,false);
                r.render(scene,camera);
                const x=(i%4)*side,y=Math.floor(i/4)*side;
                g.drawImage(r.domElement,x,y);
                const pixels=g.getImageData(x,y,side,side).data;
                let w=0,x0=side,x1=0;
                for(let k=0;k<pixels.length;k+=4){
                    if(Math.max(pixels[k],pixels[k+1],pixels[k+2])>45){
                        const x=k/4%side;
                        x0=Math.min(x0,x);x1=Math.max(x1,x);
                        w+=pixels[k]+pixels[k+1]+pixels[k+2];
                    }
                }
                return {width:x1-x0,energy:w,pixels};
            }
            const [rest,beat,echo,release]=[0,.39,.67,1.32].map((t,i)=>render(t,0,false,i));
            function diff(a,b) {
                let change=0;
                for(let i=0;i<a.length;i++)change+=Math.abs(a[i]-b[i]);
                return change;
            }
            const trailFrames=[.2,1.1,2.3,3.2].map((t,i)=>{
                const map=render(t,.57*i/3,false,i+4);
                const fx=render(t,.57*i/3,true,i+4);
                return diff(map.pixels,fx.pixels);
            });
            return {width:[rest,beat,echo].map(p=>p.width),energy:[rest,beat,echo].map(p=>p.energy),
                    seam:diff(rest.pixels,release.pixels),trailFrames,image:sheet.toDataURL()};
        }finally{r.dispose();r.forceContextLoss();}
    }""")
    (OUT / 'heart-motion.png').write_bytes(base64.b64decode(result.pop('image').split(',')[1]))
    rest,beat,echo=result['width']
    assert rest+6<beat and rest+2<echo<beat, result
    rest,beat,echo=result['energy']
    assert rest<echo<beat and result['seam']==0, result
    assert min(result['trailFrames'])>1500, result
    return result

async def check_realtime(page):
    await page.click('#settings')
    await page.select_option('#cinema-program','moon')
    await page.select_option('#cinema-format','portrait')
    await page.select_option('#cinema-export','realtime')
    await page.check('#cinema-piano')
    await page.click('#cinema-record')
    await page.wait_for_function("document.querySelector('#cinema').dataset.export==='realtime'")
    await page.wait_for_function("document.querySelector('#cinema').dataset.act==='8'",timeout=46000)
    await page.locator('#cinema-save').wait_for(state='visible',timeout=14000)
    stats=await page.evaluate("""async()=>{
        const {Input,BufferSource,ALL_FORMATS}=await import('./vendor/mediabunny-1.66.8/mediabunny.min.mjs');
        const bytes=await (await fetch(document.querySelector('#cinema-save').href)).arrayBuffer();
        const input=new Input({source:new BufferSource(bytes),formats:ALL_FORMATS});
        try{
            const [video,audio]=await Promise.all([input.getPrimaryVideoTrack(),input.getPrimaryAudioTrack()]);
            return {duration:await video.computeDuration(),sound:await audio.computeDuration(),
                    frames:(await video.computePacketStats()).packetCount,bytes:bytes.byteLength};
        }finally{input.dispose();}
    }""")
    assert 31.4<stats['duration']<34 and 31.4<stats['sound']<34 and stats['frames']>100,stats
    assert stats['bytes']<32*1024*1024, stats
    await page.click('#cinema-close')
    await page.click('#settings-close')
    return stats

async def check_moon(page):
    await page.tap('#moon-quick')
    await page.wait_for_function("document.querySelector('#cinema').dataset.act==='1'")
    assert await page.get_attribute('#cinema','data-program') == 'moon'
    assert await page.locator('#cinema-chapters button').count()==8
    assert await page.get_attribute('#cinema-seek','max') == '32'
    if await page.get_attribute('#cinema','data-paused')!='true':
        await page.click('#cinema-toggle')
    audio=await page.evaluate("""() => ({
        context:Boolean(window.AudioContext||window.webkitAudioContext),
        mp3:document.createElement('audio').canPlayType('audio/mpeg'),
        quiet:document.querySelector('#cinema').dataset.quiet==='true'
    })""")
    if not audio['context']:
        print('Preview audio capabilities:',audio,flush=True)
    if audio['quiet'] or not (audio['context'] or audio['mp3']):
        assert await page.is_hidden('#cinema-sound')
    else:
        await page.click('#cinema-sound')
        await page.wait_for_function("document.querySelector('#cinema-sound').getAttribute('aria-pressed')==='true'")
        assert await page.get_attribute('#cinema','data-paused')=='true'
        await page.click('#cinema-toggle')
        await page.wait_for_function("document.querySelector('#cinema').dataset.paused==='false'")
        if not audio['context']:
            await page.wait_for_function("""()=> {
                const track=document.querySelector('#cinema audio');
                return track && track.currentTime>0 && track.duration>31 && !track.paused;
            }""",timeout=9000)
        await page.click('#cinema-toggle')
        await page.click('#cinema-sound')
        assert await page.get_attribute('#cinema-sound','aria-pressed')=='false'
        assert not await page.locator('#cinema audio').count()
    names=['月升','海灯','鲸跃','蝶梦','双星','心动','肖像','来信']
    for i,label in enumerate(names):
        await page.locator('#cinema-chapters button').nth(i).click()
        assert await page.get_attribute('#cinema','data-act') == str(i+1)
        assert await page.inner_text('#cinema-chapters [aria-current=step]')==label
        if i==2 and MOON_ONLY:
            for w,h in [(320,568),(390,844),(844,390),(768,1024),(390,844)]:
                await page.set_viewport_size({'width':w,'height':h})
                try:
                    await page.wait_for_function("""([w,h])=>{
                        const c=document.querySelector('#cinema canvas'),r=c.getBoundingClientRect();
                        return Math.abs(r.width-innerWidth)<.5 && Math.abs(r.height-innerHeight)<.5 && Math.abs(r.top)<.5 &&
                            Math.abs((c.width/c.height)/(w/h)-1)<.008;
                    }""",arg=[w,h],timeout=6000)
                except Exception:
                    print('viewport mismatch',w,h,await page.evaluate("""()=>{
                        const c=document.querySelector('#cinema canvas');
                        return {view:[innerWidth,innerHeight],actual:[c.width,c.height],
                            box:c.getBoundingClientRect().toJSON(),ratio:devicePixelRatio,
                            visual:[visualViewport.width,visualViewport.height]};
                    }"""),flush=True)
                    raise
                assert await page.input_value('#cinema-seek')=='9.85'
                assert await page.get_attribute('#cinema','data-paused')=='true'
                assert await page.evaluate("""() => {
                    const buttons=[...document.querySelectorAll('#cinema button:not([hidden])')];
                    const rects=buttons.map(b=>b.getBoundingClientRect());
                    return rects.every((r,i)=>r.width>=39&&r.height>=40&&r.top>=0&&r.bottom<=innerHeight&&
                        r.left>=0&&r.right<=innerWidth&&rects.every((s,j)=>i===j||r.right<=s.x||s.right<=r.x||
                            r.bottom<=s.top||s.bottom<=r.top));
                }"""),(w,h)
                if w in (390,844):
                    await page.screenshot(path=OUT/f'moon-player-{w}.png')
        if i==5 and not audio['quiet']:
            await page.click('#cinema-expand')
            assert await page.get_attribute('#cinema','data-clean')=='true'
            assert not await page.is_visible('#playback')
            if MOON_ONLY:
                print('Presentation:',await page.evaluate("""() => ({
                    native:!!(document.fullscreenElement||document.webkitFullscreenElement),
                    size:[innerWidth,innerHeight],active:document.querySelector('#cinema').open
                })"""),flush=True)
                await page.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))")
                assert await page.evaluate("""() => {
                    const full=document.fullscreenElement||document.webkitFullscreenElement;
                    const canvas=document.querySelector('#cinema canvas');
                    return (!full||full.contains(canvas)) && document.elementFromPoint(innerWidth/2,innerHeight/2)===canvas;
                }"""),'The movie must remain in front of the home screen'
                snap=await page.screenshot(path=OUT/'moon-heart-full.png')
                assert await page.evaluate("""async url=>{
                    const image=new Image(); image.src=url; await image.decode();
                    const c=document.createElement('canvas');c.width=100;c.height=100;
                    const g=c.getContext('2d');
                    g.drawImage(image,0,image.height*.32,image.width,image.height*.32,0,0,100,100);
                    const d=g.getImageData(0,0,100,100).data;
                    let count=0;
                    for(let k=0;k<d.length;k+=4)if(d[k+2]>120)count++;
                    return count>700;
                }""",'data:image/png;base64,'+base64.b64encode(snap).decode()), 'Fullscreen heart not painted'
            await page.tap('#cinema canvas')
            assert await page.is_visible('#playback')
            if await page.get_attribute('#cinema-expand','aria-pressed')=='true':
                await page.click('#cinema-expand')
                await page.wait_for_function("!document.fullscreenElement&&!document.webkitFullscreenElement")
            assert await page.input_value('#cinema-seek')=='21.89'
    await page.keyboard.press('ArrowRight')
    assert await page.get_attribute('#cinema','data-act')=='1'
    await page.click('#cinema-close')
    assert not await page.locator('#cinema canvas').count()
    await page.click('#settings')
    await page.select_option('#cinema-program','moon')
    assert '八幕' in await page.inner_text('#cinema-play')
    assert '月海' in await page.inner_text('#cinema-track')
    await page.select_option('#cinema-program','stars')
    await page.click('#settings-close')

async def check_highlights(page):
    result=await page.evaluate("""async () => {
        const before=await import('./assets/luobu-cinema.v20.0.mjs');
        const after=await import('./assets/luobu-cinema.v22.0.mjs');
        const raster={rgba:new Uint8Array(32*32*4).fill(220),width:32,height:32};
        const width=304,height=304;
        const times=[19.65,20.02,20.28,20.84,21.26,21.89,22.33,22.91,23.63,24.12];
        const sheet=document.createElement('canvas'),sample=document.createElement('canvas');
        sample.width=width;sample.height=height;
        sheet.width=width*5;sheet.height=height*2;
        const view=sheet.getContext('2d'),g=sample.getContext('2d',{willReadFrequently:true});
        const stats=[];
        for(const theme of ['classic','rose','gold','aurora','moon']){
            const prefs={theme,message:'星光',portraitCrop:'full'};
            const sum=[];
            for(const [row,build] of [before,after].entries()){
                const draw=build.makeShow(sample,raster,prefs,50000,build.SHOWS.moon);
                const readings={white:0,peak:0,low:0,total:0,brightest:0};
                for(const [i,t] of times.entries()){
                    draw(t);
                    if(theme==='classic' && [1,3,5,6,8].includes(i)){
                        view.drawImage(sample,[1,3,5,6,8].indexOf(i)*width,row*height);
                    }
                    const pixels=g.getImageData(0,0,width,height).data;
                    let light=0;
                    for(let j=0;j<pixels.length;j+=4){
                        const r=pixels[j], green=pixels[j+1], b=pixels[j+2];
                        const peak=Math.max(r,green,b);
                        readings.white+=Math.min(r,green,b)>=235?1:0;
                        readings.peak+=peak>=250?1:0;
                        readings.low+=peak<65?peak:0;
                        light+=r+green+b;
                    }
                    readings.total+=light;
                    readings.brightest=Math.max(readings.brightest,light);
                }
                sum.push(readings);
            }
            stats.push([theme,...sum]);
        }
        return {image:sheet.toDataURL(),stats};
    }""")
    (OUT / 'moon-exposure.png').write_bytes(base64.b64decode(result.pop('image').split(',')[1]))
    for theme,old,new in result['stats']:
        print(theme, 'white',old['white'],new['white'],'peak',old['peak'],new['peak'],
              'energy ratio',round(new['total']/old['total'],3),flush=True)
        assert new['white']<old['white']*.15 and new['peak']<old['peak']*.1, (theme,old,new)
        assert .7<new['total']/old['total']<1 and new['low']>=old['low']*.98, (theme,old,new)
    return result['stats']

async def render_moon(page):
    result=await page.evaluate("""async()=>{
        const {makeShow,SHOWS}=await import('./assets/luobu-cinema.v22.0.mjs');
        const c=document.createElement('canvas'), sheet=document.createElement('canvas');
        const w=440,h=440;
        c.width=w;c.height=h;
        sheet.width=3*w;sheet.height=3*h;
        const g=sheet.getContext('2d',{willReadFrequently:true});
        const prefs={message:'愿星光伴你',portraitCrop:'full',theme:'classic'};
        const raster={rgba:new Uint8Array(32*32*4).fill(255),width:32,height:32};
        const draw=makeShow(c,raster,prefs,50000,SHOWS.moon), stats=[];
        for(const [i,t] of [3.05,6.12,9.85,14.2,17.93,19.46,21.89,30.92,9.85].entries()){
            const act=draw(t);
            const x=(i%3)*w,y=Math.floor(i/3)*h;
            g.drawImage(c,x,y);
            const p=g.getImageData(x,y,w,h).data;
            let lit=0,white=0,total=0;
            for(let j=0;j<p.length;j+=4){
                lit+=Math.max(p[j],p[j+1],p[j+2])>=135?1:0;
                white+=Math.min(p[j],p[j+1],p[j+2])>248?1:0;
                total+=p[j]+p[j+1]+p[j+2];
            }
            stats.push({act,lit,white,total});
        }
        return {image:sheet.toDataURL(),stats};
    }""")
    (OUT / 'moon-frames.png').write_bytes(base64.b64decode(result['image'].split(',')[1]))
    stats=result['stats']
    assert [s['act'] for s in stats]==[0,1,2,3,4,4,5,7,2]
    assert stats[2]==stats[-1], 'seeking should not change the whale'
    assert all(s['lit']>300 for s in stats), stats
    return stats

async def check_card(page):
    async def ready():
        await page.wait_for_function("""() => {
            const img=document.querySelector('#card-image');
            return !img.hidden && img.complete && img.naturalWidth===1080 && img.naturalHeight===1440;
        }""")
        assert await page.is_enabled('#card-portrait')
        assert await page.get_attribute('#card-image','src') == await page.get_attribute('#card-save','href')

    await page.tap('#card-quick')
    await ready()
    assert not await page.is_checked('#card-portrait')
    assert '不含肖像' in await page.inner_text('#card-status')
    async with page.expect_download() as downloading:
        await page.click('#card-save')
    download = await downloading.value
    assert download.suggested_filename == 'luobu-postcard.png'
    await download.save_as(OUT / 'postcard.png')
    data = (OUT / 'postcard.png').read_bytes()
    assert data[:8] == bytes.fromhex('89504e470d0a1a0a') and len(data) > 50000
    await page.evaluate("""() => {
        const c=document.createElement('canvas');c.width=1080;c.height=1440;
        const g=c.getContext('2d',{willReadFrequently:true});
        window.cardPixels=()=>{
            g.drawImage(document.querySelector('#card-image'),0,0);
            return g.getImageData(552,848,480,352).data;
        };
        window.noPortrait=cardPixels();
    }""")
    await page.check('#card-portrait')
    await ready()
    assert await page.evaluate("cardPixels().some((v,i)=>v!==noPortrait[i])")
    await page.uncheck('#card-portrait')
    await ready()
    assert await page.evaluate("cardPixels().every((v,i)=>v===noPortrait[i])")
    await page.click('#card-close')
    await page.wait_for_function("!document.querySelector('#card-save').hasAttribute('href')")
    await page.click('#settings')
    await page.fill('#pref-message','愿星光伴你')
    await page.click('#card-create')
    await ready()
    await page.keyboard.press('Escape')
    assert await page.is_visible('#settings-dialog')
    await page.click('#settings-close')
    assert await page.get_attribute('body','data-message') == '洛布辛苦啦'

async def check_movie(page, program='stars'):
    # Decode and inspect each soundtrack and check all encoded chapter changes.
    seconds, acts = (32,'12345678') if program=='moon' else (18,'123456')
    await page.click('#settings')
    await page.select_option('#cinema-program',program)
    await page.select_option('#cinema-format','portrait')
    await page.check('#cinema-piano')
    if os.getenv('LUOBU_WEBM_ONLY') == '1':
        # Simulate an unavailable AVC encoder, but still encode and decode the real WebM.
        await page.evaluate("""() => {
            const probe=VideoEncoder.isConfigSupported.bind(VideoEncoder);
            VideoEncoder.isConfigSupported=c=>c.codec.startsWith('avc')?
                Promise.resolve({supported:false,config:c}):probe(c);
        }""")
    # Stop while encoding and verify the incomplete result cannot leak into a second run.
    await page.click('#cinema-record')
    await page.wait_for_function("document.querySelector('#cinema').dataset.act==='1'")
    await page.click('#cinema-close')
    assert not await page.locator('#cinema canvas').count()
    assert not await page.get_attribute('#cinema-save','href')
    # Collect chapter changes independently of screenshot/encoder latency.
    await page.evaluate("""() => {
        const d=document.querySelector('#cinema');
        window.recordedActs=[];
        const observer=new MutationObserver(()=>{
            if(d.dataset.act!=='0')recordedActs.push(d.dataset.act);
            if(d.dataset.act===(d.dataset.program==='moon'?'8':'6'))observer.disconnect();
        });
        observer.observe(d,{attributes:true,attributeFilter:['data-act']});
    }""")
    await page.click('#cinema-record')
    assert not await page.locator('#playback').is_visible()
    await page.wait_for_function("document.querySelector('#cinema').dataset.fps==='30'")
    await page.wait_for_function("""() => !document.querySelector('#cinema-save').hidden ||
        !document.querySelector('#cinema').open""",timeout=180000)
    assert await page.locator('#cinema-save').is_visible(), await page.inner_text('#cinema-note')
    mode = await page.get_attribute('#cinema','data-export')
    frames = await page.get_attribute('#cinema','data-encoded')
    assert mode == 'frames' and frames == str(seconds*30), (mode,frames,await page.inner_text('#cinema-status'))
    assert await page.evaluate('recordedActs') == list(acts)
    await page.wait_for_function("document.querySelector('#cinema-video').videoWidth>0")
    assert await page.locator('#cinema-video').evaluate('v=>Math.abs(v.videoWidth/v.videoHeight-9/16)<.005')
    stats = await page.evaluate("""async ()=>{
        const data=await (await fetch(document.querySelector('#cinema-save').href)).arrayBuffer();
        const audio=new AudioContext();
        const {Input,BufferSource,ALL_FORMATS}=await import('./vendor/mediabunny-1.66.8/mediabunny.min.mjs');
        const movie=new Input({source:new BufferSource(data),formats:ALL_FORMATS});
        try{
            const track=await movie.getPrimaryVideoTrack(),stats=await track.computePacketStats();
            const sound=await movie.getPrimaryAudioTrack();
            return {video:await track.getCodec(),audio:await sound.getCodec(),frames:stats.packetCount,
                fps:stats.averagePacketRate,seconds:await track.computeDuration(),
                audioSeconds:(await audio.decodeAudioData(data.slice(0))).duration};
        }finally{movie.dispose();await audio.close();}
    }""")
    print('Encoded movie:',stats,flush=True)
    assert stats['frames'] == seconds*30 and abs(stats['fps']-30) < .01 and abs(stats['seconds']-seconds) < .01, stats
    assert seconds-.1 < stats['audioSeconds'] < seconds+.1, stats
    if os.getenv('LUOBU_WEBM_ONLY') == '1':
        assert stats['video']=='vp8' and stats['audio']=='opus', stats
    if os.getenv('LUOBU_SAVE_PREVIEW') == '1':
        async with page.expect_download() as recorded:
            await page.click('#cinema-save')
        movie = await recorded.value
        await movie.save_as(OUT / movie.suggested_filename)
        assert (OUT / movie.suggested_filename).stat().st_size > 10000
    await page.click('#cinema-close')
    await page.select_option('#cinema-export','realtime')
    await page.uncheck('#cinema-piano')
    await page.click('#cinema-record')
    await page.wait_for_function("document.querySelector('#cinema').dataset.export==='realtime'")
    await page.wait_for_function("document.querySelector('#cinema').dataset.act==='1'")
    await page.click('#cinema-close')
    assert not await page.locator('#cinema canvas').count()
    assert not await page.get_attribute('#cinema-save','href')
    await page.select_option('#cinema-export','auto')
    await page.click('#settings-close')


async def main() -> None:
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(ROOT.parent)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}/{ROOT.name}/'
    reports = []
    try:
        async with async_playwright() as p:
            if WEBKIT:
                browser = await p.webkit.launch(headless=True)
            else:
                browser = await p.chromium.launch(headless=True, args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
            for name, width, height, reduced, mobile in [
                ('desktop', 1280, 800, 'no-preference', False),
                ('mobile', 390, 844, 'no-preference', True),
                ('reduced', 390, 844, 'reduce', True),
            ]:
                if MOON_ONLY and name!='mobile':
                    continue
                if (MOVIE_ONLY or HEART_ONLY) and name != 'desktop':
                    continue
                if not (MOVIE_ONLY or HEART_ONLY) and PREVIEW_ONLY and name != 'mobile':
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
                if WEBKIT:
                    await page.wait_for_function("document.body.dataset.ready === 'true' || !document.querySelector('#retry').hidden")
                    assert await page.locator('#retry').is_hidden(), (await page.inner_text('#load-message'),errors)
                await page.wait_for_function("document.body.dataset.ready === 'true'", timeout=60000)
                if LIGHT_ONLY:
                    await page.click('#pause')
                    await check_highlights(page)
                    assert not errors, errors
                    reports.append({'case':'Heart highlight rolloff','result':'PASS'})
                    await context.close()
                    continue
                if LIVE_ONLY:
                    stats=await check_realtime(page)
                    assert not errors, errors
                    reports.append({'case':'Moonlit Tides realtime','result':'PASS','tracks':stats})
                    await context.close()
                    continue
                if MOON_ONLY:
                    await page.locator('#loading').wait_for(state='hidden')
                    await page.screenshot(path=str(OUT / 'moon-home.png'))
                    stats=await render_moon(page)
                    await check_moon(page)
                    assert not errors, errors
                    reports.append({'case':'Moonlit Tides','result':'PASS','views':stats})
                    await context.close()
                    continue
                if HEART_ONLY:
                    await page.locator('#loading').wait_for(state='hidden')
                    await page.click('#pause')
                    stats = await check_depth(page)
                    motion = await check_motion(page)
                    optics = await check_optics(page)
                    assert not errors, errors
                    reports.append({'case':'3D heart','result':'PASS','views':stats,'motion':motion,'optics':optics})
                    await context.close()
                    continue
                if MOVIE_ONLY:
                    await check_movie(page,os.getenv('LUOBU_PROGRAM','stars'))
                    assert not errors, errors
                    reports.append({'case': 'movie', 'result': 'PASS'})
                    await context.close()
                    continue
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
                await page.locator('#loading').wait_for(state='hidden')
                await page.screenshot(path=str(OUT / f'{name}-heart.png'))
                assert await page.get_attribute('body','data-optics')=='glow'
                assert await page.get_attribute('body','data-turn') == ('off' if reduced=='reduce' else 'sway')
                assert await page.get_attribute('body','data-comets') == str(reduced!='reduce').lower()
                assert await page.locator('#palette button').count() == 5
                await page.click('#quick-focus')
                assert await page.is_hidden('#topbar') and await page.is_visible('#exit-focus')
                await page.keyboard.press('Escape')
                assert await page.evaluate("document.activeElement.id") == 'quick-focus'
                await page.click('#pause')
                for theme in ['aurora','moon','gold','rose']:
                    await page.click(f'[data-palette="{theme}"]')
                    assert await page.get_attribute('body','data-theme') == theme
                    assert await page.get_attribute('#palette [aria-pressed=true]','data-palette') == theme
                    assert await page.get_attribute('#pause','aria-pressed') == 'true'
                if name == 'mobile':
                    # A visible selection may precede the composited WebGL
                    # frame on WebKit. Read the presented canvas, not the DOM.
                    deadline=asyncio.get_running_loop().time()+2
                    while True:
                        await page.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))")
                        shot=await page.screenshot(path=str(OUT / 'mobile-rose.png'))
                        rgb=await page.evaluate("""async url=>{
                            const img=new Image(); img.src=url; await img.decode();
                            const c=document.createElement('canvas');c.width=c.height=120;
                            const g=c.getContext('2d');
                            g.drawImage(img,0,img.height*.31,img.width,img.height*.33,0,0,120,120);
                            const d=g.getImageData(0,0,120,120).data;
                            let n=0,r=0,g1=0,b=0;
                            for(let i=0;i<d.length;i+=4)if(Math.max(d[i],d[i+1],d[i+2])>80){
                                n++;r+=d[i];g1+=d[i+1];b+=d[i+2];
                            }
                            return [n,r,g1,b];
                        }""",'data:image/png;base64,'+base64.b64encode(shot).decode())
                        n,r,g,b=rgb
                        if n>350 and r>g*1.35 and b>g*1.09: break
                        if asyncio.get_running_loop().time()>deadline: break
                    assert not errors, errors
                    assert n>350 and r>g*1.35 and b>g*1.09, ('rose not presented',rgb)
                    await page.reload()
                    await page.wait_for_function("document.body.dataset.ready === 'true'")
                    assert await page.get_attribute('#palette [aria-pressed=true]','data-palette') == 'rose'
                    for w,h in [(320,568),(844,390),(width,height)]:
                        await page.set_viewport_size({'width':w,'height':h})
                        assert await page.evaluate("""() => {
                            const targets=[...document.querySelectorAll('#topbar button,#palette button,#cinema-quick,#moon-quick,.actions button')];
                            return targets.every(b=>{
                                const r=b.getBoundingClientRect();
                                return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&
                                    b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
                            });
                        }"""), (w,h)
                else:
                    await page.click('#pause')
                await page.click('[data-palette="classic"]')
                if reduced == 'reduce':
                    await check_depth(page)
                    await check_motion(page)
                    await check_optics(page)
                    # Render the real ambient layer in isolation and inspect GPU pixels.
                    # A center hole, hard radial edge, or camera-dependent plane would fail.
                    ambient = await page.evaluate("""async () => {
                        const THREE = await import('./vendor/three.module.js');
                        const {createVisuals} = await import('./assets/luobu-scene.v21.0.mjs');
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
                            heartU.uTime.value=1.4;
                            r.render(scene,camera);
                            const shimmerDiff=difference(before,pixels());
                            heartU.uTime.value=0;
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
                            return {front,rotated,landscape,shimmerDiff,waveDiff,restoreDiff,galaxyDiff,starDiff,galaxySeam,starSeam,meteorDiff,portraitDiff,portraitSeam,portraitTextSeam,red,blue,shadowMean,highlightMean,styleDiff};
                        } finally { r.dispose(); r.forceContextLoss(); }
                    }""")
                    for view in ('front','rotated','landscape'):
                        values = ambient[view]
                        assert all(a >= b for a,b in zip(values,values[1:])), ambient
                        assert values[0] > values[-1] + 3, ambient
                    assert ambient['front'] == ambient['rotated'], ambient
                    assert ambient['shimmerDiff'] > 10000, ambient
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
                    await check_moon(page)
                if name == 'mobile' and not WEBKIT:
                    await check_card(page)
                if mobile:
                    await page.tap('#cinema-quick')
                    assert await page.locator('#cinema').is_visible()
                    assert not await page.locator('#settings-dialog').is_visible()
                    assert await page.get_attribute('#cinema','data-quiet') == str(reduced == 'reduce').lower()
                    if reduced != 'reduce':
                        seek = page.locator('#cinema-seek')
                        box = await seek.bounding_box()
                        x,y = box['x'], box['y'] + box['height']/2
                        await page.mouse.move(x+box['width']*.28,y)
                        await page.mouse.down()
                        await page.mouse.move(x+box['width']*.58,y,steps=5)
                        assert await page.get_attribute('#cinema','data-paused') == 'true'
                        assert 8 < float(await seek.input_value()) < 12.2, await seek.input_value()
                        await page.mouse.up()
                        await page.wait_for_function("document.querySelector('#cinema').dataset.paused==='false'")
                        await page.emulate_media(reduced_motion='reduce')
                        await page.wait_for_function("document.querySelector('#cinema').dataset.quiet==='true'")
                        assert not await seek.is_visible()
                        assert await page.get_attribute('#cinema','data-paused') == 'true'
                        await page.emulate_media(reduced_motion='no-preference')
                        # Restoring normal motion never starts playback unprompted.
                        assert await page.get_attribute('#cinema','data-paused') == 'true'
                    await page.tap('#cinema-close')
                    assert not await page.locator('#cinema canvas').count()
                    assert await page.locator('#settings').is_enabled()
                    await page.click('#settings')
                    if os.getenv('LUOBU_BENCHMARK') == '1' and reduced != 'reduce':
                        # Measure full paint + pixel readback in the same browser, size and particle tier.
                        timings = await page.evaluate("""async () => {
                            const raster={rgba:new Uint8Array(32*32*4).fill(255),width:32,height:32};
                            const prefs={message:'洛布辛苦啦',portraitCrop:'full',theme:'classic'};
                            const scenes=[1.25,2.4,4.5,5.4,6.63,8,10,12.2,14.9,16.45];
                            const versions=['13.0','19.0'];
                            const tests=await Promise.all(versions.map(async v=>{
                                const {makeShow}=await import('./assets/luobu-cinema.v'+v+'.mjs');
                                const c=document.createElement('canvas');c.width=404;c.height=720;
                                const g=c.getContext('2d',{willReadFrequently:true});
                                const start=performance.now(),draw=makeShow(c,raster,prefs,50000);
                                return {init:performance.now()-start,draw,g,samples:scenes.map(()=>[])};
                            }));
                            for(let j=-1;j<7;j++){
                                for(const [i,t] of scenes.entries()){
                                    for(const v of j%2?[0,1]:[1,0]){
                                        const {draw,g,samples}=tests[v],start=performance.now();
                                        draw(t+.007*j);g.getImageData(0,0,1,1);
                                        if(j>=0)samples[i].push(performance.now()-start);
                                    }
                                }
                            }
                            return {scenes,versions:tests.map(({init,samples},i)=>({
                                v:versions[i],init:Math.round(init),ms:samples.map(a=>+a.sort((a,b)=>a-b)[3].toFixed(2))
                            }))};
                        }""")
                        print('Cinema render comparison',timings,flush=True)
                    await page.select_option('#cinema-format','square')
                    await page.click('#cinema-play')
                    if reduced == 'reduce':
                        assert '静谧' in await page.locator('#cinema-note').inner_text()
                        assert await page.locator('#cinema').is_visible()
                        assert await page.locator('#cinema-piano').is_disabled()
                        assert await page.locator('#cinema-record').is_disabled()
                        assert not await page.locator('#cinema-toggle').is_visible()
                        assert not await page.locator('#cinema-seek').is_visible()
                        assert await page.get_attribute('#cinema','data-paused') == 'true'
                        await page.click('#cinema-chapters button:nth-child(2)')
                        assert await page.get_attribute('#cinema','data-act') == '2'
                        await page.keyboard.press('ArrowRight')
                        assert await page.get_attribute('#cinema','data-act') == '3'
                        assert await page.input_value('#cinema-seek') == '6.63'
                        await page.screenshot(path=OUT / 'quiet-gallery.png')
                        await page.click('#cinema-close')
                    else:
                        await page.wait_for_function("document.querySelector('#cinema').dataset.act === '1'")
                        await page.click('#cinema-toggle')
                        assert await page.get_attribute('#cinema','data-paused') == 'true'
                        assert await page.eval_on_selector('#playback', 'd=>d.scrollWidth<=d.clientWidth')
                        assert await page.get_attribute('#cinema','data-fps') == '60'
                        await page.click('#cinema-chapters button:nth-child(3)')
                        assert await page.locator('#cinema-chapters [aria-current=step]').inner_text() == '心跳'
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
                            if act in (1,2,6):
                                raw = await page.locator('#cinema canvas').evaluate("c=>c.toDataURL('image/png').split(',')[1]")
                                (OUT / f'frame-{act}.png').write_bytes(base64.b64decode(raw))
                        for w,h in [(320,568),(844,390),(width,height)]:
                            await page.set_viewport_size({'width':w,'height':h})
                            assert await page.locator('#cinema').evaluate("""d=>{
                                const items=d.querySelectorAll('button:not([hidden]),input:not([hidden])');
                                const bounds=Array.from(items,b=>b.getBoundingClientRect());
                                return bounds.every((r,i)=>r.width>=40&&r.height>=40&&r.x>=0&&r.y>=0&&
                                    r.right<=innerWidth&&r.bottom<=innerHeight&&
                                    bounds.every((s,j)=>i===j||r.right<=s.x||s.right<=r.x||r.bottom<=s.y||s.bottom<=r.y));
                            }"""), (w,h)
                            if w==844:
                                await page.screenshot(path=OUT / 'cinema-landscape.png')
                        box = await page.locator('#cinema-seek').bounding_box()
                        x,y = box['x'],box['y']+box['height']/2
                        await page.mouse.move(x+box['width']*.3,y)
                        await page.mouse.down()
                        await page.mouse.move(x+box['width']*.58,y,steps=4)
                        await page.mouse.up()
                        assert 8 < float(await page.input_value('#cinema-seek')) < 12.2
                        assert await page.get_attribute('#cinema','data-paused') == 'true'
                        await page.tap('#cinema canvas')
                        assert not await page.locator('#playback').is_visible()
                        await page.tap('#cinema canvas')
                        assert await page.locator('#playback').is_visible()
                        await page.press('#cinema-seek','End')
                        assert await page.inner_text('#cinema-toggle') == '重播'
                        await page.click('#cinema-toggle')
                        assert await page.get_attribute('#cinema','data-act') == '1'
                        assert await page.get_attribute('#cinema','data-paused') == 'false'
                        await page.click('#cinema-close')
                        assert not await page.locator('#cinema canvas').count()
                        # Draft preview uses the chosen palette. Leaving settings
                        # must not leak that draft to the one-tap home player.
                        await page.select_option('#pref-theme','aurora')
                        await page.select_option('#pref-quality','fluid')
                        await page.select_option('#cinema-format','wide')
                        await page.click('#cinema-play')
                        assert await page.get_attribute('#cinema','data-theme') == 'aurora'
                        assert await page.get_attribute('#cinema','data-fps') == '120'
                        await page.click('#cinema-toggle')
                        await page.click('#cinema-chapters button:nth-child(3)')
                        await page.screenshot(path=OUT / 'cinema-aurora.png')
                        await page.keyboard.press('Escape')
                        await page.locator('#cinema').wait_for(state='hidden')
                        await page.select_option('#cinema-format','auto')
                    await page.click('#settings-close')
                    await page.tap('#cinema-quick')
                    assert await page.get_attribute('#cinema','data-theme') == 'classic'
                    await page.tap('#cinema-close')
                    if PREVIEW_ONLY:
                        assert not errors, errors
                        reports.append({'case': 'WebKit preview' if WEBKIT else 'Chromium preview', 'result': 'PASS'})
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
                await page.select_option('#pref-optics','depth')
                await page.select_option('#pref-turn','orbit')
                await page.uncheck('#pref-comets')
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
                assert await page.get_attribute('body','data-optics')=='clear'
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
                await page.click('#settings')
                assert await page.input_value('#pref-turn') == 'orbit'
                assert await page.input_value('#pref-optics') == 'depth'
                assert not await page.is_checked('#pref-comets')
                await page.click('#settings-close')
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
                    await page.tap('#card-quick')
                    await page.locator('#card-save').wait_for(state='visible')
                    await page.click('#card-close')
                    await page.tap('#moon-quick')
                    if name=='mobile':
                        await page.click('#cinema-sound')
                        await page.wait_for_function("document.querySelector('#cinema-sound').getAttribute('aria-pressed')==='true'")
                        await page.click('#cinema-sound')
                    await page.locator('#cinema-chapters button').nth(2).click()
                    assert await page.get_attribute('#cinema','data-act')=='3'
                    await page.click('#cinema-close')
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
                        const {makeShow}=await import('./assets/luobu-cinema.v22.0.mjs');
                        const c=document.createElement('canvas');c.width=390;c.height=720;
                        const ctx=c.getContext('2d',{willReadFrequently:true});
                        const raster={rgba:new Uint8Array(32*32*4).fill(255),width:32,height:32};
                        const draw=makeShow(c,raster,{message:'洛布辛苦啦愿星光一直伴你',portraitCrop:'full'},50000);
                        const put=ctx.putImageData.bind(ctx);
                        let uploads=0;
                        ctx.fillText=()=>{throw Error('Solid text in the movie');};
                        ctx.putImageData=(...args)=>{uploads++;put(...args);};
                        return [6.3,8-0.6,12.6,14.9,16.8,5.4,8,2.4,12.2,6.3].map(t=>{
                            uploads=0;draw(t);
                            const pixels=ctx.getImageData(0,0,c.width,c.height).data;
                            let upper=0,lower=0,light=0;
                            for(let i=0;i<pixels.length;i+=4){
                                if(pixels[i]>145&&pixels[i+1]>95){
                                    if(i/4/c.width<c.height*.48)upper++;else lower++;
                                }
                                light+=pixels[i]+pixels[i+1]+pixels[i+2];
                            }
                            return {uploads,upper,lower,light};
                        });
                    }""")
                    assert particle_stats[0] == particle_stats[-1], particle_stats
                    assert all(frame['uploads'] == 1 for frame in particle_stats), particle_stats
                    for frame in particle_stats[:2]:
                        assert min(frame['upper'],frame['lower']) > 100, frame
                    assert particle_stats[3]['light'] > particle_stats[2]['light'], particle_stats
                    for frame in particle_stats[3:5]:
                        assert min(frame['upper'],frame['lower']) > 400, frame
                    for frame in particle_stats[5:]:
                        assert min(frame['upper'],frame['lower']) > 50, frame
                    await check_movie(page,'moon')
                    await check_movie(page)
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
                    await page.tap('#card-quick')
                    await page.locator('#card-save').wait_for(state='visible')
                    await page.click('#card-close')
                    await page.tap('#moon-quick')
                    if name=='mobile':
                        await page.click('#cinema-sound')
                        await page.wait_for_function("document.querySelector('#cinema-sound').getAttribute('aria-pressed')==='true'")
                        await page.click('#cinema-sound')
                    await page.locator('#cinema-chapters button').nth(2).click()
                    assert await page.get_attribute('#cinema','data-act')=='3'
                    await page.click('#cinema-close')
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
                    await page.tap('#cinema-quick')
                    await page.click('#cinema-toggle')
                    await page.click('#cinema-chapters button:nth-child(4)')
                    assert await page.get_attribute('#cinema','data-act') == '4'
                    await page.click('#cinema-close')
                assert not errors, errors
                reports.append({'case': name, 'result': 'PASS', 'checks': ['50k particles', 'story', 'studio preferences', 'PNG capture', 'focus mode', 'local persistence', 'pause', 'context recovery', 'install dialog', 'share fallback', 'offline reload']})
                await context.close()
            await browser.close()
    finally:
        server.shutdown()
        report_file = 'light-results.json' if LIGHT_ONLY else 'realtime-results.json' if LIVE_ONLY else 'moon-results.json' if MOON_ONLY else 'heart-results.json' if HEART_ONLY else 'movie-results.json' if MOVIE_ONLY else ('preview-results.json' if PREVIEW_ONLY else 'results.json')
        (OUT / report_file).write_text(json.dumps(reports, ensure_ascii=False, indent=2))
    print(json.dumps(reports, ensure_ascii=False, indent=2))

if __name__ == '__main__':
    asyncio.run(main())
