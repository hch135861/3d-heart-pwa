// Original synthesized chimes. No external media or autoplay on load.
const SCORE=Object.freeze({
 out:[[261.63,0,.48],[392,0.07,.52],[523.25,.14,.58]],
 textHold:[[329.63,0,.55],[440,.12,.62],[659.25,.24,.72]],
 idle:[[392,0,.35],[523.25,.13,.55]],
 preview:[[261.63,0,.45],[329.63,.12,.45],[523.25,.24,.65]]
});
export function cueNotes(name){return (Object.hasOwn(SCORE,name)?SCORE[name]:[]).map(n=>n.slice());}
export function createSoundEngine(factory=()=>{const C=globalThis.AudioContext||globalThis.webkitAudioContext;return C?new C():null;}){
 let ctx=null,enabled=false,epoch=0;const live=new Set();
 function stop(){epoch++;for(const voice of live){try{voice.stop();}catch{}}live.clear();}
 async function unlock(){
  if(!enabled)return false;const token=epoch;
  try{if(!ctx)ctx=factory();if(!ctx)return false;if(ctx.state!=='running')await ctx.resume();return enabled&&token===epoch&&ctx.state==='running';}catch{return false;}
 }
 function cue(name,volume=0.6){
  if(!enabled||!ctx||ctx.state!=='running')return false;
  const notes=cueNotes(name);if(!notes.length)return false;
  const gain=Math.max(0,Math.min(1,Number.isFinite(volume)?volume:.6));if(gain===0)return true;
  try{
   const start=ctx.currentTime+.02;
   for(const [hz,offset,length] of notes){
    const osc=ctx.createOscillator(),env=ctx.createGain(),at=start+offset;
    osc.type='sine';osc.frequency.setValueAtTime(hz,at);
    env.gain.setValueAtTime(.0001,at);env.gain.exponentialRampToValueAtTime(Math.max(.0002,gain*.075),at+.035);
    env.gain.exponentialRampToValueAtTime(.0001,at+length);
    osc.connect(env);env.connect(ctx.destination);live.add(osc);
    osc.onended=()=>{live.delete(osc);try{osc.disconnect();env.disconnect();}catch{}};
    osc.start(at);osc.stop(at+length+.02);
   }
   return true;
  }catch{stop();return false;}
 }
 return {setEnabled(on){enabled=Boolean(on);if(!enabled)stop();},unlock,cue,stop};
}
