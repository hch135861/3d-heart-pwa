import {heartVolume} from './luobu-volume.v17.0.mjs';
import {BEAT_PERIOD,pulseAt} from './luobu-motion.v18.0.mjs';
import {randomStream,tonesFor} from './luobu-stardust.v19.0.mjs';

const clamp=x=>Math.max(0,Math.min(1,x));
function ease(x){ x=clamp(x); return x*x*(3-2*x); }

// Linear-time polar ordering. Give each point a nearby angular destination
// so the outer petals peel towards the lobes instead of crossing the centre.
function polarOrder(points,scale) {
    const n=points.length/2;
    const keys=new Uint16Array(n), bins=new Uint32Array(96*16), order=new Uint32Array(n);
    for(let i=0;i<n;i++) {
        const x=points[2*i],y=points[2*i+1];
        const sector=Math.floor(96*(.5+Math.atan2(y,x)/(Math.PI*2)))%96;
        const ring=Math.min(15,Math.floor(Math.sqrt(x*x+y*y)*16/scale));
        const key=sector*16+ring;
        keys[i]=key;
        bins[key]++;
    }
    let offset=0;
    for(let k=0;k<bins.length;k++) {
        const total=bins[k];
        bins[k]=offset;
        offset+=total;
    }
    for(let i=0;i<n;i++) order[bins[keys[i]]++]=i;
    return order;
}

function match(heart,other,scale) {
    const rank=polarOrder(other,scale), pairs=new Float32Array(2*heart.length);
    for(let i=0;i<heart.length;i++) {
        const src=2*rank[Math.floor((i+.5)*rank.length/heart.length)], dest=2*heart[i];
        pairs[dest]=other[src];
        pairs[dest+1]=other[src+1];
    }
    return pairs;
}

export function particleHeart(m,eco,rose,plate,colors=tonesFor('classic').heart) {
    const count=eco?16000:m>=600?50000:28000;
    const {position,normal,shell,seed,size,delay}=heartVolume(count,randomStream(372));
    const home=new Float32Array(count*2),travel=new Uint8Array(count), pulse=new Float32Array(256);
    const skin=new Float32Array(count), diameter=new Float32Array(count);
    const tones=new Uint8Array(count), phaseX=new Float32Array(count),phaseY=new Float32Array(count);
    for(let i=0;i<count;i++){
        const k=i*3,x=position[k],y=position[k+1];
        home[2*i]=x;home[2*i+1]=-y-2;
        travel[i]=Math.round(255*clamp(.04*Math.hypot(x,y+2)+.007*(y+17)));
        skin[i]=.42+.58*ease((shell[i]-.84)/.146);
        diameter[i]=.63+size[i]*6;
        tones[i]=seed[i]>.989?6:Math.floor(5.99*clamp((y+17)/29+(delay[i]-.5)*.13));
        phaseX[i]=Math.cos(delay[i]*Math.PI*2);
        phaseY[i]=Math.sin(delay[i]*Math.PI*2);
    }
    const rank=polarOrder(home,16);
    const start=rose?match(rank,rose,m*.48):new Float32Array(count*2);
    let finish=new Float32Array(count*2);
    if(plate){
        const dest=new Float32Array(plate.points.length/3*2);
        for(let j=0;j<dest.length;j+=2){
            const k=3*j/2;
            dest[j]=plate.points[k]*plate.height*.93;
            dest[j+1]=-plate.points[k+1]*plate.height*.93;
        }
        finish=match(rank,dest,m*.48);
    }
    return (dot,t,fade,stride=1)=>{
        const phase=(t+BEAT_PERIOD-.84)%BEAT_PERIOD;
        const angle=.55*Math.sin((t-1.23)*1.87), pitch=.104*Math.sin((t-1.23)*3.15);
        const c=Math.cos(angle),s=Math.sin(angle),cp=Math.cos(pitch),sp=Math.sin(pitch);
        const st=Math.sin(t*2.8),ct=Math.cos(t*2.8);
        const density=m*.00475*Math.sqrt(16000*stride/count);
        for(let z=0;z<256;z++)pulse[z]=pulseAt(phase,z/255);
        const gathered=t>.83 && t<1.94;
        for(let i=0;i<count;i+=stride){
            const k=3*i,j=i*2;
            const enter=gathered?0:1-ease((t+.18-delay[i]*.16)/.67);
            const exit=gathered?0:ease((t-1.94-delay[i]*.22)/.66);
            const flight=enter+exit, body=1-flight;
            const impulse=pulse[travel[i]];
            const x=position[k]*(1+.043*impulse);
            const y=(position[k+1]+2)*(1+.050*impulse);
            const z=position[k+2]*(1+.096*impulse);
            const dz=z*c-x*s, depth=dz*cp+y*sp;
            const scale=m*.364/(16*(1-depth/76));
            const hx=(x*c+z*s)*scale, hy=(dz*sp-y*cp)*scale;
            const bend=(enter-exit)*body*(.90+.75*seed[i]);
            const px=hx*body+start[j]*enter+finish[j]*exit-hy*bend;
            const py=hy*body+start[j+1]*enter+finish[j+1]*exit+hx*bend;

            const nx=normal[k]*c+normal[k+2]*s, nz=normal[k+2]*c-normal[k]*s;
            const ny=normal[k+1]*cp-nz*sp, facing=nz*cp+normal[k+1]*sp;
            const key=Math.max(0,-.52*nx+.72*ny+.46*facing);
            const half=Math.max(0,-.42*nx+.56*ny+.71*facing);
            const h2=half*half,h4=h2*h2,h8=h4*h4,sheen=h8*h8*h2;
            const edge=1-Math.abs(facing),rim=edge*edge*edge;
            const twinkle=.5+.5*(st*phaseX[i]+ct*phaseY[i]);
            const lit=(.065+(.27+.66*key+.68*sheen)*ease((facing+.22)/.54)+.53*rim)
                *(.36+.71*clamp((depth+7)/14))*skin[i]
                *(.78+.23*twinkle)*(1+.42*impulse);
            const power=fade*clamp(lit*body+.41*flight);
            const radius=Math.max(.8,Math.min(m*.0098,density*(diameter[i]+.19*twinkle)*(1+.15*depth/12)));
            dot(px,py,radius,power,colors[tones[i]],seed[i]);
        }
    };
}
