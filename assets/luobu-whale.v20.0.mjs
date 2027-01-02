import {randomStream} from './luobu-stardust.v19.0.mjs';
const tau=2*Math.PI, smooth=x=>{ x=Math.max(0,Math.min(1,x));return x*x*(3-2*x); };
const blue=[67,153,243], shadow=[58,89,161], ivory=[234,239,255], cyan=[107,226,255];

// The local spine runs from the rostrum to a pair of horizontal flukes.
// A delayed swimming stroke bends the spine, fin roots and tail together.
export function createWhale(m,eco,palette) {
    const rand=randomStream(1978);
    const n=eco?14000:24700;
    const data=new Float32Array(n*8), colors=[];
    for(let i=0;i<n;i++){
        const part=rand();
        const v=rand(), u=rand(), sign=rand()<.5?-1:1;
        let x,y,z,light,shade,fin=0;
        if(part<.71){
            const s=.5-.5*Math.cos(u*Math.PI);
            const radius=.133*Math.sqrt(Math.min(1,1-((Math.min(s,.23)-.23)/.23)**2))
                *(1-.88*smooth((s-.26)/.72));
            const a=tau*v, radial=Math.cos(a), near=Math.sin(a);
            x=.458-.828*s;
            y=radial*radius;
            z=near*radius*.81;
            const belly=radial>.18+.27*s;
            const ridge=Math.max(0,Math.cos(a*30+s*1.82))**6;
            const jaw=Math.abs(radial-(.08+.13*Math.cos(s*10)))<.046 && s<.30;
            const eye=((s-.239)/.016)**2+((radial-.15)/.105)**2;
            shade=belly?(ridge>.4?ivory:palette.galaxy[0]):radial<-.6?cyan:blue;
            light=(.205+.20*Math.abs(radial)+.22*Math.max(0,-radial))*(near<0?.14:1);
            if(belly) light+=(.14+.46*ridge)*Math.max(0,near);
            if(jaw){shade=ivory;light=.72;}
            if(eye<1)light=eye<.16?1:0;
            if(eye<.16)shade=ivory;
        }else if(part<.865){
            // Long swept pectoral fins with a scalloped leading edge.
            const width=.055*Math.sin(Math.PI*(.14+.86*u))**.69;
            x=.196-.259*u+(v-.5)*width*(1+.11*Math.cos(37*u));
            y=.048+.218*u-.078*u*u+.038*Math.sin(3.7*u);
            z=sign*(.082+.149*u);
            fin=u;
            shade=v>.74?ivory:palette.galaxy[0];
            light=(sign>0?.52:.22)*(.5+Math.abs(v-.5));
        }else if(part<.975){
            const width=(.072+.045*Math.sin(Math.PI*u))*(1-u*u);
            x=-.337-.132*u*u-.016*Math.sin(Math.PI*u)-v*width;
            y=-.04*u+.036*u*u+.017*Math.cos(v*Math.PI);
            z=sign*u*.19;
            shade=v>.83?ivory:cyan;
            light=.4+.39*Math.abs(v-.5);
        }else{
            x=-.008-.12*u;
            y=-.078-.068*(1-v)*Math.sin(Math.PI*u);
            z=.014*(rand()-.5);
            light=.28;shade=blue;
        }
        const k=8*i;
        data[k]=x;data[k+1]=y;data[k+2]=z;
        data[k+3]=light;data[k+4]=rand();data[k+5]=fin;
        const along=(.458-x)*1.14;
        const flex=along*along;
        data[k+6]=Math.sin(along*4.3)*flex;data[k+7]=Math.cos(along*4.3)*flex;
        colors.push(shade);
    }
    const spray=Array.from({length:1800},()=>[rand(),rand(),rand(),rand()]);
    return ({orb,dot},time,stride)=>{
        const age=time-7.35;
        if(age<0||age>5.6)return;
        const p=age/5.2;
        const lift=Math.sin(Math.PI*p);
        const gain=smooth(age/.98)*(1-smooth((age-4.17)/1.33));
        const tilt=-.98+.99*p+.81*p*p, roll=.55+.24*Math.cos(4*p);
        const ct=Math.cos(tilt),st=Math.sin(tilt),cr=Math.cos(roll),sr=Math.sin(roll);
        const yaw=.32*Math.cos(Math.PI*p+.15),sy=Math.sin(yaw),cy=Math.cos(yaw);
        const cx=-.41+.87*p, base=.39-.472*lift;
        const beat=age*2.49, c=Math.cos(beat),s=Math.sin(beat);
        const scale=m*(eco?.00338:.00267)*Math.sqrt(stride);
        for(let i=0;i<n;i+=stride){
            const k=i*8,x=data[k],seed=data[k+4];
            const y=data[k+1]+.116*(c*data[k+6]-s*data[k+7])+.078*x*x-.028*Math.cos(x*6)
                +data[k+5]*.061*Math.sin(beat*.68);
            const z=data[k+2],py=y*cr+z*sr,pz=z*cr-y*sr;
            const dx=x*cy+pz*sy,dz=pz*cy-x*sy;
            const perspective=.86/(1-.54*dz);
            const u=cx+(dx*ct-py*st)*perspective;
            const v=base+(dx*st+py*ct)*perspective;
            const alpha=gain*data[k+3]*(.92+.33*seed)*(1-.89*smooth((v-.125)/.07));
            if(alpha<.015)continue;
            orb(m*u,m*v,scale*(.73+.45*seed),alpha,colors[i],seed);
        }
        // Ballistic spray leaves the surface at the two crossings.
        for(let i=0;i<spray.length;i+=stride){
            const [a,b,v,salt]=spray[i];
            const t=age-(a<.5?.55:2.58)-v*1.4;
            if(t<0||t>1.62)continue;
            const x=(a<.5?-.25:.28)+(b-.5)*(.28+.57*t);
            const y=.174-(.26+.64*salt)*t+.61*t*t;
            if(y>.225)continue;
            const light=smooth(t*7)*(1-smooth(t/1.62))*.72;
            dot(x*m,y*m,scale*(.76+v*.52),light,salt>.55?ivory:shadow);
        }
    };
}
