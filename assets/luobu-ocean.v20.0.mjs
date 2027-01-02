// Moonlit Tides. The waves, crescent and jellyfish are all individual samples.
// Positions are expressed in units of the shorter edge about the film origin.
import {randomStream} from './luobu-stardust.v19.0.mjs';

const pi=Math.PI,tau=pi*2;
const pearl=[236,249,255], gold=[255,221,154], silver=[160,218,255];
const ice=[84,190,251], deep=[64,95,194], indigo=[98,111,240];
const ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};

export function createSea(w,h,eco,palette) {
    const m=Math.min(w,h), horizon=Math.min(.21,.105*h/m);
    const random=randomStream(11901);
    const moonCount=eco?5700:9500;
    const moon=new Float32Array(moonCount*4);
    for(let i=0;i<moonCount;i++){
        const k=i*4;
        const a=random()*tau, r=random()<.17?1-random()*.023:Math.sqrt(random());
        const x=r*Math.cos(a), y=r*Math.sin(a), z=Math.sqrt(1-r*r);
        moon[k]=x;moon[k+1]=y;
        moon[k+2]=Math.max(0,-.88*x+.46*y-.25*z);
        moon[k+3]=random();
    }
    const count=Math.floor((eco?8600:14900)*Math.min(1.5,w/m));
    const waves=new Float32Array(count*3);
    for(let i=0;i<count;i++){
        waves[3*i]=(random()-.5)*w/m*1.06;
        waves[3*i+1]=random();
        waves[3*i+2]=random();
    }
    return ({dot,orb},time,stride)=>{
        const dotScale=m*(eco?.00365:.00298)*Math.sqrt(stride);
        const rise=ease(time/3.3), recede=ease((time-3.1)/4.2);
        const opacity=(1-.68*recede)*(1-ease((time-10.8)/2.5));
        const mx=-.055-.223*recede, my=horizon-.281*rise-.122*recede;
        const radius=.198-.127*recede;
        const altitude=Math.sin(.67*time)*.008;
        if(opacity>0){
            // The day/night terminator comes from the Z coordinate of a sphere.
            for(let i=0;i<moonCount;i+=stride){
                const k=i*4,s=moon[k+3];
                const flicker=.9+.1*Math.cos(time*2+s*47);
                const y=my+moon[k+1]*radius+altitude;
                if(y>=horizon)continue;
                const power=.028+moon[k+2]*.93;
                const haze=s<.05;
                orb((mx+moon[k]*radius)*m,y*m,dotScale*(.68+.48*s),
                    power*opacity*flicker*(haze?1.8:1),moon[k+2]>.24?gold:silver,s);
            }
        }
        const sea=(1-.27*recede)*(1-ease((time-10.7)/2.6));
        if(sea===0)return;
        const fall=.52*h/m-horizon;
        for(let i=0;i<count;i+=stride){
            const x=waves[3*i], seed=waves[3*i+2];
            // The horizontal spacing grows towards the camera. A point
            // crossing the near plane fades before it returns to the horizon.
            const depth=(waves[3*i+1]+time*.059)%1;
            const z=depth*depth;
            const a=x*11+depth*26-time*2.5;
            const wave=Math.sin(a)+.54*Math.sin(18*x-43*depth+time*1.51);
            const y=horizon+fall*z+(.0044+.044*z)*wave;
            const sx=x+.012*z*Math.sin(11*depth-time*1.4);
            const stripe=Math.abs(sx-mx+.018*wave)/(.041+.183*z);
            const reflection=Math.max(0,1-stripe)*(.45+.55*Math.cos(a));
            const shine=Math.max(0,.5+.5*Math.sin(seed*60+time*2.5));
            const light=sea*(.115+.27*shine+.54*reflection+reflection*shine+.28*wave*wave/2.38)
                        *(1-ease((depth-.92)/.08))*(.45+.55*seed);
            const d=dotScale*(.55+z*.94+.47*reflection);
            const color=reflection>.4?gold:reflection>.1?pearl:wave>.43?ice:wave<-.95?palette.galaxy[2]:deep;
            dot(sx*m,y*m,Math.max(.68,d),light,color);
        }
    };
}

export function createLanterns(m,eco,palette) {
    const random=randomStream(9412);
    const count=eco?2700:4700;
    const veil=new Float32Array(count*4);
    for(let i=0;i<count;i++){
        const k=i*4,angle=tau*random();
        const a=(random()<.22?.95+.05*random():Math.sqrt(random()))*1.68;
        veil[k]=Math.sin(a)*Math.cos(angle);
        veil[k+1]=Math.sin(a)*Math.sin(angle);
        veil[k+2]=Math.cos(a);
        veil[k+3]=Math.sin(12*angle);
    }
    const colors=[palette.galaxy[0],palette.text[0],indigo];
    function bell(dot,orb,x,y,r,t,gain,stride,id) {
        const beat=Math.sin(t*3.32+id*1.64);
        const kx=1+.16*beat, ky=.93-.1*beat;
        const rot=.23*Math.sin(t*1.1+id*1.49)-.08;
        const c=Math.cos(rot),s=Math.sin(rot),tone=colors[id%3];
        const size=(eco?.0037:.0030)*m*Math.sqrt(stride)*(.60+.37*r/(m*.134));
        for(let i=0;i<count;i+=stride){
            const k=i*4,lat=veil[k+2],nz=veil[k+1],ridge=veil[k+3];
            const u=veil[k]*kx, v=-lat*ky*.86+.26*nz+ridge*.056*(1-lat);
            const edge=Math.max(0,1-Math.abs(lat)*5);
            const depth=1+.12*nz;
            const light=gain*(.23+.31*edge+.24*Math.max(0,ridge)**6)*(.68+.42*nz);
            orb(x+r*(u*c-v*s)*depth,y+r*(u*s+v*c)*depth,size,light,
                edge>.7?pearl:tone,(i*13%83)/83);
        }
        // Phase lag increases along each filament. The roots stay on the bell.
        const strands=eco?23:32;
        for(let i=0;i<strands;i++){
            const a=i*2.399963, span=.68+1.42*(.5+.5*Math.sin(i*1.947));
            const start=Math.sin(a)*.78;
            const z=Math.cos(a),swim=t*2.39+i*.37;
            const shade=i%5===0?pearl:tone;
            for(let j=0;j<74;j+=stride){
                const v=j/74;
                const tx=start*kx*(1-v*.78)+.13*Math.sin(v*9+swim)*v+.32*Math.sin(2*v-t*1.4)*v;
                const ty=span*v+.24*z+.06*Math.sin(swim-v*4)*v;
                const light=gain*(1-v)*(.41+.13*z)*(.86+.31*Math.cos(v*14-3*t));
                dot(x+r*(tx*c-ty*s),y+r*(tx*s+ty*c),size*.81,light,shade);
            }
        }
    }
    return ({dot,orb},time,stride)=>{
        const u=time-3.2;
        if(u<0||u>5.7)return;
        const gain=ease(u/1.15)*(1-ease((u-3.8)/1.9));
        const y=.40-.219*u+.023*Math.cos(3.32*u);
        bell(dot,orb,m*(-.305+.04*Math.sin(u*1.23)),m*(y+.178),m*.067,u,gain*.77,stride,1);
        bell(dot,orb,m*(.302+.036*Math.sin(u)),m*(y+.10),m*.075,u,gain*.87,stride,2);
        bell(dot,orb,m*.068*Math.cos(u*1.3),m*(y+.076),m*.144,u,gain,stride,0);
    };
}
