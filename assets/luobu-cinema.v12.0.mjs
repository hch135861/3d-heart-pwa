import {createParticleData} from './luobu-core.v7.7.mjs';
import {samplePortrait,cropPortraitRaster} from './luobu-portrait.v9.0.mjs';
import {createFilmRecorder} from './luobu-film.v9.0.mjs';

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
function sparks(g,x,y,r,t,color){
    if(t<0||t>1.5)return;
    g.save();g.translate(x,y);g.globalCompositeOperation='lighter';g.fillStyle=color;
    const s=r*(1-Math.exp(-4*t));
    for(let i=0;i<128;i++){
        const [a,b]=outline[i],speed=.94+.06*Math.cos(i*13.4);
        for(let j=0;j<4;j++){
            const d=s*speed*(1-j*.055);
            g.globalAlpha=clamp((1.5-t)*1.3)*(1-j*.23)*(.8+.2*Math.cos(i+t*14));
            const z=Math.max(1,r*.022)*(1-j*.18);
            g.fillRect(a*d,b*d+t*t*r*.19,z,z);
        }
    }
    g.restore();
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
        g.clearRect(0,0,c.width,c.height);sparks(g,x,y,Math.min(c.width,c.height)*.16,t,'#ff82af');
        requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
}

// Bake the individual splats into a transparent plate once. The timeline can
// animate the plate at a fixed frame cost even on memory-constrained phones.
function portrait(raster,prefs,count,w,h){
    const a=cropPortraitRaster(raster,prefs.portraitCrop);
    const p=samplePortrait(a.rgba,a.width,a.height,count,undefined,a.focus);
    const height=Math.min(h*.73,w*.88/p.aspect),width=height*p.aspect;
    const c=surface(width+12,height+12),g=c.getContext('2d');
    const step=Math.sqrt(width*height*p.coverage/count);
    const dust=prefs.portraitStyle==='stardust';
    g.globalAlpha=dust?.79:.95;
    for(let i=0;i<count;i++){
        const k=i*3,rad=Math.max(.62,step*p.radii[i]*(dust?.76:1.08));
        const x=c.width/2+p.positions[k]*height,y=c.height/2-p.positions[k+1]*height;
        g.fillStyle='rgb('+Math.round(p.colors[k]*255)+','+Math.round(p.colors[k+1]*255)+','+Math.round(p.colors[k+2]*255)+')';
        g.beginPath();g.arc(x,y,rad,0,tau);g.fill();
    }
    return {image:c,points:p.positions,height};
}

function randomStream(seed){
    return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}
export function doubleBeat(seconds){
    const t=seconds%1.17;
    return Math.exp(-(((t-.29)/.085)**2))+.59*Math.exp(-(((t-.53)/.105)**2));
}
function flare(g,x,y,r,power){
    if(power<=0)return;
    g.save();g.translate(x,y);g.globalAlpha*=power;
    const light=g.createRadialGradient(0,0,0,0,0,r);
    light.addColorStop(0,'#fffdefff');light.addColorStop(.21,'#ffb9d880');light.addColorStop(1,'#fc7eb800');
    g.fillStyle=light;g.fillRect(-r,-r,2*r,2*r);
    g.fillStyle='#fff8e8';
    for(let i=0;i<4;i++){
        g.rotate(pi/2);g.beginPath();g.moveTo(-r*.058,0);g.lineTo(0,r*(i%2?.76:1.2));g.lineTo(r*.058,0);g.fill();
    }
    g.restore();
}
export function particleHeart(m,eco,rose,plate){
    // Use the same volumetric samples as the main WebGL heart. Only individual
    // points are painted, including the wave that travels out on each beat.
    const count=eco?16000:28000;
    const {position,burstOffset,size,seed,delay}=createParticleData(count,randomStream(372));
    const colors=['#ff627e','#ff799c','#ff91c7','#dc94ff','#b2acff','#82dfff','#fff4e4'];
    const tones=new Uint8Array(count);
    for(let i=0;i<count;i++){
        const y=position[i*3+1];
        tones[i]=seed[i]>.948?6:Math.floor(5.99*clamp((y+17)/29+(delay[i]-.5)*.21));
    }
    // Cache the two endpoints once. Scrubbing uses absolute time, so it never
    // accumulates drift or allocates a second set of particles on each frame.
    const start=new Float32Array(count*2),finish=new Float32Array(count*2);
    const rotation=2.75*.65,cs=Math.cos(rotation),sn=Math.sin(rotation);
    const phaseX=new Float32Array(count),phaseY=new Float32Array(count);
    for(let i=0;i<count;i++){
        const j=i*2;
        phaseX[i]=Math.cos(seed[i]*tau);
        phaseY[i]=Math.sin(seed[i]*tau);
        if(rose&&plate){
            const [x,y,z,,v]=rose[(i*7919)%rose.length];
            start[j]=(x*cs-y*sn)*1.2*m*.43;
            start[j+1]=((x*sn+y*cs)*1.2*.72-(z-.42-.32*v)*.67)*m*.43;
            const p=3*((i*7919)%(plate.points.length/3));
            finish[j]=plate.points[p]*plate.height*.93;
            finish[j+1]=-plate.points[p+1]*plate.height*.93;
        }
    }
    return (g,t,fade,stride=1)=>{
        const beat=doubleBeat(t),phase=t%1.17;
        const scale=m*(.371+.027*beat)/16;
        const angle=.34*Math.sin((t-1.23)*1.87),c=Math.cos(angle),s=Math.sin(angle);
        const sinTime=Math.sin(7*t),cosTime=Math.cos(7*t);
        const density=m*(eco?.046:.036)*Math.sqrt(stride);
        g.save();
        g.globalCompositeOperation='lighter';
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
            g.globalAlpha=fade*clamp(.35+.24*depth+.26*twinkle+.23*wave+.12*beat);
            g.fillStyle=colors[tones[i]];
            g.fillRect(px-d/2,py-d/2,d,d);
        }
        g.restore();
    };
}

