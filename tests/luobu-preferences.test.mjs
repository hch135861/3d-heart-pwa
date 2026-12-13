import assert from 'node:assert/strict';
import {DEFAULTS,THEMES,normalizeMessage,normalizePreferences,loadPreferences,savePreferences,effectiveReducedMotion,qualityProfile,STORAGE_KEY} from '../assets/luobu-preferences.v7.5.mjs';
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
assert.equal(normalizePreferences({gesture:'ripple',choreography:'orbit',sound:true,volume:1,anniversary:'2024-02-29'}).anniversary,'2024-02-29');
assert.equal(normalizePreferences({anniversary:'2025-02-29',gesture:'invalid',sound:'true'}).anniversary,'');
assert.equal(normalizePreferences({sound:'true'}).sound,false);

assert.equal(DEFAULTS.meteors,false);
assert.equal(normalizePreferences({choreography:'journey',meteors:true}).choreography,'journey');
assert.equal(normalizePreferences({meteors:'true'}).meteors,false);

assert.equal(normalizePreferences({choreography:'portrait'}).choreography,'portrait');

assert.equal(normalizePreferences({}).portraitStyle,'faithful');
assert.equal(normalizePreferences({portraitHold:8,portraitStyle:'stardust'}).portraitHold,8);
assert.equal(normalizePreferences({portraitStyle:'invalid',portraitHold:999}).portraitStyle,'faithful');
assert.equal(normalizePreferences({portraitHold:999}).portraitHold,5);

assert.equal(normalizePreferences({}).portraitCrop,'full');
assert.equal(normalizePreferences({portraitCrop:'closeup'}).portraitCrop,'closeup');
assert.equal(normalizePreferences({portraitCrop:'invalid'}).portraitCrop,'full');

assert.equal(normalizePreferences({}).portraitPreset,'auto');
for(const preset of ['rose','cutout','local'])assert.equal(normalizePreferences({portraitPreset:preset}).portraitPreset,preset);
assert.equal(normalizePreferences({portraitPreset:'unknown'}).portraitPreset,'auto');
