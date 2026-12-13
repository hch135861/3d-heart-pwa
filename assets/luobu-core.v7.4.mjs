// V7.4: deterministic, browser-independent particle and frame math.
export const COUNT = 50000;
export const LOVE_TEXT = '洛布辛苦啦';
export const TEXT_FIXED_WORLD_WIDTH = 7.44;
export function clamp01(v) { return Math.max(0,Math.min(1,v)); }

export function heartScaleForViewport(width,height,fov,distance) {
    width=Math.max(1,width); height=Math.max(1,height);
    const visibleHeight=2*Math.tan(fov*Math.PI/360)*distance;
    const heightFill=Math.min(0.72,Math.max(0.35,(height-150)/height));
    return Math.max(0.01,Math.min(visibleHeight*(width/height)*0.90/32,visibleHeight*heightFill/34));
}

export function createFrameClock(fps=60) {
    if (!Number.isFinite(fps)||fps<=0) throw new RangeError('fps must be positive');
    const interval=1/fps, tolerance=0.0001;
    let previous=null, lastDraw=null, budget=0;
    return {
        reset(){previous=null;lastDraw=null;budget=0;},
        tick(timestamp){
            if(!Number.isFinite(timestamp)) return null;
            if(previous===null || timestamp<previous){
                previous=lastDraw=timestamp; budget=0;
                return {rawDt:interval,dt:Math.min(interval,0.05)};
            }
            budget+=(timestamp-previous)/1000; previous=timestamp;
            if(budget+tolerance<interval) return null;
            // Count each callback interval once; discard missed frame slots, never double-count.
            budget=Math.max(0,budget-Math.max(1,Math.floor((budget+tolerance)/interval))*interval);
            const rawDt=(timestamp-lastDraw)/1000; lastDraw=timestamp;
            return {rawDt,dt:Math.min(rawDt,0.05)};
        }
    };
}

export function createParticleData(count=COUNT,random=Math.random) {
    if(!Number.isSafeInteger(count)||count<1) throw new RangeError('Invalid particle count');
    const position=new Float32Array(count*3),burstOffset=new Float32Array(count*3),color=new Float32Array(count*3);
    const size=new Float32Array(count),seed=new Float32Array(count),delay=new Float32Array(count);
    const C1=[0.01,0.80,1.0],C2=[0.72,0.58,0.96],C3=[1.0,0.44,0.81],C4=[1.0,0.42,0.62];
    for(let i=0;i<count;){
        const th=random()*Math.PI*2,ph=random()*Math.PI;
        const x=16*Math.pow(Math.sin(ph),3)*Math.cos(th),y=13*Math.cos(ph)-5*Math.cos(2*ph)-2*Math.cos(3*ph)-Math.cos(4*ph);
        if(y>9.5&&y>0.55*x*x+10.8) continue;
        const d=Math.hypot(x,y)/15,z=(random()-0.5)*Math.sqrt(Math.max(0,1-d*d))*12;
        const k=i*3;position[k]=x;position[k+1]=y;position[k+2]=z*0.9;
        const t=Math.min(1,Math.abs(y)/7),a=y>0?C1:C3,b=y>0?C2:C4,m=t*(y>0?0.65:0.75),br=1.35+random()*0.55;
        for(let c=0;c<3;c++) color[k+c]=(a[c]+(b[c]-a[c])*m)*br;
        size[i]=0.035+random()*0.045+(Math.abs(z)<2.5?0.015:0)+(Math.abs(z)<0.5?0.01:0);
        seed[i]=random();delay[i]=random();i++;
    }
    for(let i=0;i<count;i++){
        const k=i*3,x=position[k],y=position[k+1],z=position[k+2],len=Math.hypot(x,y,z)||1;
        const dx=x/len+(random()-0.5)*0.86,dy=y/len+(random()-0.42)*0.88,dz=z/len+(random()-0.5)*1.18;
        const norm=Math.hypot(dx,dy,dz)||1,power=4.6+random()*8.2;
        burstOffset[k]=dx/norm*power;burstOffset[k+1]=dy/norm*power+random()*1.35;burstOffset[k+2]=dz/norm*power;
    }
    return {position,burstOffset,color,size,seed,delay};
}

export function createTextPositions(points,width,height,count=COUNT,random=Math.random) {
    if(!points.length||width<=0||height<=0||!Number.isSafeInteger(count)||count<1)throw new RangeError('Invalid text target');
    const order=points.slice();
    for(let i=order.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
    const positions=new Float32Array(count*3),scale=TEXT_FIXED_WORLD_WIDTH/width;
    let halfWidth=0;
    for(let i=0;i<count;i++){
        const [x,y]=order[i%order.length],k=i*3;
        positions[k]=(x-width/2)*scale+(random()-0.5)*0.052;
        positions[k+1]=(height/2-y)*scale+(random()-0.5)*0.052;
        positions[k+2]=(random()-0.5)*0.62;
        halfWidth=Math.max(halfWidth,Math.abs(positions[k]));
    }
    return {positions,halfWidth};
}