// The typeface is a sampling mask only. No solid glyph is painted in the movie.
export function letterCloud(message,w,h){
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
    return (g,t)=>{
        const fade=1-.2*ease((t-5.32)/.48);
        g.save();
        const shade=g.createRadialGradient(0,0,0,0,0,Math.max(m*.41,per*gap*.7));
        shade.addColorStop(0,'#100b22ed');shade.addColorStop(1,'#100b2200');
        g.globalAlpha=fade;g.fillStyle=shade;g.fillRect(-w/2,-h/2,w,h);
        g.globalCompositeOperation='lighter';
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
                g.globalAlpha=fade*ease(age/.28)*(.83+.16*Math.sin(4*t+seed*19))*(1-p*.55);
                g.fillStyle=shine>.35?'#ffffff':seed<.18?'#ffb791':seed<.44?'#ffdfbb':'#fff9ec';
                g.fillRect(px-d/2,py-d/2,d,d);
            }
            g.globalAlpha=fade;
            flare(g,cx+size*(.46-drift),cy-size*.41,size*.31,Math.sin(pi*ease(age/.99)));
        }
        g.restore();
    };
}

function makeRose(){
    const points=[],rand=randomStream(159);
    for(let ring=0;ring<5;ring++){
        const petals=4+ring*2;
        for(let i=0;i<petals;i++)for(let j=0;j<230;j++){
            const v=rand(),u=rand()*2-1;
            const a=tau*(i+.63*ring+.66*u*Math.sqrt(v))/petals;
            const radius=(.09+.16*ring)*(.35+.8*v)*(1-.22*u*u);
            points.push([Math.cos(a)*radius,Math.sin(a)*radius,v*(.9-ring*.09)-.24*u*u+.12*Math.cos(u*3),ring,v]);
        }
    }
    return points;
}
function bloom(g,points,t,scale,stride){
    const turn=t*.65,s=Math.sin(turn),c=Math.cos(turn);
    const palette=['#ffd6a7','#ff98a5','#ff5879','#e72a62','#be174d'];
    g.globalCompositeOperation='lighter';
    for(let i=0;i<points.length;i+=stride){
        const [x,y,z,ring,v]=points[i],open=ease(t*.64-ring*.12);
        const r=.35+.85*open,depth=(x*s+y*c)*r;
        const px=(x*c-y*s)*r,py=depth*.72-(z-.42-.32*open*v)*.67;
        const size=scale*(.003+.003*v)*(1+depth*.24);
        g.fillStyle=palette[ring];g.globalAlpha=(.17+.46*v)*clamp(t*3)*clamp((3-t)*3);
        g.fillRect(px*scale,py*scale,size,size);
    }
}

