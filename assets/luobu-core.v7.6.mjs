// V7.6: deterministic, browser-independent particle and frame math.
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
                return {rawDt:interval,dt:Math.min(interval,0.05),timelineDt:Math.min(interval,0.5)};
            }
            budget+=(timestamp-previous)/1000; previous=timestamp;
            if(budget+tolerance<interval) return null;
            // Count each callback interval once; discard missed frame slots, never double-count.
            budget=Math.max(0,budget-Math.max(1,Math.floor((budget+tolerance)/interval))*interval);
            const rawDt=(timestamp-lastDraw)/1000; lastDraw=timestamp;
            // Advance the story independently of the physics step on slow GPUs.
            // Visibility/pause resets still discard inactive time; bound long stalls.
            return {rawDt,dt:Math.min(rawDt,0.05),timelineDt:Math.min(rawDt,0.5)};
        }
    };
}

// Scan the original analytic silhouette into horizontal intervals. Above the notch
// a row may contain two disjoint lobes; never fill the gap between them.
let heartRows=null;
export function heartSilhouetteRows(){
    if(heartRows)return heartRows;
    const polygon=Array.from({length:2048},(_,i)=>{
        const t=i*Math.PI/1024;
        return [16*Math.pow(Math.sin(t),3),13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t)];
    });
    const minY=Math.min(...polygon.map(p=>p[1])),maxY=Math.max(...polygon.map(p=>p[1]));
    const n=768,step=(maxY-minY)/n,rows=[];
    let total=0;
    for(let i=0;i<n;i++){
        const y=minY+(i+.5)*step,edges=[];
        for(let j=0;j<polygon.length;j++){
            const a=polygon[j],b=polygon[(j+1)%polygon.length];
            if((a[1]>y)!==(b[1]>y))edges.push(a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]));
        }
        edges.sort((a,b)=>a-b);
        for(let j=0;j+1<edges.length;j+=2){
            const left=edges[j],right=edges[j+1],width=right-left;
            if(width<=1e-6)continue;
            total+=width*step;rows.push({y,left,right,width,limit:total});
        }
    }
    heartRows={rows,step,total,minY,maxY};return heartRows;
}
export function createParticleData(count=COUNT,random=Math.random) {
    if(!Number.isSafeInteger(count)||count<1) throw new RangeError('Invalid particle count');
    const position=new Float32Array(count*3),burstOffset=new Float32Array(count*3),color=new Float32Array(count*3);
    const size=new Float32Array(count),seed=new Float32Array(count),delay=new Float32Array(count);
    const {rows,step,total}=heartSilhouetteRows();
    const top=[.10,.76,1],middle=[.60,.48,.97],bottom=[1,.36,.68];
    const smooth=v=>{v=clamp01(v);return v*v*(3-2*v);};
    // One quantile per equal projected area stratum: avoid tip and notch pile-up.
    let cursor=0;
    for(let i=0;i<count;i++){
        const threshold=(i+random())*total/count;
        while(cursor+1<rows.length&&rows[cursor].limit<=threshold)cursor++;
        const row=rows[cursor],u=random();
        const x=row.left+row.width*u,y=row.y+(random()-.5)*step*.96;
        const thickness=5.9*Math.sqrt(Math.min(1,row.width/19))*Math.sqrt(Math.max(0,1-(2*u-1)**2));
        const t=2*random()-1,z=thickness*t;
        const k=i*3;position[k]=x;position[k+1]=y;position[k+2]=z;
        const a=y>=-1?middle:bottom,b=y>=-1?top:middle;
        const mix=smooth(y>=-1?(y+1)/13:(y+17)/16),depth=.94+.11*Math.abs(t);
        const bright=(1.24+random()*.40)*depth;
        for(let c=0;c<3;c++)color[k+c]=(a[c]+(b[c]-a[c])*mix)*bright;
        const s=random();size[i]=.040+.048*s*s;
        seed[i]=random();delay[i]=random();
    }
    // Shuffle attributes together once, avoiding scanline-ordered morphs.
    for(let i=count-1;i>0;i--){
        const j=Math.floor(random()*(i+1));
        for(const array of [position,color])for(let c=0;c<3;c++){
            const a=i*3+c,b=j*3+c,t=array[a];array[a]=array[b];array[b]=t;
        }
        for(const array of [size,seed,delay]){const t=array[i];array[i]=array[j];array[j]=t;}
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
