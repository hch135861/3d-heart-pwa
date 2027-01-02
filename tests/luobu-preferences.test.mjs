import assert from 'node:assert/strict';
import {DEFAULTS,THEMES,normalizeMessage,normalizePreferences,loadPreferences,savePreferences,effectiveReducedMotion,qualityProfile,STORAGE_KEY} from '../assets/luobu-preferences.v21.0.mjs';
assert.equal(Object.keys(THEMES).length,5);
assert.deepEqual(normalizePreferences(null),DEFAULTS);
assert.deepEqual(normalizePreferences({theme:'__proto__',motion:'full',quality:'bad',speed:9,hold:0,ambient:NaN,loop:'true'}),DEFAULTS);
assert.equal(normalizeMessage('  '),DEFAULTS.message);
assert.equal(normalizeMessage('  洛布\n辛苦啦  '),'洛布 辛苦啦');
assert.equal(Array.from(normalizeMessage('💗'.repeat(16))).length,12);
assert.ok(!normalizeMessage('A\u202eB').includes('\u202e'));
assert.equal(effectiveReducedMotion(DEFAULTS,true),true);
assert.equal(effectiveReducedMotion({...DEFAULTS,motion:'quiet'},false),true);
assert.equal(effectiveReducedMotion(DEFAULTS,false),false);
assert.deepEqual(qualityProfile('eco',true,3),{fps:30,cap:1,adaptive:false});
assert.deepEqual(qualityProfile('auto',true,3),{fps:60,cap:1.5,adaptive:true});
assert.deepEqual(qualityProfile('high',true,3),{fps:60,cap:2,adaptive:false});
assert.equal(qualityProfile('auto',false,0.75).cap,0.75);
const store=new Map(), storage={getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value)};
const prefs=normalizePreferences({...DEFAULTS,theme:'gold',message:'谢谢洛布',hold:7,loop:true});
assert.equal(savePreferences(storage,prefs),true);
assert.deepEqual(loadPreferences(storage),prefs);
store.set(STORAGE_KEY,'invalid json');assert.deepEqual(loadPreferences(storage),DEFAULTS);
const blocked={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
assert.deepEqual(loadPreferences(blocked),DEFAULTS);assert.equal(savePreferences(blocked,prefs),false);

assert.equal(DEFAULTS.sound,false);
assert.equal(DEFAULTS.comets,true);
assert.equal(DEFAULTS.optics,'glow');
for(const optics of ['clear','depth','glow'])assert.equal(normalizePreferences({optics}).optics,optics);
assert.equal(DEFAULTS.turn,'sway');
const spin=normalizePreferences({turn:'orbit',comets:false,rotate:true,theme:'gold'});
assert.equal(savePreferences(storage,spin),true);
assert.deepEqual(loadPreferences(storage),spin);
assert.equal(normalizePreferences({turn:'invalid'}).turn,'sway');
assert.equal(normalizePreferences({rotate:false}).rotate,false);
assert.equal(normalizePreferences({gesture:'ripple',choreography:'orbit',sound:true,volume:1,anniversary:'2024-02-29'}).anniversary,'2024-02-29');
assert.equal(normalizePreferences({anniversary:'2025-02-29',gesture:'invalid',sound:'true'}).anniversary,'');
assert.equal(normalizePreferences({sound:'true'}).sound,false);

assert.equal(DEFAULTS.meteors,false);
assert.equal(normalizePreferences({choreography:'journey',meteors:true}).choreography,'journey');
assert.equal(normalizePreferences({meteors:'true'}).meteors,false);

assert.equal(normalizePreferences({choreography:'portrait'}).choreography,'portrait');

assert.equal(normalizePreferences({}).portraitStyle,'stardust');
assert.equal(normalizePreferences({portraitHold:8,portraitStyle:'stardust'}).portraitHold,8);
assert.equal(normalizePreferences({portraitStyle:'invalid',portraitHold:999}).portraitStyle,'stardust');
assert.equal(normalizePreferences({portraitHold:999}).portraitHold,5);

assert.equal(normalizePreferences({}).portraitCrop,'full');
assert.equal(normalizePreferences({portraitCrop:'closeup'}).portraitCrop,'closeup');
assert.equal(normalizePreferences({portraitCrop:'invalid'}).portraitCrop,'full');

assert.equal(normalizePreferences({}).portraitPreset,'cutout');
for(const preset of ['rose','cutout','local'])assert.equal(normalizePreferences({portraitPreset:preset}).portraitPreset,preset);
assert.equal(normalizePreferences({portraitPreset:'unknown'}).portraitPreset,'cutout');

assert.equal(DEFAULTS.choreography,'portrait');
for(const preset of ['auto','rose']){
 store.set(STORAGE_KEY,JSON.stringify({choreography:'classic',portraitStyle:'faithful',portraitPreset:preset,theme:'gold',message:'谢谢洛布',portraitHold:12}));
 const migrated=loadPreferences(storage);
 assert.equal(migrated.choreography,'portrait');assert.equal(migrated.portraitStyle,'stardust');assert.equal(migrated.portraitPreset,'cutout');
 assert.equal(migrated.theme,'gold');assert.equal(migrated.message,'谢谢洛布');assert.equal(migrated.portraitHold,12);
 assert.equal(JSON.parse(store.get(STORAGE_KEY)).defaultsRevision,2);
 const chosen={...migrated,choreography:'classic',portraitStyle:'faithful',portraitPreset:'rose'};
 assert.equal(savePreferences(storage,chosen),true);assert.deepEqual(loadPreferences(storage),chosen);
}
store.set(STORAGE_KEY,JSON.stringify({portraitPreset:'local',choreography:'orbit',portraitStyle:'faithful'}));
assert.equal(loadPreferences(storage).portraitPreset,'local');assert.equal(loadPreferences(storage).choreography,'orbit');
console.log('PASS: transparent glowing portrait defaults, legacy migration and subsequent manual choices');

assert.equal(normalizePreferences({quality:'fluid'}).quality,'fluid');
assert.deepEqual(qualityProfile('fluid',true,3),{fps:120,cap:1.5,adaptive:true});
const {heartbeat}=await import('../assets/luobu-galaxy.v8.0.mjs');
assert.ok(heartbeat(.18)>heartbeat(.41)&&heartbeat(.41)>.58&&heartbeat(.85)<.001);
assert.ok(Math.abs(heartbeat(.18)-heartbeat(1.4))<1e-8);
const {createFrameClock}=await import('../assets/luobu-core.v7.7.mjs');
for(const hz of [60,120,240]){
 const clock=createFrameClock(120);
 let draws=0;
 for(let i=0;i<hz;i++)if(clock.tick(1000*i/hz))draws++;
 assert.equal(draws,Math.min(hz,120));
}
