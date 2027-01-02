// The same indexed particles travel from a spiral galaxy to a blooming rose.
// All distances below are fractions of the shorter frame dimension.
import {THEMES} from './luobu-preferences.v21.0.mjs';
const tau=Math.PI*2;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{const t=clamp(x);return t*t*t*(10+t*(6*t-15));};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const rgb=color=>color.map(v=>Math.round(v*255));
const css=color=>'rgb('+color.join(',')+')';

export function randomStream(seed){
    return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}

export function tonesFor(theme){
    const base=Object.hasOwn(THEMES,theme)?THEMES[theme]:THEMES.classic;
    const white=[1,.98,.96],dark=[.013,.012,.055];
    const light=mix(base.top,white,.38),warm=mix(base.bottom,white,.23);
    const ramp=Array.from({length:6},(_,i)=>rgb(mix(base.bottom,light,i/5)));
    const petal=base===THEMES.classic||base===THEMES.rose?[1,.086,.26]:base.bottom;
    return {
        sky:[mix(dark,base.nebula,.39),mix(dark,base.nebula,.13),dark].map(c=>css(rgb(c))),
        heart:base===THEMES.classic?
            [[255,106,165],[245,97,191],[190,91,229],[127,112,255],[49,158,255],[23,218,255],[255,245,255]]:
            [...ramp,[255,250,241]],
        galaxy:[rgb(light),rgb(base.top),rgb(mix(light,warm,.57)),rgb(warm),[255,248,222]],
        rose:[rgb(mix(petal,dark,.31)),rgb(petal),rgb(mix(petal,white,.31)),
            rgb(mix(petal,white,.64)),[255,240,185]],
        stars:rgb(mix(base.star,white,.45)),
        shadow:css(rgb(mix(light,warm,.57))),
        text:[rgb(mix(base.text,white,.19)),rgb(mix(base.text,white,.6)),[255,249,236]],
        fireworks:[rgb(warm),rgb(light),[255,219,147]]
    };
}

// Soft depth and starlight are baked into the sky once, outside the playback loop.
export function drawSky(g,w,h,palette){
    const rand=randomStream(922),m=Math.min(w,h);
    const gradient=g.createRadialGradient(w*.48,h*.47,0,w*.5,h*.5,Math.hypot(w,h)*.56);
    gradient.addColorStop(0,palette.sky[0]);gradient.addColorStop(.59,palette.sky[1]);
    gradient.addColorStop(1,palette.sky[2]);
    g.fillStyle=gradient;g.fillRect(0,0,w,h);
    g.save();g.globalCompositeOperation='lighter';
    const slope=.28;
    for(let i=0;i<160;i++){
        const x=rand()*w,y=h*.52-(x-w/2)*slope+(rand()+rand()+rand()-1.5)*m*.31;
        const r=m*(.032+.144*rand()**2);
        const fog=g.createRadialGradient(x,y,0,x,y,r);
        fog.addColorStop(0,css(palette.galaxy[i%4]));fog.addColorStop(1,'transparent');
        g.fillStyle=fog;g.globalAlpha=.009+rand()*.022;
        g.fillRect(x-r,y-r,r*2,r*2);
    }
    g.fillStyle=css(palette.stars);
    for(let i=0;i<1600;i++){
        const r=rand(),d=m*(.0007+.0022*r*r);
        g.globalAlpha=.14+r*.48;g.fillRect(rand()*w,rand()*h,d,d);
    }
    g.restore();
}


