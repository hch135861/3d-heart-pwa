import {randomStream,drawSky,makeOpening,tonesFor,pointFrame} from './luobu-stardust.v13.0.mjs';
import {createParticleData,createFrameClock} from './luobu-core.v7.7.mjs';
import {qualityProfile} from './luobu-preferences.v8.0.mjs';
import {samplePortrait,cropPortraitRaster} from './luobu-portrait.v9.0.mjs';
import {createFilmRecorder} from './luobu-film.v9.0.mjs';
import {frameExportAvailable,selectEncoder,exportMovie} from './luobu-export.v13.0.mjs';

const pi=Math.PI,tau=2*pi, clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
export const cuts=[0,2.4,5.4,8,12.2,15.4,18];
export const titles=['穿越星河','玫瑰盛开','星尘心跳','她的样子','星空情书','心形烟花'];
export const chapter=t=>Math.max(0,titles.findLastIndex((_,i)=>t>=cuts[i]));
export function budget(quality,cores,memory){
    if(quality==='eco'||cores<=4||memory<=2)return 50000;
    return quality==='high'||cores>=8?100000:75000;
}
export function movieSize(format,w,h,dpr,eco){
    const limit=eco?720:1080;
    if(format==='square')return [limit,limit];
    if(format==='wide'||format==='portrait'){
        const short=Math.round(limit*9/32)*2;
        return format==='wide'?[limit,short]:[short,limit];
    }
    const scale=Math.min(dpr,limit/Math.max(w,h));
    return [w,h].map(v=>Math.max(2,2*Math.round(v*scale/2)));
}

