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

// Precompute a curved glass surface and its normals. Sample the backdrop
// through the displaced coordinates and move two highlights across the facets.
function glass(n,background){
    const c=surface(n,n),g=c.getContext('2d'),im=g.createImageData(n,n);
    const env=surface(n,n),e=env.getContext('2d');
    e.drawImage(background,0,0,n,n);
    const map=e.getImageData(0,0,n,n).data,table=[];
    function field(x,y){return 1-x*x-(y+.47*Math.sqrt(Math.abs(x)+.002)-.16)**2;}
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
        const x=(i/n-.5)*2.2,y=(j/n-.5)*2.45,f=field(x,y);
        if(f<0)continue;
        const dx=(field(x-.005,y)-field(x+.005,y))*50;
        const dy=(field(x,y-.005)-field(x,y+.005))*50;
        const z=Math.sqrt(f),norm=Math.hypot(dx,dy,z*2);
        const nx=dx/norm,ny=dy/norm;
        const u=Math.round(clamp(i/n-.23*nx)*(n-1)),v=Math.round(clamp(j/n-.23*ny)*(n-1));
        const rim=(1-z)**2,facet=Math.abs(Math.sin(9*Math.atan2(y,x)+5*z));
        const k=(u+n*v)*4;
        table.push([(i+j*n)*4,nx,ny,45+145*rim+45*facet+map[k],12+90*rim+map[k+1],67+130*rim+46*facet+map[k+2],Math.round(170+85*rim)]);
    }
    return t=>{
        const a=.56*Math.sin(t*2.3),b=-.44+.14*Math.cos(t*3);
        for(const [k,x,y,r,g,b0,alpha] of table){
            const shine=225/(1+120*((x-a)**2+(y-b)**2))+120/(1+80*((x+a*.7)**2+(y-.5)**2));
            im.data[k]=r+shine;im.data[k+1]=g+shine;im.data[k+2]=b0+shine;im.data[k+3]=alpha;
        }
        g.putImageData(im,0,0);return c;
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
    const plate=portrait(raster,prefs,count,w,h),rose=makeRose(),crystal=glass(count===50000?184:288,bg);
    const message=typeof Intl.Segmenter==='function'?
        Array.from(new Intl.Segmenter('zh',{granularity:'grapheme'}).segment(prefs.message),s=>s.segment):
        Array.from(prefs.message);
    const lines=message.length>6?2:1;
    const per=Math.ceil(message.length/lines);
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
        if(id===2){
            const r=m*(.64+.045*Math.pow(Math.max(0,Math.sin(local*6)),4));
            g.shadowColor='#ff508e';g.shadowBlur=m*.068;
            g.drawImage(crystal(local),-r/2,-r/2,r,r);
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
        if(id>=4){
            if(id===5){
                sparks(g,-m*.24,-m*.20,m*.21,local,'#ff71b1');
                sparks(g,m*.24,-m*.13,m*.18,local-.38,'#87dcff');
                sparks(g,0,0,m*.39,local-.83,'#ffd9a6');
            }
            const font=Math.min(m*.108,w*.76/per);
            g.font='600 '+font+'px "Songti SC","Noto Serif CJK SC",serif';
            g.textAlign='center';g.textBaseline='middle';g.shadowBlur=font*.32;g.shadowColor='#ed74b6';g.fillStyle='#fff2ec';
            for(let i=0;i<message.length;i++){
                const line=Math.floor(i/per),len=Math.min(per,message.length-line*per);
                const a=id===5?ease((duration-local)/.54):ease((local-i*1.98/message.length)/.38);
                g.globalAlpha=a;
                g.fillText(message[i],(i%per-(len-1)/2)*font*1.06,(line-(lines-1)/2)*font*1.48+(1-a)*font*.42);
            }
        }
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
