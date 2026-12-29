import {samplePortrait,cropPortraitRaster} from './luobu-portrait.v9.0.mjs';
import {createFilmRecorder} from './luobu-film.v9.0.mjs';

const pi=Math.PI,tau=2*pi, clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
export const cuts=[0,2.4,5.4,8,12.2,15.4,18];
export const titles=['穿越星河','玫瑰盛开','水晶心跳','她的样子','星空情书','心形烟花'];
export const chapter=t=>Math.max(0,titles.findLastIndex((_,i)=>t>=cuts[i]));
export function budget(quality,cores,memory){
    if(quality==='eco'||cores<=4||memory<=2)return 50000;
    return quality==='high'||cores>=8?100000:75000;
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

// Sample a gem cut in 3D. Faces, girdle and crown edges are all individual lights.
const half=[[0,-.49],[.21,-.70],[.46,-.785],[.68,-.74],[.87,-.6],[.98,-.38],
    [.99,-.15],[.92,.07],[.78,.28],[.57,.48],[.34,.67],[.15,.84],[0,1]];
const rim=half.concat(half.slice(1,-1).reverse().map(([x,y])=>[-x,y]));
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
function crystalCloud(m,eco){
    const rand=randomStream(372),lights=[],edges=[];
    const count=eco?11500:18600;
    const rings=[[1,0,0],[.82,.26,.38],[.56,.43,-.23],[.28,.49,.48]].map(([r,z,offset])=>
        rim.map(([x,y],i)=>{
            const [u,v]=rim[(i+(offset<0?23:1))%24];
            const k=([0,12].includes(i)?0:Math.abs(offset));
            return [(x+(u-x)*k)*r,(y+(v-y)*k)*r-.12*(1-r),z];
        }));
    const colors=['#b05eff','#f04fb1','#ff477e','#ff7895','#ffb7c2','#ffe7ce','#ffedf6'];
    function edge(a,b,outer){
        const n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])*m*(outer?.158:.116));
        for(let i=0;i<n;i++){
            const f=i/n;
            edges.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f,rand(),outer]);
        }
    }
    function facet(a,b,c,layer){
        const area=Math.abs((a[0]-c[0])*(b[1]-c[1])-(b[0]-c[0])*(a[1]-c[1]))*.5;
        const tone=rand(),base=Math.floor(tone*4.7),phase=rand()*tau;
        const n=Math.ceil(area*count/2.55);
        for(let i=0;i<n;i++){
            let u=rand(),v=rand();if(u+v>1){u=1-u;v=1-v;}
            const w=1-u-v;
            const x=a[0]*u+b[0]*v+c[0]*w,y=a[1]*u+b[1]*v+c[1]*w;
            const z=a[2]*u+b[2]*v+c[2]*w+(rand()-.5)*.065;
            const hue=rand()<.14?0:Math.min(6,base+(rand()<.22?2:0));
            lights.push([x,y,z,rand(),phase,colors[hue],.24+tone*.45+.14*(layer===0)]);
        }
    }
    for(let k=0;k<4;k++)for(let i=0;i<24;i++){
        const j=(i+1)%24,a=rings[k][i],b=rings[k][j],inner=rings[k+1];
        const c=inner?inner[i]:[0,-.12,.51];
        facet(a,b,c,k);edge(a,b,k===0);edge(a,c,false);
        if(inner){facet(b,inner[j],c,k);edge(b,c,false);}
    }
    const density=eco?1.22:1;
    return (g,t,fade,stride)=>{
        const pulse=doubleBeat(t),r=m*(.328+.03*pulse-.006*Math.cos(t*5));
        const yaw=.29*Math.sin((t-1.15)*1.62),cs=Math.cos(yaw),sn=Math.sin(yaw);
        const scatter=1-ease(t/.62)+ease((t-2.18)/.45);
        g.save();g.translate(0,-m*.024);g.globalCompositeOperation='lighter';
        const haze=g.createRadialGradient(0,0,0,0,0,r*1.64);
        haze.addColorStop(0,'#ae154b');haze.addColorStop(.55,'#7e193e');haze.addColorStop(1,'#70134a00');
        g.globalAlpha=fade*(.27+.14*pulse);g.fillStyle=haze;g.fillRect(-r*1.7,-r*1.7,r*3.4,r*3.4);
        for(const delay of [.29,.53,1.46,1.70]){
            const p=(t-delay)/.91;
            if(p<0||p>1)continue;
            g.fillStyle='#ff97b5';g.globalAlpha=fade*.51*(1-p)**2;
            const d=r*(1.05+.55*ease(p));
            for(const [x,y,,,outer] of edges)if(outer)g.fillRect(x*d*cs,y*d,m*.003,m*.003);
        }
        const scan=Math.sin(t*2.25-1.45);
        for(let i=0;i<lights.length;i+=stride){
            const [x,y,z,seed,phase,color,base]=lights[i];
            const px=(x*cs+(z-.21)*sn),py=y+.06*(z-.24)*Math.cos(t*2);
            const sheen=Math.max(0,1-Math.abs(px+.32*py-scan)*5);
            const sparkle=seed>.94?Math.max(0,Math.sin(seed*936+t*7))**8:0;
            const d=m*(.00123+.00202*seed+sparkle*.003)*density*(stride===2?1.22:1);
            g.globalAlpha=fade*clamp(base+.15*Math.sin(phase+t*3)+sheen*.32+sparkle*.55+pulse*.1);
            g.fillStyle=color;
            g.fillRect(px*r+scatter*m*.64*Math.cos(seed*53+phase),py*r+scatter*m*.64*Math.sin(seed*53+phase),d,d);
        }
        g.globalAlpha=fade*(1-clamp(scatter*3));
        const intensity=g.globalAlpha;
        for(const [x,y,z,seed,outer] of edges){
            const px=(x*cs+(z-.21)*sn)*r,py=(y+.06*(z-.24)*Math.cos(t*2))*r;
            g.fillStyle=outer?'#ffbda5':'#ff8cbd';g.globalAlpha=intensity*(.29+.65*seed);
            const d=m*(outer?.0031:.0021)*(1+pulse*.24);
            g.fillRect(px,py,d,d);
        }
        g.globalAlpha=intensity;
        for(const i of [2,7,12,18,21]){
            const [x,y]=rim[i];
            flare(g,(x*cs-.21*sn)*r,(y-.0144*Math.cos(t*2))*r,m*.047,Math.max(0,Math.cos(t*5.3+i*2.7))**5);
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
        const fade=ease((5.8-t)/.48);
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
    const points=[];
    for(let ring=0;ring<5;ring++){
        const petals=4+ring*2;
        for(let i=0;i<petals;i++)for(let j=0;j<230;j++){
            const v=Math.random(),u=Math.random()*2-1;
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
    const stars=Array.from({length:1100},()=>{
        const a=Math.random()*tau,r=Math.random();
        b.fillStyle='rgba(208,198,255,'+(.12+r*.63)+')';b.fillRect(Math.random()*w,Math.random()*h,r*2,r*2);
        return [Math.cos(a),Math.sin(a),r];
    });
    const plate=portrait(raster,prefs,count,w,h),rose=makeRose(),crystal=crystalCloud(m,count===50000);
    const letter=letterCloud(prefs.message,w,h);
    let stride=prefs.quality==='eco'?2:1;
    return (t,slow=false)=>{
        if(slow)stride=2;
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
        if(id===2)crystal(g,local,fade,stride);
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
    function stop(){
        const s=live;if(!s)return;
        live=null;cancelAnimationFrame(s.frame);
        s.recorder?.cancel();s.audio?.close().catch(()=>{});
        video.pause();video.removeAttribute('src');video.load();
        if(s.url)URL.revokeObjectURL(s.url);
        save.removeAttribute('href');s.canvas.remove();
    }
    function leave(){stop();dialog.close();}
    el('cinema-close').onclick=leave;
    dialog.addEventListener('close',stop);
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&live&&!live.done)leave();});
    window.addEventListener('pagehide',()=>{if(live)leave();});
    async function start(record){
        if(live)return;
        const input=getScene();
        if(!input)return;
        const {raster,prefs,quiet}=input;
        if(quiet||!raster){note.textContent=quiet?'静谧模式已开启，请先切换动态效果。':'请先选择可用的肖像素材。';return;}
        const music=el('cinema-piano').checked;
        const count=budget(prefs.quality,navigator.hardwareConcurrency||4,navigator.deviceMemory||4);
        const scale=Math.min(count===50000?720:1080,Math.max(innerWidth,innerHeight)*devicePixelRatio)/Math.max(innerWidth,innerHeight);
        const canvas=surface(innerWidth*scale,innerHeight*scale);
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
            draw(0);
            if(record){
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
            if(buffer){
                const source=s.audio.createBufferSource(),gain=s.audio.createGain();
                source.buffer=buffer;gain.gain.value=prefs.volume;
                source.connect(gain);gain.connect(s.audio.destination);if(output)gain.connect(output);
                source.start();
            }
            const startAt=performance.now();
            let last=-100,act=-1,slowFrames=0;
            function tick(now){
                if(live!==s||s.done)return;
                const t=(now-startAt)/1000;
                if(t>=18){
                    s.done=true;
                    if(record){status.textContent='正在生成影片…';s.recorder.finish();}
                    else leave();
                    return;
                }
                if(now-last>=32){
                    if(last>0&&now-last>65)slowFrames++;
                    const id=draw(t,slowFrames>5);
                    if(id!==act){
                        act=id;dialog.dataset.act=id+1;
                        status.textContent=(record?'录制中 · ':'')+(id+1)+' / 6　'+titles[id];
                    }
                    if(record)s.recorder.frame(canvas,now);
                    last=now;
                }
                s.frame=requestAnimationFrame(tick);
            }
            s.frame=requestAnimationFrame(tick);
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