function surface(w,h){
    const c=document.createElement('canvas');c.width=Math.round(w);c.height=Math.round(h);return c;
}
function heart(a){
    return [Math.sin(a)**3,-(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a)+2)/16];
}
const outline=Array.from({length:128},(_,i)=>heart(i*tau/128));
function sparks(dot,x,y,r,t,color){
    if(t<0||t>1.5)return;
    const s=r*(1-Math.exp(-5*t));
    for(let i=0;i<128;i++){
        const [a,b]=outline[i],speed=.94+.06*Math.cos(i*13.4);
        for(let j=0;j<4;j++){
            const d=s*speed*(1-j*.055);
            const alpha=clamp((1.5-t)*1.8)*(1-j*.19)*(.88+.12*Math.cos(i+t*14));
            const z=Math.max(1,r*.032)*(1-j*.17);
            dot(x+a*d,y+b*d+t*t*r*.16,z,alpha,color);
            if(j===0&&i%2===0){
                const drift=r*t*(.20+.11*Math.sin(i*6.82));
                dot(x+a*d+Math.cos(i*3.9)*drift,y+b*d+t*t*r*.18+Math.sin(i*3.9)*drift,z*.69,alpha*.73,color);
            }
        }
    }
}
export function celebrate(x,y){
    const c=surface(innerWidth,innerHeight),g=c.getContext('2d');
    c.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:5';
    c.setAttribute('aria-hidden','true');
    const old=document.querySelectorAll('.heart-sparks');
    if(old.length>=3)old[0].remove();
    c.className='heart-sparks';document.body.append(c);
    const start=performance.now();
    function draw(now){
        const t=(now-start)/1000;
        if(t>=1.5||!c.isConnected||document.hidden){c.remove();return;}
        g.clearRect(0,0,c.width,c.height);
        g.fillStyle='#ff82af';g.globalCompositeOperation='lighter';
        sparks((px,py,size,alpha)=>{
            g.globalAlpha=alpha;
            g.fillRect(px-size/2,py-size/2,size,size);
        },x,y,Math.min(c.width,c.height)*.16,t);
        requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
}

// Bake the individual splats into a transparent plate once. The timeline can
// animate the plate at a fixed frame cost even on memory-constrained phones.
function portrait(raster,prefs,count,w,h,shadow){
    const a=cropPortraitRaster(raster,prefs.portraitCrop);
    const p=samplePortrait(a.rgba,a.width,a.height,count,undefined,a.focus);
    const height=Math.min(h*.73,w*.88/p.aspect),width=height*p.aspect;
    const blur=Math.min(w,h)*.025,pad=Math.ceil(blur*2+8);
    const c=surface(width+pad*2,height+pad*2),g=c.getContext('2d');
    const {width:cw,height:ch}=c,layer=g.createImageData(cw,ch),pixels=layer.data;
    const step=Math.sqrt(width*height*p.coverage/count);
    const dust=prefs.portraitStyle==='stardust';
    const opacity=dust?.79:.95;
    // Composite the original RGB samples in their original order. Unlike
    // starlight, portrait colours must not add up to clipped white.
    for(let i=0;i<count;i++){
        const k=i*3,rad=Math.max(.62,step*p.radii[i]*(dust?.76:1.08));
        const x=cw/2+p.positions[k]*height,y=ch/2-p.positions[k+1]*height;
        const x0=Math.max(0,Math.floor(x-rad)),x1=Math.min(cw,Math.ceil(x+rad));
        const y0=Math.max(0,Math.floor(y-rad)),y1=Math.min(ch,Math.ceil(y+rad));
        for(let row=y0;row<y1;row++){
            const dy=row+.5-y;
            for(let col=x0;col<x1;col++){
                const dx=col+.5-x,idx=4*(row*cw+col);
                const a=opacity*clamp(rad+.5-Math.sqrt(dx*dx+dy*dy));
                if(!a)continue;
                const under=pixels[idx+3]/255*(1-a),alpha=a+under;
                for(let ch=0;ch<3;ch++){
                    pixels[idx+ch]=(p.colors[k+ch]*255*a+pixels[idx+ch]*under)/alpha;
                }
                pixels[idx+3]=255*alpha;
            }
        }
    }
    g.putImageData(layer,0,0);
    const image=surface(cw,ch),ctx=image.getContext('2d');
    ctx.shadowColor=shadow;ctx.shadowBlur=blur;
    ctx.drawImage(c,0,0);
    c.width=c.height=1;
    return {image,points:p.positions,height};
}

export function doubleBeat(seconds){
    const t=seconds%1.17;
    return Math.exp(-(((t-.29)/.085)**2))+.59*Math.exp(-(((t-.53)/.105)**2));
}
function glint(dot,x,y,r,alpha,color){
    if(alpha<.02)return;
    for(let i=-8;i<=8;i++){
        const d=i*r/8,power=alpha*(1-Math.abs(i)/9)**2;
        dot(x+d,y,r*.13,power,color);
        dot(x,y+d*.8,r*.13,power,color);
    }
}
export function particleHeart(m,eco,rose,plate,colors=tonesFor('classic').heart){
    // Use the same volumetric samples as the main WebGL heart. Only individual
    // points are painted, including the wave that travels out on each beat.
    const count=eco?16000:28000;
    const {position,burstOffset,size,seed,delay}=createParticleData(count,randomStream(372));
    const tones=new Uint8Array(count);
    for(let i=0;i<count;i++){
        const y=position[i*3+1];
        tones[i]=seed[i]>.948?6:Math.floor(5.99*clamp((y+17)/29+(delay[i]-.5)*.21));
    }
    // Cache the two endpoints once. Scrubbing uses absolute time, so it never
    // accumulates drift or allocates a second set of particles on each frame.
    const start=new Float32Array(count*2),finish=new Float32Array(count*2);
    const phaseX=new Float32Array(count),phaseY=new Float32Array(count);
    for(let i=0;i<count;i++){
        const j=i*2;
        phaseX[i]=Math.cos(seed[i]*tau);
        phaseY[i]=Math.sin(seed[i]*tau);
        if(rose&&plate){
            const r=2*((i*7919)%(rose.length/2));
            start[j]=rose[r];
            start[j+1]=rose[r+1];
            const p=3*((i*7919)%(plate.points.length/3));
            finish[j]=plate.points[p]*plate.height*.93;
            finish[j+1]=-plate.points[p+1]*plate.height*.93;
        }
    }
    return (dot,t,fade,stride=1)=>{
        const beat=doubleBeat(t),phase=t%1.17;
        const scale=m*(.371+.027*beat)/16;
        const angle=.34*Math.sin((t-1.23)*1.87),c=Math.cos(angle),s=Math.sin(angle);
        const sinTime=Math.sin(7*t),cosTime=Math.cos(7*t);
        const density=m*(eco?.046:.036)*Math.sqrt(stride);
        for(let i=0;i<count;i+=stride){
            const k=3*i;
            const enter=1-ease((t+.18-delay[i]*.20)/.67);
            const exit=ease((t-1.94-delay[i]*.22)/.66);
            const travel=enter+exit,arc=travel*(1-travel)*scale*1.12;
            const x=position[k],y=position[k+1]+2.5,z=position[k+2];
            const depth=(z*c-x*s)/10;
            const wave=clamp(1-Math.abs((x*x+y*y)/260-(phase-.22)*1.8)*5);
            const radius=scale*(1+.10*depth+.032*wave);
            const j=i*2;
            const px=(x*c+z*s)*radius*(1-travel)+start[j]*enter+finish[j]*exit+burstOffset[k+1]*arc;
            const py=-y*radius*(1-travel)+start[j+1]*enter+finish[j+1]*exit-burstOffset[k]*arc;
            const twinkle=.5+.5*(sinTime*phaseX[i]+cosTime*phaseY[i]);
            const d=Math.max(.8,size[i]*density*(1+.28*depth+.42*wave+.28*twinkle));
            dot(px,py,d,fade*clamp(.35+.24*depth+.26*twinkle+.23*wave+.12*beat),colors[tones[i]]);
        }
    };
}

// The typeface is a sampling mask only. No solid glyph is painted in the movie.
export function letterCloud(message,w,h,palette){
    const chars=typeof Intl.Segmenter==='function'?
        Array.from(new Intl.Segmenter('zh',{granularity:'grapheme'}).segment(message),s=>s.segment):Array.from(message);
    const m=Math.min(w,h),rows=chars.length>6&&w/h<1.32?2:1,per=Math.ceil(chars.length/rows);
    const size=Math.min(m*.145,w*.85/(per*1.11)),gap=size*1.11,mask=surface(164,164);
    const ctx=mask.getContext('2d',{willReadFrequently:true}),rand=randomStream(914);
    ctx.font='700 128px "Songti SC","Noto Serif CJK SC","PingFang SC",serif';
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';
    const groups=chars.map((letter,i)=>{
        ctx.clearRect(0,0,164,164);ctx.fillText(letter,82,82,142);
        const pixels=ctx.getImageData(0,0,164,164).data;
        const line=Math.floor(i/per),len=Math.min(per,chars.length-line*per);
        const cx=(i%per-(len-1)/2)*gap,cy=(line-(rows-1)/2)*size*1.48;
        const dots=[],step=Math.max(2,Math.min(4,Math.round(128/(size*.56))));
        for(let y=1;y<163;y+=step)for(let x=1;x<163;x+=step){
            if(pixels[(y*164+x)*4+3]<90)continue;
            dots.push([cx+(x-82)*size/128,cy+(y-82)*size/128,rand(),rand()*tau]);
        }
        return {dots,cx,cy,step:step*size/128};
    });
    const white=[255,255,255];
    return (dot,t)=>{
        const fade=1-.2*ease((t-5.32)/.48);
        for(let i=0;i<groups.length;i++){
            const {dots,cx,cy,step}=groups[i],age=t-i*1.56/Math.max(1,groups.length-1);
            if(age<=0)continue;
            const drift=1-ease(age/.82);
            for(const [x,y,seed,a] of dots){
                const p=1-ease((age-seed*.17)/.61);
                const px=x+Math.cos(a+p*1.7)*p*m*(.12+.34*seed);
                const py=y+Math.sin(a+p*1.7)*p*m*(.12+.34*seed);
                const shine=Math.max(0,1-Math.abs(x/m+.48-(t-1.96)*.84)*9);
                const d=Math.max(.94,step*(.80+seed*.23))*(1+.23*shine);
                const alpha=fade*ease(age/.28)*(.83+.16*Math.sin(4*t+seed*19))*(1-p*.55);
                dot(px,py,d,alpha,shine>.35?white:palette.text[seed<.18?0:seed<.44?1:2]);
            }
            glint(dot,cx+size*(.46-drift),cy-size*.41,size*.31,Math.sin(pi*ease(age/.99)),white);
        }
    };
}

// Dots escape the portrait and lead into the writing, including the exact seam.
function releasePortrait(dot,plate,age,m,stride,color){
    const p=ease((age+.78)/1.48);
    for(let i=0;i<2500;i+=stride){
        const x=plate.points[i*3]*plate.height*1.02;
        const y=-plate.points[i*3+1]*plate.height*1.02;
        const phase=i*2.39996;
        const u=ease((p-.21*(.5+.5*Math.sin(phase)))/.79);
        const arc=m*u*(1-u);
        const px=x*(1-u)+Math.cos(phase+u*2)*arc-m*.32*u;
        const py=y*(1-u)+Math.sin(phase+u*2)*arc;
        const d=m*(.0013+.0017*(.5+.5*Math.cos(phase*2)));
        dot(px,py,d,.82*4*u*(1-u),color);
    }
}

export function makeShow(canvas,raster,prefs,count){
    const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height,m=Math.min(w,h);
    const palette=tonesFor(prefs.theme);
    const bg=surface(w,h).getContext('2d',{willReadFrequently:true});
    drawSky(bg,w,h,palette);
    const frame=pointFrame(g,bg,w,h);
    const dot=frame.dot;
    bg.canvas.width=bg.canvas.height=1;
    const rand=randomStream(1664);
    const stars=Array.from({length:640},()=>[rand()*w,rand()*h,rand()]);
    const plate=portrait(raster,prefs,count,w,h,palette.shadow);
    const opening=makeOpening(m,count===50000,palette);
    const pulseHeart=particleHeart(m,count===50000,opening.end,plate,palette.heart);
    const letter=letterCloud(prefs.message,w,h,palette);
    return (t,slow=false)=>{
        const stride=slow||prefs.quality==='eco'?2:1;
        const id=chapter(t),local=t-cuts[id],duration=cuts[id+1]-cuts[id];
        frame.clear();
        for(let i=0;i<stars.length;i+=stride){
            const [x,y,z]=stars[i],d=m*(.00085+.0024*z);
            dot((x+m*t*(.002+z*.004))%w-w/2,(y+m*t*.0015)%h-h*.48,d,
                (.18+.28*z)*(.72+.28*Math.sin(i*5+t*(1+z))),palette.stars);
        }
        if(t<5.55)opening.draw(dot,t,stride);
        const heartTime=t-cuts[2];
        if(heartTime>-.32&&heartTime<2.96){
            pulseHeart(dot,heartTime,ease((heartTime+.32)/.53)*ease((2.96-heartTime)/.65),stride);
        }
        const age=t-cuts[4];
        if(age>-.78&&age<.70)releasePortrait(dot,plate,age,m,stride,palette.text[1]);
        if(id>=4)letter(dot,age);
        if(id===5){
            const offset=Math.min(h*.33,m*.36);
            const [first,second,third]=palette.fireworks;
            sparks(dot,-m*.24,-offset,m*.164,local,first);
            sparks(dot,m*.24,-offset,m*.154,local-.33,second);
            sparks(dot,0,offset,m*.17,local-.74,third);
            sparks(dot,-m*.32,offset*.92,m*.087,local-1.38,second);
            sparks(dot,m*.32,offset*.92,m*.087,local-1.50,first);
        }
        if(id===3){
            const drift=1-ease(local/1.35);
            for(let i=0;i<1200;i+=stride){
                const x=plate.points[i*3]*plate.height,y=-plate.points[i*3+1]*plate.height;
                const phase=i*1.618+t*2;
                dot(x+Math.cos(phase)*drift*m*.45,y+Math.sin(phase)*drift*m*.45,1.8,
                    (.12+.65*drift)*(.55+.45*Math.sin(phase))*ease((duration-local)/.65),palette.stars);
            }
        }
        frame.present();
        if(id===3){
            const k=.93+.09*ease(local/duration);
            g.save();
            g.translate(w/2,h*.48);
            g.scale(k,k);
            g.globalAlpha=ease(local/.38)*ease((duration-local)/.65);
            const image=plate.image;
            g.drawImage(image,-image.width/2,-image.height/2);
            g.restore();
        }
        return id;
    };
}

export function mountCinema(getScene,getSavedScene,setQuickOpen){
    const el=id=>document.getElementById(id);
    const dialog=el('cinema'),status=el('cinema-status'),video=el('cinema-video'),save=el('cinema-save');
    const note=el('cinema-note');
    let live=null;
    const controls=el('playback'),toggle=el('cinema-toggle'),seek=el('cinema-seek');
    const chapters=el('cinema-chapters'),time=el('cinema-time');
    const still=el('cinema-still');
    el('settings-reset').addEventListener('click',()=>{
        el('cinema-format').value='auto';
        el('cinema-export').value='auto';
        el('cinema-piano').checked=false;
    });
    still.onclick=()=>{
        const s=live;
        if(!s?.pause||still.disabled)return;
        if(!s.paused)s.pause();
        still.disabled=true;
        const name='luobu-'+dialog.dataset.act+'-'+Math.round(seek.valueAsNumber*1000)+'.png';
        s.canvas.toBlob(blob=>{
            if(live!==s)return;
            still.disabled=false;
            if(!blob){status.textContent='图片生成失败，请重试';return;}
            if(s.image)URL.revokeObjectURL(s.image);
            const link=document.createElement('a');
            link.href=s.image=URL.createObjectURL(blob);
            link.download=name;
            dialog.append(link);link.click();link.remove();
        },'image/png');
    };
    const play=el('cinema-play'),recordButton=el('cinema-record'),quick=el('cinema-quick');
    const piano=el('cinema-piano'),motion=matchMedia('(prefers-reduced-motion: reduce)');
    const realtime=Boolean(window.MediaRecorder&&HTMLCanvasElement.prototype.captureStream);
    const recordable=realtime||frameExportAvailable();
    const mode=el('cinema-export');
    mode.querySelector('[value=realtime]').disabled=!realtime;
    const intro=note.textContent;
    function updateOptions(){
        const quiet=motion.matches||el('pref-motion').value==='quiet';
        piano.disabled=quiet;
        mode.disabled=quiet||!frameExportAvailable()||!realtime;
        recordButton.disabled=quiet||!recordable;
        play.textContent=quiet?'六幕留影':'观看六幕';
        note.textContent=quiet?'静谧模式下可逐幕浏览并保存图片，不播放动画或配乐。':
            recordable?intro:'当前浏览器支持观看和保存图片，暂不支持录制。';
    }
    el('pref-motion').addEventListener('change',updateOptions);
    el('settings').addEventListener('click',updateOptions);
    el('settings-reset').addEventListener('click',updateOptions);
    motion.addEventListener('change',()=>{
        updateOptions();
        if(motion.matches&&live&&!live.done&&!live.quiet){
            if(live.freeze)live.freeze();
            else leave();
        }
    });
    updateOptions();
    const highlights=[1.25,4.5,6.63,10,14.9,16.45];
    function selectAct(i){
        if(!live?.jump)return;
        live.jump((live.paused?highlights:cuts)[i]);
    }
    const buttons=['星河','玫瑰','心跳','肖像','情书','烟花'].map((label,i)=>{
        const button=document.createElement('button');
        button.type='button';button.textContent=label;
        button.setAttribute('aria-label',label+' · '+titles[i]);
        button.onclick=()=>selectAct(i);
        chapters.append(button);
        return button;
    });
    toggle.onclick=()=>live?.toggle?.();
    // Freeze the timeline while scrubbing. Resume once on release, never
    // restart the entire soundtrack for every intermediate slider value.
    let dragging=null;
    seek.addEventListener('pointerdown',event=>{
        if(!live?.jump||!event.isPrimary||event.button!==0)return;
        dragging=event.pointerId;
        live.resumeAfterDrag=!live.paused;
        if(live.resumeAfterDrag)live.pause();
        // Leave pointer capture on the browser's native slider thumb (WebKit).
    });
    function finishDrag(event){
        if(event.pointerId!==dragging)return;
        dragging=null;
        if(!live?.resumeAfterDrag)return;
        live.resumeAfterDrag=false;
        if(event.type==='pointerup'&&!document.hidden&&seek.valueAsNumber<cuts.at(-1))live.toggle?.();
    }
    window.addEventListener('pointerup',finishDrag,true);
    window.addEventListener('pointercancel',finishDrag,true);
    seek.oninput=()=>live?.jump?.(seek.valueAsNumber);
    dialog.addEventListener('keydown',event=>{
        if(!live?.jump||event.altKey||event.ctrlKey||event.metaKey)return;
        dialog.dataset.clean='false';
        if(event.target===seek)return;
        if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
            event.preventDefault();
            const step=event.key==='ArrowRight'?1:-1;
            const i=(Number(dialog.dataset.act)-1+step+buttons.length)%buttons.length;
            selectAct(i);
            buttons[i].focus({preventScroll:true});
        }
        if(event.code==='Space'&&!event.repeat&&live.toggle&&!event.target.matches('button,input,a')){
            event.preventDefault();
            live.toggle();
        }
    });
    function stop(){
        const s=live;if(!s)return;
        live=null;dragging=null;controls.hidden=true;cancelAnimationFrame(s.frame);
        s.abort.abort();
        s.recorder?.cancel();s.audio?.close().catch(()=>{});
        video.pause();video.removeAttribute('src');video.load();
        if(s.url)URL.revokeObjectURL(s.url);
        if(s.image)URL.revokeObjectURL(s.image);
        still.hidden=true;still.disabled=false;
        save.removeAttribute('href');s.canvas.remove();
        if(s.quick)setQuickOpen(false);
    }
    function leave(){stop();dialog.close();}
    el('cinema-close').onclick=leave;
    dialog.addEventListener('close',()=>{if(!dialog.open)stop();});
    document.addEventListener('visibilitychange',()=>{
        if(!document.hidden||!live||live.done)return;
        live.resumeAfterDrag=false;
        dialog.dataset.clean='false';
        if(!live.pause)leave();
        else if(!live.paused)live.pause();
    });
    window.addEventListener('pagehide',()=>{if(live)leave();});
    async function start(record,fromHome=false){
        if(live)return;
        const input=fromHome?getSavedScene():getScene();
        if(!input)return;
        const {raster,prefs,quiet}=input;
        if(!raster){note.textContent='请先选择可用的肖像素材。';return;}
        if(record&&(quiet||!recordable))return;
        const music=!quiet&&piano.checked;
        const count=budget(prefs.quality,navigator.hardwareConcurrency||4,navigator.deviceMemory||4);
        const canvas=surface(...movieSize(el('cinema-format').value,innerWidth,innerHeight,devicePixelRatio,count===50000));
        const s=live={canvas,done:false,quick:fromHome,quiet,abort:new AbortController()};
        try{
            if(fromHome)setQuickOpen(true);
            dialog.dataset.mode=record?'record':'preview';
            delete dialog.dataset.encoded;
            delete dialog.dataset.export;
            delete dialog.dataset.fps;
            dialog.dataset.clean='false';
            dialog.dataset.quiet=String(quiet);
            seek.value='0';
            toggle.hidden=seek.hidden=time.hidden=quiet;
            dialog.prepend(canvas);dialog.showModal();save.hidden=video.hidden=true;
            status.textContent='正在准备星光…';dialog.dataset.count=count;dialog.dataset.act='0';
            let buffer,output;
            if(music){
                const Audio=window.AudioContext||window.webkitAudioContext;
                if(!Audio)throw Error('此浏览器不支持配乐，请关闭钢琴曲后重试');
                const audio=s.audio=new Audio();
                await audio.resume();
                if(live!==s)return;
                const response=await fetch(new URL('./luobu-piano.v9.0.mp3',import.meta.url),{signal:s.abort.signal});
                if(!response.ok)throw Error('钢琴曲暂不可用，请联网更新或关闭配乐');
                buffer=await audio.decodeAudioData(await response.arrayBuffer());
                if(live!==s)return;
            }
            let encoder=null;
            if(record&&mode.value==='auto'){
                try{encoder=await selectEncoder(canvas,buffer);}
                catch(error){console.warn('逐帧编码不可用',error);}
                if(live!==s)return;
            }
            // Keep fixed-timestamp rendering independent of the display compositor.
            // Only copy the current frame to the visible preview on progress updates.
            const target=encoder?surface(canvas.width,canvas.height):canvas;
            if(encoder)target.getContext('2d',{alpha:false,willReadFrequently:true});
            const draw=makeShow(target,raster,prefs,count);
            dialog.dataset.theme=prefs.theme;
            const end=cuts.at(-1);
            function showMovie(blob,ext,encoded){
                if(live!==s)return;
                s.done=true;s.audio?.close().catch(()=>{});s.audio=null;
                s.url=URL.createObjectURL(blob);video.src=save.href=s.url;
                save.download='luobu-eternal.'+ext;
                canvas.hidden=true;video.hidden=save.hidden=false;
                const detail=encoded?encoded+' 帧':'实时录制';
                if(encoded)dialog.dataset.encoded=encoded;
                status.textContent='影片已生成 · '+detail+' · '+(music?'钢琴配乐':'无声')+' · '+ext.toUpperCase();
            }
            if(record){
                dialog.dataset.fps='30';
                if(encoder){
                    const preview=canvas.getContext('2d',{alpha:false});
                    dialog.dataset.export='frames';
                    // Render at encoded timestamps. Playback speed during this
                    // operation is independent of the generated movie's speed.
                    s.audio?.close().catch(()=>{});s.audio=null;
                    let lastAct=-1;
                    const result=await exportMovie(encoder,{
                        canvas:target,draw,audio:buffer,volume:prefs.volume,seconds:end,signal:s.abort.signal,
                        onProgress(id,n,total){
                            if(live!==s)return;
                            if(id!==lastAct||n%10===0){
                                preview.drawImage(target,0,0);
                                if(id!==lastAct)dialog.dataset.act=id+1;
                                lastAct=id;
                                status.textContent='生成中 · '+titles[id]+' · '+Math.floor(100*n/total)+'%';
                            }
                        }
                    });
                    target.width=target.height=1;
                    showMovie(result.blob,result.ext,result.encoded);
                    return;
                }
                if(!realtime)throw Error('此设备不支持所选编码，可关闭配乐或保存 PNG。');
                dialog.dataset.export='realtime';
                if(buffer)output=s.audio.createMediaStreamDestination();
                draw(0);
                s.recorder=createFilmRecorder({
                    onStatus(state,message){
                        if(live===s&&state==='idle'){
                            status.textContent=message;s.done=true;s.audio?.close().catch(()=>{});
                        }
                    },
                    onResult:showMovie
                });
                if(!s.recorder.start(canvas,performance.now(),output?.stream.getAudioTracks()[0]))return;
            }
            const fps=record?30:qualityProfile(prefs.quality,false).fps;
            const frameClock=createFrameClock(fps);
            dialog.dataset.fps=quiet?'0':String(fps);
            let baseTime=0,epoch=0,act=-1,slowFrames=0,source=null,lastTenth=-1;
            const clock=()=>s.audio?s.audio.currentTime:performance.now()/1000;
            const position=()=>Math.min(end,baseTime+Math.max(0,clock()-epoch));
            function stopTrack(){
                if(source){source.stop();source.disconnect();source=null;}
            }
            function paint(t,now){
                const id=draw(t,!s.paused&&slowFrames>5);
                if(id!==act){
                    act=id;dialog.dataset.act=id+1;
                    status.textContent=(record?'录制中 · ':'')+(id+1)+' / 6　'+titles[id];
                    buttons.forEach((button,i)=>{
                        if(i===id)button.setAttribute('aria-current','step');
                        else button.removeAttribute('aria-current');
                    });
                }
                if(record)s.recorder.frame(canvas,now);
                else{
                    seek.value=t;
                    const tenth=Math.round(t*10);
                    if(tenth!==lastTenth||s.paused){
                        lastTenth=tenth;
                        seek.setAttribute('aria-valuetext',titles[id]+'，第 '+t.toFixed(1)+' 秒');
                        time.textContent=t.toFixed(1)+' / '+end+' s';
                    }
                }
            }
            function move(t,paused){
                cancelAnimationFrame(s.frame);
                stopTrack();
                baseTime=Math.max(0,Math.min(end,t));
                s.paused=paused;
                dialog.dataset.paused=String(paused);
                toggle.textContent=paused?(baseTime===end?'重播':'继续'):'暂停';
                paint(baseTime,performance.now());
                if(paused)return;
                frameClock.reset();
                epoch=clock();
                if(buffer&&baseTime<buffer.duration){
                    source=s.audio.createBufferSource();
                    source.buffer=buffer;source.connect(s.gain);
                    source.start(0,baseTime);
                }
                s.frame=requestAnimationFrame(tick);
            }
            function tick(now){
                if(live!==s||s.done||s.paused)return;
                const t=position();
                if(t>=end){
                    stopTrack();
                    if(record){
                        s.done=true;
                        status.textContent='正在生成影片…';
                        s.recorder.finish();
                    }else{
                        dialog.dataset.clean='false';
                        move(end,true);
                    }
                    return;
                }
                const tickInfo=frameClock.tick(now);
                if(tickInfo){
                    const slow=tickInfo.rawDt>Math.max(.04,1.95/fps);
                    slowFrames=Math.max(0,Math.min(10,slowFrames+(slow?2:-.1)));
                    paint(t,now);
                }
                s.frame=requestAnimationFrame(tick);
            }
            if(buffer){
                s.gain=s.audio.createGain();s.gain.gain.value=prefs.volume;
                s.gain.connect(s.audio.destination);
                if(output)s.gain.connect(output);
            }
            function freeze(){
                s.quiet=true;
                s.resumeAfterDrag=false;
                dialog.dataset.quiet='true';
                dialog.dataset.fps='0';
                toggle.hidden=seek.hidden=time.hidden=true;
                s.toggle=null;
                move(highlights[chapter(seek.valueAsNumber)],true);
                s.audio?.close().catch(()=>{});
                s.audio=null;
            }
            if(!record){
                s.pause=()=>move(seek.valueAsNumber,true);
                s.freeze=freeze;
                s.toggle=()=>s.paused?move(baseTime===end?0:baseTime,false):s.pause();
                s.jump=t=>move(t,s.paused||t===end);
                controls.hidden=still.hidden=false;
                canvas.onclick=()=>{
                    const clean=dialog.dataset.clean!=='true';
                    dialog.dataset.clean=String(clean);
                    if(clean)dialog.focus({preventScroll:true});
                };
            }
            if(quiet)freeze();
            else move(0,false);
        }catch(error){
            if(live!==s)return;
            leave();
            if(fromHome)el('settings').click();
            note.textContent=(record?'成片未完成。':'演出未启动。')+error.message+
                (record&&mode.value==='auto'&&realtime?' 可切换「实时录制」再试。':'');
        }
    }
    play.onclick=()=>start(false);
    quick.onclick=()=>start(false,true);
    recordButton.onclick=()=>start(true);
}
