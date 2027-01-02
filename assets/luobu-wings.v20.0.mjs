import {randomStream} from './luobu-stardust.v19.0.mjs';
const tau=Math.PI*2;
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const ivory=[255,241,195],violet=[151,129,242],blue=[81,175,255],warm=[255,166,104];

// Two pairs of curved wings share an articulated root. The leading edge
// lifts first. The trailing edge and the hindwings follow a little later.
export function createWings(m,eco,palette) {
    const rand=randomStream(76421);
    const count=eco?11000:18600;
    const data=new Float32Array(8*count);
    const colors=[];
    for(let i=0;i<count;i++){
        const side=rand()<.5?-1:1;
        let x,y,z,power,color,lag;
        const part=rand();
        if(part<.94){
            const upper=part<.58;
            const sectors=upper?8:7;
            const u=rand();
            const lip=rand()<.092;
            const r=lip?.982+.018*rand():Math.sqrt(rand());
            const vein=Math.cos(sectors*tau*u);
            const span=upper?.525+.475*Math.sin(Math.PI*(u**.74)):
                .50+.34*Math.sin(Math.PI*u)+.129*Math.exp(-(((u-.87)/.055)**2));
            const extent=r*span*(1-.019*vein);
            const a=upper?-1.27+1.41*u:.133+1.28*u;
            x=side*(.028+extent*Math.cos(a));
            y=extent*Math.sin(a)+(upper?-.017:.006);
            z=(1-r)*.104*Math.sin(Math.PI*u)+.024*vein*r;
            lag=u*.26+(upper?0:.32);
            const spotted=r>.78 && r<.89 && vein<-.50;
            color=lip||spotted?ivory:vein>.93?palette.text[1]:
                r>.91?violet:upper?(r>.50?palette.galaxy[0]:blue):palette.galaxy[3];
            power=lip?.54:spotted?.78:vein>.93?.67:r>.91?.12:(.245+.186*r);
        }else if(part<.985){
            y=rand()*.66-.28;
            x=(rand()-.5)*(.06-.10*y);
            z=.11;lag=0;power=.63;color=ivory;
        }else{
            const v=rand();
            x=side*(.02+.18*v*v);y=-.24-.26*v;z=.12;
            lag=0;power=.64;color=warm;
        }
        const k=i*8;
        data[k]=x;data[k+1]=y;data[k+2]=z;
        data[k+3]=Math.sin(lag);data[k+4]=Math.cos(lag);
        data[k+5]=power;data[k+6]=rand();data[k+7]=rand();
        colors.push(color);
    }
    function butterfly(orb,t,cx,cy,r,roll,stride,gain,small) {
        const flutter=t*5.13+.35*Math.cos(3.3*t), ca=Math.cos(flutter),sa=Math.sin(flutter);
        const cr=Math.cos(roll),sr=Math.sin(roll);
        const yaw=.36*Math.sin(2.12*t+.46),s=Math.sin(yaw),c=Math.cos(yaw);
        const size=m*(eco?.00391:.00308)*Math.sqrt(stride)*(small?.215:.97);
        for(let i=0;i<count;i+=stride){
            const k=i*8,seed=data[k+6];
            const amount=sa*data[k+4]-ca*data[k+3];
            const folded=.35+.56*amount;
            const x=data[k],u=x*Math.cos(folded),v=data[k+1];
            const z=data[k+2]+Math.abs(x)*Math.sin(folded);
            const width=u*c+z*s,depth=z*c-u*s;
            const perspective=r/(1-depth*.184);
            const dx=(width*cr-v*sr)*perspective;
            const dy=(width*sr+v*cr)*perspective;
            const drift=1-smooth(gain);
            const arc=drift*(data[k+7]-.5)*m;
            const power=(.80+.22*amount+.16*depth)*gain*data[k+5]*(small?.68:1);
            orb(cx+dx+arc*seed,cy+dy+arc*(seed-.5),size*(.74+.46*seed),power,colors[i],seed);
        }
    }
    return ({orb},time,stride)=>{
        if(time<11.13||time>17.06)return;
        const t=time-11.13;
        const gain=smooth(t/1.35)*(1-smooth((t-4.5)/1.43));
        const y=.163-.068*t+.034*Math.sin(t*3.16);
        const x=.083*Math.cos(t*1.43);
        for(let j=0;j<4;j++){
            const a=j*tau/4+t*.68, z=Math.sin(a);
            butterfly(orb,t+j*.73,m*(.41*Math.cos(a)+x*.30),m*(y+.30*z),m*(.062+.015*z),
                .63*Math.cos(a),stride*12,gain*.9,true);
        }
        butterfly(orb,t,m*x,m*y,m*.342,.18*Math.sin(t*2.7)-.07,stride,gain,false);
    };
}

export function createTwins(m,eco,palette) {
    const n=eco?11500:19200;
    const rand=randomStream(8517);
    const points=new Float32Array(6*n);
    const end=new Float32Array(n*2);
    for(let i=0;i<n;i++){
        const u=rand(), a=u*tau;
        const radius=.365*m*(.58+.43*rand()**.41)/16;
        end[i*2]=16*Math.sin(a)**3*radius;
        end[i*2+1]=-(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a)+2)*radius;
        const k=i*6,phi=rand()*tau;
        points[k]=u;
        points[k+1]=Math.cos(phi);
        points[k+2]=Math.sin(phi);
        points[k+3]=rand();
        points[k+4]=rand();
        points[k+5]=u>.5?1:-1;
    }
    function draw({orb},time,stride) {
        if(time<15.46||time>20.18)return;
        const t=time-15.46;
        const alpha=smooth(t/.86)*(1-smooth((t-4.19)/.53));
        const turn=1.47*t;
        const d=m*(eco?.0037:.00285)*Math.sqrt(stride);
        const c=Math.cos(turn),s=Math.sin(turn);
        for(let i=0;i<n;i+=stride){
            const k=i*6,sgn=points[k+5],seed=points[k+3];
            const v=points[k+4];
            const a=points[k+1],b=points[k+2];
            const q=a*c-b*s,r=b*c+a*s;
            const twist=sgn*(1-smooth((t-2.55)/1.4));
            const x=(.21+.19*q)*sgn, y=.183*r-.095*q*sgn;
            const z=.127*r*sgn+.051*q;
            const wobble=.007+.068*seed**3;
            const phase=points[k]*tau+turn;
            const px=(x*(.95+.54*z)+Math.sin(phase)*wobble)*m;
            const py=(y*(.94+.67*z)+Math.cos(phase)*wobble)*m;
            const mix=smooth((t-2.05-.47*seed)/1.58);
            const curl=(1-mix)*mix*twist*1.1;
            const u=px+(end[2*i]-px)*mix-py*curl;
            const w=py+(end[2*i+1]-py)*mix+px*curl;
            const color=v>.968?ivory:sgn>0?palette.galaxy[0]:palette.galaxy[3];
            const light=alpha*(.34+.19*q+.14*seed)*(1+1.74*z);
            orb(u,w,d*(.65+.51*v),light,color,seed);
        }
    }
    return {draw,end};
}
