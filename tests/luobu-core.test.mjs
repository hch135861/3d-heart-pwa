import assert from 'node:assert/strict';
import { COUNT, TEXT_FIXED_WORLD_WIDTH, createFrameClock, createParticleData, createTextPositions, heartScaleForViewport } from '../assets/luobu-core.v7.2.mjs';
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