export function makeShow(canvas,raster,prefs,count){
    const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height,m=Math.min(w,h);
    const bg=surface(w,h),b=bg.getContext('2d');
    const gradient=b.createRadialGradient(w*.48,h*.43,0,w*.5,h*.5,h*.8);
    gradient.addColorStop(0,'#342043');gradient.addColorStop(.55,'#100e29');gradient.addColorStop(1,'#030411');
    b.fillStyle=gradient;b.fillRect(0,0,w,h);
    const rand=randomStream(922);
    const stars=Array.from({length:1100},()=>{
        const a=rand()*tau,r=rand();
        b.fillStyle='rgba(208,198,255,'+(.12+r*.63)+')';b.fillRect(rand()*w,rand()*h,r*2,r*2);
        return [Math.cos(a),Math.sin(a),r];
    });
    const plate=portrait(raster,prefs,count,w,h),rose=makeRose(),pulseHeart=particleHeart(m,count===50000,rose,plate);
    const letter=letterCloud(prefs.message,w,h);

    return (t,slow=false)=>{
        const stride=slow||prefs.quality==='eco'?2:1;
        const id=chapter(t),local=t-cuts[id],duration=cuts[id+1]-cuts[id];
        g.drawImage(bg,0,0);g.save();g.translate(w/2,h*.49);
        g.rotate(.06*t);g.fillStyle='#ffe5ff';
        for(let i=0;i<stars.length;i+=stride){
            const [x,y,z]=stars[i],d=(z+Math.min(t,2.4)*.72+t*.017)%1;
            const r=m*.043/(1.04-d),size=.6+2*d*d;
            g.globalAlpha=d*(id===0?.95:.38);
            if(!id){
                g.strokeStyle=i%3?'#ecd8ff':'#9dbaff';g.lineWidth=size;
                g.beginPath();g.moveTo(x*r,y*r);g.lineTo(x*r*(1+.38*d),y*r*(1+.38*d));g.stroke();
            }else g.fillRect(x*r,y*r,size,size);
        }
        g.restore();g.save();g.translate(w/2,h*.48);
        const fade=ease(local/.38)*ease((duration-local)/.42);
        g.globalAlpha=fade;
        if(id===1)bloom(g,rose,local,m*.43,stride);
        // Overlap the adjacent acts so the joins never cut to an empty sky.
        const heartTime=t-cuts[2];
        if(heartTime>-.32&&heartTime<2.96){
            pulseHeart(g,heartTime,ease((heartTime+.32)/.53)*ease((2.96-heartTime)/.65),stride);
        }
        if(id===3){
            const k=.93+.09*ease(local/duration);
            g.scale(k,k);g.shadowColor='#efa9ff';g.shadowBlur=m*.025;
            const image=plate.image;
            g.drawImage(image,-image.width/2,-image.height/2);
            // Converge a sparse subset of the same samples onto the portrait.
            g.shadowBlur=0;g.fillStyle='#ffe9cf';g.globalCompositeOperation='lighter';
            const drift=1-ease(local/1.35);
            for(let i=0;i<1200;i+=stride){
                const x=plate.points[i*3]*plate.height,y=-plate.points[i*3+1]*plate.height;
                const phase=i*1.618+t*2;
                g.globalAlpha=(.12+.65*drift)*fade*(.55+.45*Math.sin(phase));
                g.fillRect(x+Math.cos(phase)*drift*m*.45,y+Math.sin(phase)*drift*m*.45,1.8,1.8);
            }
        }
        if(id===5){
            const offset=Math.min(h*.32,m*.39);
            sparks(g,-m*.24,-offset,m*.19,local,'#ff71b1');
            sparks(g,m*.24,-offset,m*.17,local-.38,'#87dcff');
            sparks(g,0,offset,m*.20,local-.83,'#ffd9a6');
        }
        if(id>=4)letter(g,t-cuts[4]);
        g.restore();
        return id;
    };
}