// Add subpixel point footprints directly to a reusable, opaque image. A single
// canvas upload replaces thousands of per-particle state changes and draw calls.
// The sky and palette never change during a show and are sampled only once.
export function pointFrame(context,background,w,h){
    const sky=background.getImageData(0,0,w,h).data;
    const image=context.createImageData(w,h),out=image.data;
    const ox=w/2,oy=h*.48;
    function dot(x,y,d,alpha,rgb){
        const left=ox+x-d*.5,top=oy+y-d*.5,right=left+d,bottom=top+d;
        const x0=Math.max(0,Math.floor(left)),x1=Math.min(w,Math.ceil(right));
        const y0=Math.max(0,Math.floor(top)),y1=Math.min(h,Math.ceil(bottom));
        for(let row=y0;row<y1;row++){
            const coverage=alpha*(Math.min(row+1,bottom)-Math.max(row,top));
            let p=4*(row*w+x0);
            for(let col=x0;col<x1;col++,p+=4){
                const power=coverage*(Math.min(col+1,right)-Math.max(col,left));
                out[p]+=rgb[0]*power;
                out[p+1]+=rgb[1]*power;
                out[p+2]+=rgb[2]*power;
            }
        }
    }
    // Accumulate just the overlapping luminous layers in floating point.
    // Clipping each channel after every point turns dense blue/pink clusters
    // white before we can recover their colour. Compress their common peak
    // once, leaving the sky, portrait and opaque lettering untouched.
    let radiance, strength=0;
    let first=h,last=0;
    function setExposure(amount) {
        strength=amount;
        if(strength>0 && !radiance)radiance=new Float32Array(out.length);
    }
    // Roll off the channels separately at moderate intensities, then
    // blend towards a common scale before the high-density core whitens.
    function shoulder(input){
        if(input<139)return input;
        const excess=input-139;
        return 139+109*excess/(excess+109);
    }
    function resolve(){
        if(first>=last)return;
        const start=4*w*first,end=4*w*last;
        for(let i=start;i<end;i+=4){
            const r=radiance[i],g=radiance[i+1],b=radiance[i+2];
            const high=Math.max(r,g,b);
            if(high===0)continue;
            const base=Math.max(out[i],out[i+1],out[i+2]);
            const scale=clamp((shoulder(high+base)-base)/high);
            const hue=.48*strength;
            const film=.52*strength;
            const direct=1-strength+hue*scale;
            out[i]+=r*direct+film*Math.max(0,shoulder(out[i]+r)-out[i]);
            out[i+1]+=g*direct+film*Math.max(0,shoulder(out[i+1]+g)-out[i+1]);
            out[i+2]+=b*direct+film*Math.max(0,shoulder(out[i+2]+b)-out[i+2]);
        }
        radiance.fill(0,start,end);
        first=h;last=0;
    }
    // Subpixel circular splats for the heart. A few seeds carry a wider,
    // low-energy halo or a glint, using the same single upload as the sky.
    function orb(x,y,d,alpha,rgb,seed){
        if(alpha<=0)return;
        const cx=ox+x,cy=oy+y;
        const mist=seed<.09, glint=seed>.996;
        const r=d*(mist?2.52:glint?2.6:.86);
        const inv=1/(r*r);
        const x0=Math.max(0,Math.floor(cx-r)),x1=Math.min(w,Math.ceil(cx+r));
        const y0=Math.max(0,Math.floor(cy-r)),y1=Math.min(h,Math.ceil(cy+r));
        const intensity=alpha*(mist?.124:glint&&strength>0?1.48:1.32);
        const target=strength>0?radiance:out;
        if(strength>0){first=Math.min(first,y0);last=Math.max(last,y1);}
        for(let row=y0;row<y1;row++){
            const dy=row+.5-cy, yy=dy*dy;
            let p=4*(row*w+x0);
            for(let col=x0;col<x1;col++,p+=4){
                const dx=col+.5-cx, q=1-(dx*dx+yy)*inv;
                if(q<=0)continue;
                let power=intensity*q*q;
                if(glint){
                    const ray=Math.min(Math.abs(dx),Math.abs(dy));
                    power*=.22*q+1.56*Math.max(0,1-ray*.96);
                }
                target[p]+=rgb[0]*power;
                target[p+1]+=rgb[1]*power;
                target[p+2]+=rgb[2]*power;
            }
        }
    }
    return {dot,orb,setExposure,clear(){out.set(sky);},present(){resolve();context.putImageData(image,0,0);}};
}

// Each petal is a curved patch with an off-centre fold. Sample its rim more
// densely than its interior. This keeps curled edges visible without outlines.
function samplePetal(rand){
    const layer=Math.floor(5*Math.sqrt(rand()));
    const petals=3+layer;
    const u=rand()*2-1;
    const rim=rand()<.24;
    const v=rim?1-.035*rand():Math.sqrt(rand());
    const angle=tau*(Math.floor(rand()*petals)+u*(.49+.21*v))/petals+layer*2.39996+.37*v;
    const cap=Math.sqrt(1-u*u);
    const breadth=(.225+layer*.195)*(.56+.44*cap)*(1+.068*u+.035*Math.cos(9*u+layer));
    const radius=(.14+.80*v)*breadth;
    const lip=Math.max(0,(v-.77)/.23);
    const z=.071*layer-.24+(.77-layer*.059)*v-.19*lip*lip-.14*u*u+.095*u;
    return [Math.cos(angle)*radius,Math.sin(angle)*radius,z,layer,rim,v];
}

