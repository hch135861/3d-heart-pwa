import assert from 'node:assert/strict';
import {heartVolume,depthHull} from '../assets/luobu-volume.v21.0.mjs';
import {randomStream} from '../assets/luobu-stardust.v13.0.mjs';

const hull=depthHull();
assert.ok(hull.position.every(Number.isFinite));
assert.ok(hull.index.length%3===0 && hull.index.every(i=>i<hull.position.length/3));
assert.ok(hull.position.length/3<6000 && hull.index.length>30000);
const count=50000;
const data=heartVolume(count,randomStream(211));
const repeat=heartVolume(count,randomStream(211));
for(const [key,array] of Object.entries(data)){
    const channels=['position','normal','color','burstOffset'].includes(key)?3:1;
    assert.equal(array.length,count*channels);
    assert.ok(array.every(Number.isFinite),key);
    assert.ok(array.every((v,i)=>v===repeat[key][i]),key);
}
assert.throws(()=>heartVolume(0),RangeError);

let front=0,left=0,skin=0,top=0,tip=0,gap=0;
const depth=[[],[]];
for(let i=0;i<count;i++){
    const k=3*i,r=data.shell[i];
    const x=data.position[k]/r, y=(data.position[k+1]+2)/r-2, z=data.position[k+2]/r;
    const [nx,ny,nz]=data.normal.subarray(k,k+3);
    assert.ok(Math.abs(Math.hypot(nx,ny,nz)-1)<1e-5,'unit surface normal');
    assert.ok(z*nz>=0,'front and rear normals face outwards');
    assert.ok(Math.abs(x)<16.01 && y>=-17.01 && y<12.1 && Math.abs(z)<8.5);
    if(x<0)left++;
    if(z>0)front++;
    if(r>.97)skin++;
    if(y>9)top++;
    if(y<-15)tip++;
    if(y>8 && Math.abs(x)<.65)gap++;
    // A vertical slice through either lobe must have no thickness step
    // where the silhouette splits in two, the seam in the V16 sampler.
    if(Math.abs(Math.abs(x)-5)<1 && Math.abs(y-5)<.65)depth[Number(y>5)].push(Math.abs(z));
}
assert.ok(Math.abs(left-count/2)<180 && Math.abs(front-count/2)<180);
assert.ok(skin/count>.70 && skin/count<.78);
assert.ok(top>3500 && tip>300 && gap===0);
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
assert.ok(depth.every(row=>row.length>20));
assert.ok(Math.abs(median(depth[0])-median(depth[1]))<.5);
console.log('PASS: symmetric 3D shell, unit normals, hollow notch, continuous depth, repeatable samples');

const {BEAT_PERIOD,pulseAt,followAngle}=await import('../assets/luobu-motion.v21.0.mjs');
for(const d of [0,.3,.6,1]){
    assert.equal(pulseAt(0,d),pulseAt(BEAT_PERIOD,d));
    assert.ok(pulseAt(.23+.2*d,d)>.98);
    assert.ok(Math.abs(pulseAt(.51+.2*d,d)-.56)<.002);
    assert.ok(pulseAt(.10+.2*d,d)<0 && pulseAt(.76+.2*d,d)<0);
}
const initial=Math.PI-.01, target=-Math.PI+.1;
assert.ok(followAngle(initial,target,1/30)>initial);
const arrival=[];
for(const hz of [30,60,90,120]){
    let angle=0;
    for(let i=1;i<=hz*12;i++){
        const next=followAngle(angle,-.59*Math.sin(.49*i/hz),1/hz);
        assert.ok(Math.abs(next-angle)<=.56/hz+1e-10 && Math.abs(next)<.6);
        angle=next;
    }
    arrival.push(angle);
}
assert.ok(Math.max(...arrival)-Math.min(...arrival)<.005);
console.log('PASS: smooth double pulse, propagation delay, angular seam and 30–120 Hz camera motion');