export function mountCinema(getScene){
    const el=id=>document.getElementById(id);
    const dialog=el('cinema'),status=el('cinema-status'),video=el('cinema-video'),save=el('cinema-save');
    const note=el('cinema-note');
    let live=null;
    const controls=el('playback'),toggle=el('cinema-toggle'),seek=el('cinema-seek');
    const chapters=el('cinema-chapters'),time=el('cinema-time');
    const still=el('cinema-still');
    el('settings-reset').addEventListener('click',()=>{
        el('cinema-format').value='auto';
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
    titles.forEach((title,i)=>chapters.add(new Option((i+1)+' · '+title,i)));
    toggle.onclick=()=>live?.toggle?.();
    const highlights=[1.25,4.5,6.63,10,14.9,16.45];
    chapters.onchange=()=>live?.jump?.((live.paused?highlights:cuts)[Number(chapters.value)]);
    seek.oninput=()=>live?.jump?.(seek.valueAsNumber);
    dialog.addEventListener('keydown',event=>{
        if(event.code==='Space'&&!event.repeat&&live?.toggle&&!event.target.matches('button,select,input,a')){
            event.preventDefault();
            live.toggle();
        }
    });
    function stop(){
        const s=live;if(!s)return;
        live=null;controls.hidden=true;cancelAnimationFrame(s.frame);
        s.recorder?.cancel();s.audio?.close().catch(()=>{});
        video.pause();video.removeAttribute('src');video.load();
        if(s.url)URL.revokeObjectURL(s.url);
        if(s.image)URL.revokeObjectURL(s.image);
        still.hidden=true;still.disabled=false;
        save.removeAttribute('href');s.canvas.remove();
    }
    function leave(){stop();dialog.close();}
    el('cinema-close').onclick=leave;
    dialog.addEventListener('close',()=>{if(!dialog.open)stop();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&live&&!live.done){if(live.pause)live.pause();else leave();}});
    window.addEventListener('pagehide',()=>{if(live)leave();});
    async function start(record){
        if(live)return;
        const input=getScene();
        if(!input)return;
        const {raster,prefs,quiet}=input;
        if(quiet||!raster){note.textContent=quiet?'静谧模式已开启，请先切换动态效果。':'请先选择可用的肖像素材。';return;}
        const music=el('cinema-piano').checked;
        const count=budget(prefs.quality,navigator.hardwareConcurrency||4,navigator.deviceMemory||4);
        const canvas=surface(...movieSize(el('cinema-format').value,innerWidth,innerHeight,devicePixelRatio,count===50000));
        const s=live={canvas,done:false};
        try{
            dialog.prepend(canvas);dialog.showModal();save.hidden=video.hidden=true;
            status.textContent='正在准备星光…';dialog.dataset.count=count;dialog.dataset.act='0';
            let buffer,output;
            if(music){
                const Audio=window.AudioContext||window.webkitAudioContext;
                if(!Audio)throw Error('此浏览器不支持配乐，请关闭钢琴曲后重试');
                const audio=s.audio=new Audio();
                await audio.resume();
                if(live!==s)return;
                const response=await fetch(new URL('./luobu-piano.v9.0.mp3',import.meta.url));
                if(!response.ok)throw Error('钢琴曲暂不可用，请联网更新或关闭配乐');
                buffer=await audio.decodeAudioData(await response.arrayBuffer());
                if(live!==s)return;
                if(record)output=audio.createMediaStreamDestination();
            }
            const draw=makeShow(canvas,raster,prefs,count);
            if(record){
                draw(0);
                s.recorder=createFilmRecorder({
                    onStatus(state,message){if(live===s&&state==='idle'){status.textContent=message;s.done=true;s.audio?.close().catch(()=>{});}},
                    onResult(blob,ext){
                        if(live!==s)return;
                        s.url=URL.createObjectURL(blob);video.src=save.href=s.url;
                        save.download='luobu-eternal.'+ext;
                        canvas.hidden=true;video.hidden=save.hidden=false;
                        status.textContent='影片已生成 · '+(music?'钢琴配乐':'无声')+' · '+ext.toUpperCase();
                    }
                });
                if(!s.recorder.start(canvas,performance.now(),output?.stream.getAudioTracks()[0]))return;
            }
            const end=cuts.at(-1);
            let baseTime=0,epoch=0,last=-Infinity,act=-1,slowFrames=0,source=null;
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
                    chapters.value=String(id);
                }
                if(record)s.recorder.frame(canvas,now);
                else{
                    seek.value=t;
                    seek.setAttribute('aria-valuetext',titles[id]+'，第 '+t.toFixed(1)+' 秒');
                    time.textContent=t.toFixed(1)+' / '+end+' s';
                }
                last=now;
            }
            function move(t,paused){
                cancelAnimationFrame(s.frame);
                stopTrack();
                baseTime=Math.max(0,Math.min(end,t));
                s.paused=paused;
                dialog.dataset.paused=String(paused);
                toggle.textContent=paused?(baseTime===end?'重播':'继续'):'暂停';
                paint(baseTime,performance.now());
                epoch=clock();
                if(paused)return;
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
                    }else move(end,true);
                    return;
                }
                if(now-last>=32){
                    slowFrames=Math.max(0,Math.min(10,slowFrames+(now-last>65?2:-.1)));
                    paint(t,now);
                }
                s.frame=requestAnimationFrame(tick);
            }
            if(buffer){
                s.gain=s.audio.createGain();s.gain.gain.value=prefs.volume;
                s.gain.connect(s.audio.destination);
                if(output)s.gain.connect(output);
            }
            if(!record){
                s.pause=()=>move(seek.valueAsNumber,true);
                s.toggle=()=>s.paused?move(baseTime===end?0:baseTime,false):s.pause();
                s.jump=t=>move(t,s.paused||t===end);
                controls.hidden=still.hidden=false;
            }
            move(0,false);
        }catch(error){
            if(live!==s)return;
            leave();note.textContent='演出未启动。'+error.message;
        }
    }
    el('cinema-play').onclick=()=>start(false);
    el('cinema-record').onclick=()=>start(true);
    if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){
        el('cinema-record').disabled=true;note.textContent='当前浏览器仅支持观看，可使用系统录屏。';
    }
}