export function makeOpening(m,eco,palette){
    const count=eco?14500:24500,rand=randomStream(4637);
    const galaxy=new Float32Array(count*3),petals=new Float32Array(count*3);
    const size=new Float32Array(count),delay=new Float32Array(count);
    const tone=new Uint8Array(count),shade=new Uint8Array(count),layer=new Uint8Array(count);
    for(let i=0;i<count;i++){
        const k=i*3;
        // Differential winding and vertical scatter give the arms distinct depths.
        const r=rand()**.92;
        const diffuse=rand()<.24;
        const a=tau*(i%3)/3+Math.sqrt(r)*8.35+(rand()+rand()-1)*(diffuse?2.2:.26+.21*r);
        const spread=diffuse?.16:.036;
        galaxy[k]=Math.cos(a)*r+(rand()+rand()-1)*spread;
        galaxy[k+1]=Math.sin(a)*r+(rand()+rand()-1)*spread;
        galaxy[k+2]=(rand()+rand()+rand()-1.5)*(.026+.054*(1-r));
        tone[i]=r<.14||rand()<.043?4:Math.min(3,Math.floor((1-r)*3+rand()*1.16));
        const [x,y,z,l,rim,v]=samplePetal(rand,i);
        petals[k]=x;petals[k+1]=y;petals[k+2]=z;
        layer[i]=l;
        shade[i]=l<2&&rim?4:rim?3:v>.81||l===0?2:v>.5?1:0;
        delay[i]=rand();
        size[i]=.49+rand()**3*.75+(rim?.18:0);
    }
    const end=new Float32Array(count*2);
    // The projection settles before the heart takes over. Both use the exact
    // same endpoints, including the tilt, depth and camera perspective.
    const openness=new Float32Array(5);
    function project(t,out){
        const progress=smooth((t-1.46)/3.60);
        const turn=.58-.89*progress;
        const ct=Math.cos(turn),st=Math.sin(turn);
        const tilt=.95-.46*progress,cu=Math.cos(tilt),su=Math.sin(tilt);
        for(let l=0;l<5;l++)openness[l]=smooth((t-1.91-l*.16)/1.76);
        for(let i=0;i<count;i++){
            const k=i*3,j=i*2,b=openness[layer[i]];
            const r=.40+.60*b,x=(petals[k]*ct-petals[k+1]*st)*r;
            const y=(petals[k]*st+petals[k+1]*ct)*r;
            const z=petals[k+2]+(1-b)*(.29+.068*layer[i]);
            const depth=y*su+z*cu;
            const scale=m*.417/(1-.16*depth);
            out[j]=x*scale;
            out[j+1]=(y*cu-z*su+.084)*scale;
        }
    }
    project(5.06,end);
    const projection=new Float32Array(count*2);
    function draw(dot,t,stride){
        const zoom=smooth(t/2.45);
        const angle=-.35+t*.49,ca=Math.cos(angle),sa=Math.sin(angle);
        const transition=clamp((t-1.74)/1.36);
        const flower=t>=5.06?end:projection;
        if(t>1.74&&flower!==end)project(t,flower);
        const scale=m*(.355+.12*zoom),alpha=1-smooth((t-5.05)/.50);
        const point=m*(eco?.00388:.00312)*Math.sqrt(stride);
        for(let i=0;i<count;i+=stride){
            const k=i*3,j=i*2;
            const p=smooth((transition-.29*delay[i])/.71);
            let x=0,y=0;
            if(p<1){
                const u=galaxy[k]*ca-galaxy[k+1]*sa;
                const v=galaxy[k]*sa+galaxy[k+1]*ca;
                const d=scale/(1-.14*v);
                x=d*u;y=d*(v*.67+galaxy[k+2]-.30*u);
            }
            if(p>0){
                const arc=p*(1-p)*m*.63;
                x+=(flower[j]-x)*p+galaxy[k+1]*arc;
                y+=(flower[j+1]-y)*p-galaxy[k]*arc;
            }
            const inFlower=p>.16+.68*delay[i];
            const brightness=inFlower?.25+.115*shade[i]:.39+.061*tone[i];
            const twinkle=.92+.14*Math.sin(4.1*t+delay[i]*tau);
            const r=Math.max(.69,size[i]*point*twinkle);
            dot(x,y,r,alpha*brightness*twinkle,inFlower?palette.rose[shade[i]]:palette.galaxy[tone[i]]);
        }
    }
    return {draw,end};
}
