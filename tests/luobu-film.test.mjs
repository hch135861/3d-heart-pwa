import assert from 'node:assert/strict';
import {filmSize,chooseFilmMime,filmExtension,createFilmRecorder} from '../assets/luobu-film.v20.0.mjs';
import {starPoint,CHOREOGRAPHIES} from '../assets/luobu-interaction.v7.7.mjs';
assert.deepEqual(filmSize(1080,1920),{width:606,height:1080});
assert.deepEqual(filmSize(1920,1080),{width:1080,height:606});
assert.deepEqual(filmSize(390,844),{width:390,height:844});
assert.throws(()=>filmSize(0,1),RangeError);
assert.equal(chooseFilmMime({isTypeSupported:x=>x==='video/webm;codecs=vp8'}),'video/webm;codecs=vp8');
assert.equal(chooseFilmMime({isTypeSupported:x=>x==='video/mp4'}),'video/mp4');
assert.equal(chooseFilmMime(null),'');
assert.equal(filmExtension('video/mp4;codecs=avc1'),'mp4');
assert.equal(filmExtension('video/webm'),'webm');
assert.equal(CHOREOGRAPHIES.journey,3);
assert.ok(Math.abs(starPoint(0,0,1)[1]-1)<1e-8);
for(let i=0;i<10;i++)for(let j=0;j<=10;j++){const [x,y]=starPoint(i,j/10,0.7);assert.ok(Math.hypot(x,y)<=1);}
assert.ok(starPoint(0,.5,0).every(v=>v===0));
let stops=0,draws=0,lastRecorder=null,result=null,status='';
const makeCanvas=()=>({width:0,height:0,captureStream:()=>({getTracks:()=>[{stop(){stops++;}}]}),getContext:()=>({fillRect(){},drawImage(){draws++;}})});
class MockRecorder{
 static isTypeSupported(t){return t==='video/webm';}
 constructor(_stream,options){this.mimeType=options.mimeType;this.state='inactive';lastRecorder=this;}
 start(){this.state='recording';}
 stop(){this.state='inactive';this.ondataavailable({data:new Blob(['video'],{type:this.mimeType})});this.onstop();}
}
const source={width:390,height:844};
const rec=createFilmRecorder({env:{MediaRecorder:MockRecorder},createCanvas:makeCanvas,onStatus:s=>status=s,onResult:(b,e)=>result={b,e}});
assert.equal(rec.start(source,0),true);assert.equal(status,'recording');assert.equal(rec.start(source,0),false);
rec.frame(source,5);rec.frame(source,34);assert.equal(draws,2);
rec.finish();assert.equal(status,'ready');assert.equal(result.e,'webm');assert.equal(result.b.size,5);assert.equal(stops,1);assert.equal(rec.active,false);
result=null;rec.start(source,0);rec.cancel();assert.equal(status,'idle');assert.equal(result,null);assert.equal(stops,2);
const unavailable=createFilmRecorder({env:{},createCanvas:makeCanvas,onStatus:s=>status=s});assert.equal(unavailable.start(source,0),false);assert.equal(status,'idle');

const {budget,chapter,SHOWS}=await import('../assets/luobu-cinema.v21.0.mjs');
for(const [name,expected] of [['stars',18],['moon',32]]){
 const {cuts,titles,labels,highlights,heart,music}=SHOWS[name];
 assert.equal(cuts.at(-1),expected);
 assert.equal(cuts[0],0);
 assert.equal(titles.length+1,cuts.length);
 assert.equal(labels.length,titles.length);
 assert.equal(highlights.length,titles.length);
 assert.equal(titles.length===8?5:2,heart);
 assert.ok(music.startsWith('./luobu-') && music.endsWith('.mp3'));
 for(const [i,t] of highlights.entries())assert.ok(cuts[i]<t && t<cuts[i+1]);
}
assert.equal(budget('eco',12,16),50000);
assert.equal(budget('auto',6,4),75000);
assert.equal(budget('high',8,8),100000);
assert.deepEqual([0,2.4,5.4,8,12.2,15.4,17.99].map(chapter),[0,1,2,3,4,5,5]);
assert.equal(chapter(18),5);
