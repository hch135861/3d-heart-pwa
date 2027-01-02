import {normalizeDate} from './luobu-interaction.v7.7.mjs';
// Validated local settings, shared by the renderer, studio and tests.
export const DEFAULT_MESSAGE = '洛布辛苦啦';
export const THEMES = Object.freeze({
 classic:{name:'经典星光',top:[0.01,0.80,1],bottom:[1,0.42,0.72],text:[1,0.68,0.91],nebula:[0.30,0.15,0.70],star:[1,1,1]},
 aurora:{name:'极光之境',top:[0.18,1,0.78],bottom:[0.22,0.48,1],text:[0.60,1,0.88],nebula:[0.12,0.60,0.44],star:[0.60,1,0.95]},
 rose:{name:'玫瑰心动',top:[1,0.66,0.84],bottom:[1,0.12,0.36],text:[1,0.70,0.82],nebula:[0.72,0.12,0.36],star:[1,0.65,0.85]},
 gold:{name:'暖金晨曦',top:[1,0.88,0.43],bottom:[1,0.37,0.16],text:[1,0.84,0.55],nebula:[0.68,0.32,0.09],star:[1,0.84,0.52]},
 moon:{name:'月光银蓝',top:[0.75,0.92,1],bottom:[0.31,0.50,0.95],text:[0.78,0.91,1],nebula:[0.18,0.26,0.68],star:[0.75,0.86,1]}
});
export const DEFAULTS = Object.freeze({theme:'classic',message:DEFAULT_MESSAGE,motion:'system',quality:'auto',optics:'glow',speed:1,hold:2.2,ambient:1,stars:true,rotate:true,turn:'sway',comets:true,loop:false,haptics:true,gesture:'orbit',choreography:'portrait',sound:false,volume:0.6,anniversary:'',meteors:false,portraitStyle:'stardust',portraitHold:5,portraitCrop:'full',portraitPreset:'cutout'});
export const STORAGE_KEY = 'luobu.preferences.v1';
export function normalizeMessage(value){
 if(typeof value!=='string') return DEFAULT_MESSAGE;
 const clean=value.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').trim().replace(/\s+/g,' ');
 return Array.from(clean).slice(0,12).join('')||DEFAULT_MESSAGE;
}
export function normalizePreferences(raw){
 const o=raw&&typeof raw==='object'?raw:{};
 const pick=(v,opts,fallback)=>opts.includes(v)?v:fallback;
 const bool=(v,fallback)=>typeof v==='boolean'?v:fallback;
 return {theme:pick(o.theme,Object.keys(THEMES),DEFAULTS.theme),message:normalizeMessage(o.message),
 motion:pick(o.motion,['system','quiet'],DEFAULTS.motion),quality:pick(o.quality,['auto','eco','high','fluid'],DEFAULTS.quality),
 optics:pick(o.optics,['clear','depth','glow'],DEFAULTS.optics),
 speed:pick(o.speed,[0.75,1,1.25],DEFAULTS.speed),hold:pick(o.hold,[2.2,4,7],DEFAULTS.hold),
 ambient:pick(o.ambient,[0,0.5,1,1.5],DEFAULTS.ambient),stars:bool(o.stars,DEFAULTS.stars),
 rotate:bool(o.rotate,DEFAULTS.rotate),
 turn:pick(o.turn,['sway','orbit'],DEFAULTS.turn),comets:bool(o.comets,DEFAULTS.comets),loop:bool(o.loop,DEFAULTS.loop),haptics:bool(o.haptics,DEFAULTS.haptics),
 gesture:pick(o.gesture,['orbit','ripple'],DEFAULTS.gesture),choreography:pick(o.choreography,['classic','orbit','gentle','journey','portrait'],DEFAULTS.choreography),
 sound:bool(o.sound,DEFAULTS.sound),volume:pick(o.volume,[0.3,0.6,1],DEFAULTS.volume),anniversary:normalizeDate(o.anniversary),meteors:bool(o.meteors,DEFAULTS.meteors),
 portraitStyle:pick(o.portraitStyle,['faithful','stardust'],DEFAULTS.portraitStyle),portraitHold:pick(o.portraitHold,[5,8,12],DEFAULTS.portraitHold),portraitCrop:pick(o.portraitCrop,['full','closeup'],DEFAULTS.portraitCrop),portraitPreset:pick(o.portraitPreset,['auto','rose','cutout','local'],DEFAULTS.portraitPreset)};
}
// Apply the new release defaults once to legacy saved defaults. Keep the
// uploaded file, explicitly selected local source, and all unrelated options.
const DEFAULTS_REVISION=2;
export function loadPreferences(storage){
 try{
  const raw=JSON.parse(storage?.getItem(STORAGE_KEY)||'null');
  const next=normalizePreferences(raw);
  if(raw&&typeof raw==='object'&&!Array.isArray(raw)&&!(Number.isInteger(raw.defaultsRevision)&&raw.defaultsRevision>=DEFAULTS_REVISION)){
   if(raw.choreography==='classic')next.choreography=DEFAULTS.choreography;
   if(raw.portraitStyle==='faithful')next.portraitStyle=DEFAULTS.portraitStyle;
   if(raw.portraitPreset==='auto'||raw.portraitPreset==='rose')next.portraitPreset=DEFAULTS.portraitPreset;
   savePreferences(storage,next);
  }
  return next;
 }catch{return {...DEFAULTS};}
}
export function savePreferences(storage,prefs){
 try{if(!storage)return false;storage.setItem(STORAGE_KEY,JSON.stringify({...normalizePreferences(prefs),defaultsRevision:DEFAULTS_REVISION}));return true;}catch{return false;}
}
export function effectiveReducedMotion(prefs,systemReduced){return Boolean(systemReduced)||prefs.motion==='quiet';}
export function qualityProfile(quality,coarse,dpr=1){
 const cap=quality==='eco'?1:quality==='high'?2:quality==='fluid'?1.5:coarse?1.5:2;
 return {fps:quality==='eco'?30:quality==='fluid'?120:60,cap:Math.max(0.5,Math.min(cap,Number.isFinite(dpr)&&dpr>0?dpr:1)),adaptive:quality==='auto'||quality==='fluid'};
}
