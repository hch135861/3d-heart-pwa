import assert from 'node:assert/strict';
import { COUNT, TEXT_FIXED_WORLD_WIDTH, createFrameClock, heartSilhouetteRows, createParticleData, createTextPositions, heartScaleForViewport } from '../assets/luobu-core.v7.6.mjs';
const seeded = () => { let x=12345; return () => { x=(Math.imul(1664525,x)+1013904223)>>>0; return x/4294967296; }; };
for (const hz of [60,90,120,144,240]) {
    const clock = createFrameClock(); let draws=0,time=0;
    for(let i=0;i<=hz*10;i++){const f=clock.tick(i*1000/hz);if(f){draws++;time+=f.rawDt;}}
    assert.ok(Math.abs(draws-601)<=1,`${hz} Hz: ${draws} draws`);
    assert.ok(Math.abs(time-10-1/60)<0.025);
    clock.reset(); assert.equal(clock.tick(999999).rawDt,1/60);
}
const gap=createFrameClock(); gap.tick(0); assert.equal(gap.tick(10000).dt,0.05);
assert.equal(gap.tick(10001),null);
const particles=createParticleData(COUNT,seeded()), repeat=createParticleData(COUNT,seeded());
for(const [key,array] of Object.entries(particles)){
    assert.equal(array.length,['position','burstOffset','color'].includes(key)?COUNT*3:COUNT);
    assert.ok(array.every(Number.isFinite));
    assert.deepEqual(array,repeat[key]);
}
assert.throws(()=>createParticleData(0),RangeError);
assert.throws(()=>createTextPositions([],1220,300),RangeError);
const text=createTextPositions([[0,0],[1220,300]],1220,300,2,()=>0.5);
assert.ok(Math.abs(text.halfWidth-TEXT_FIXED_WORLD_WIDTH/2)<1e-6);
assert.ok(heartScaleForViewport(390,844,50,12)<heartScaleForViewport(1280,800,50,12));
assert.ok(Number.isFinite(heartScaleForViewport(0,0,50,12)));
console.log('PASS: 60–240 Hz frame budgets, gap/resume, 50k deterministic particles, fixed text width, responsive scale');

const shape=heartSilhouetteRows();
let left=0,flat=0,outside=0,upperLeft=0,upperRight=0;
for(let i=0;i<COUNT;i++){
    const [x,y,z]=particles.position.subarray(i*3,i*3+3);
    if(x<0)left++;
    if(Math.abs(z)<1e-7)flat++;
    if(Math.abs(z)>5.901)outside++;
    if(y>8&&x<-2&&Math.abs(z)>1)upperLeft++;
    if(y>8&&x>2&&Math.abs(z)>1)upperRight++;
}
assert.ok(Math.abs(left-COUNT/2)<400);
assert.ok(flat<10&&outside===0&&upperLeft>100&&upperRight>100);
for(const y0 of [-16,-8,0,6]){
    const y1=y0+3;
    const expected=shape.rows.filter(r=>r.y>=y0&&r.y<y1).reduce((a,r)=>a+r.width*shape.step,0)/shape.total*COUNT;
    let actual=0;for(let i=1;i<particles.position.length;i+=3)if(particles.position[i]>=y0&&particles.position[i]<y1)actual++;
    assert.ok(Math.abs(actual-expected)<Math.max(35,expected*.025),`projected-area quota ${y0}: ${actual} vs ${expected}`);
}

// A slow render must not stretch an eight-second portrait hold into a minute.
const slowClock=createFrameClock(60);
let motionTime=0,storyTime=0;
for(let i=0;i<=40;i++){const f=slowClock.tick(i*200);if(f){motionTime+=f.dt;storyTime+=f.timelineDt;}}
assert.ok(Math.abs(storyTime-8-1/60)<1e-8);
assert.ok(motionTime<2.1);
slowClock.reset();assert.equal(slowClock.tick(100000).timelineDt,1/60);
const stall=slowClock.tick(110000);assert.equal(stall.timelineDt,.5);assert.equal(stall.dt,.05);
console.log('PASS: low-FPS story timing, bounded stalls, and pause/resume');
