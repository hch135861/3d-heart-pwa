// Browser-native, local-only recording with optional soundtrack; fixed output dimensions and bounded memory.
export const MAX_FILM_MS=25000;
export const MAX_FILM_BYTES=32*1024*1024;
export function filmSize(width,height,limit=1080){
 if(![width,height,limit].every(Number.isFinite)||width<1||height<1||limit<2)throw new RangeError('Invalid video size');
 const scale=Math.min(1,limit/Math.max(width,height));
 const even=v=>Math.max(2,Math.floor(v*scale/2)*2);
 return {width:even(width),height:even(height)};
}
export function chooseFilmMime(Recorder){
 if(!Recorder)return '';
 const types=['video/mp4;codecs=avc1.42001E','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
 if(typeof Recorder.isTypeSupported!=='function')return '';
 return types.find(type=>{try{return Recorder.isTypeSupported(type);}catch{return false;}})||'';
}
export function filmExtension(mime){return /^video\/mp4\b/i.test(mime||'')?'mp4':'webm';}
export function createFilmRecorder({env=globalThis,maxDurationMs=MAX_FILM_MS,createCanvas=()=>document.createElement('canvas'),onStatus=()=>{},onResult=()=>{}}={}){
 let session=null;
 function cleanup(s){
  clearTimeout(s.timer);
  for(const track of s.stream?.getTracks?.()||[])try{track.stop();}catch{}
  s.canvas.width=s.canvas.height=1;
  if(session===s)session=null;
 }
 function reportStop(s){
  if(session!==s)return;
  const mime=s.chunks.find(chunk=>chunk.type)?.type||s.recorder.mimeType||s.mime;
  const blob=!s.discard&&s.bytes>0?new Blob(s.chunks,{type:mime||'video/webm'}):null;
  cleanup(s);
  if(blob){onStatus('ready',s.reason||'星光影片已生成');onResult(blob,filmExtension(blob.type));}
  else onStatus('idle',s.reason||'未生成影片，可重试。');
 }
 function finish(reason='星光影片已生成'){
  const s=session;if(!s||s.recorder.state==='inactive')return false;s.reason=reason;
  try{s.recorder.stop();return true;}catch{s.discard=true;reportStop(s);return false;}
 }
 function cancel(reason='已取消录制'){
  const s=session;if(!s)return false;s.discard=true;s.reason=reason;
  if(s.recorder.state==='inactive')return true;
  try{s.recorder.stop();}catch{reportStop(s);}
  return true;
 }
 function frame(source,time,force=false){
  const s=session;if(!s||s.discard||s.recorder.state!=='recording'||(!force&&time-s.lastFrame<1000/30-1))return;
  s.lastFrame=time;
  const {width:w,height:h}=s.canvas,scale=Math.min(w/source.width,h/source.height),dw=source.width*scale,dh=source.height*scale;
  try{s.ctx.fillStyle='#050510';s.ctx.fillRect(0,0,w,h);s.ctx.drawImage(source,(w-dw)/2,(h-dh)/2,dw,dh);}catch{cancel('画面复制失败，录制已取消');}
 }
 function start(source,time,audioTrack=null){
  if(session)return false;
  const Recorder=env.MediaRecorder;
  let s=null,canvas=null,stream=null;
  try{
   canvas=createCanvas();if(!Recorder||typeof canvas.captureStream!=='function')throw Error('当前浏览器不支持视频录制，可使用 PNG 留影');
   const size=filmSize(source.width,source.height);canvas.width=size.width;canvas.height=size.height;
   const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('无法建立录制画布');
   stream=canvas.captureStream(30);
   if(audioTrack)stream.addTrack(audioTrack);
   // Let the browser negotiate a container supporting both streams.
   const mime=audioTrack?'':chooseFilmMime(Recorder);
   const options={videoBitsPerSecond:4000000};
   const recorder=new Recorder(stream,mime?{...options,mimeType:mime}:options);
   s={canvas,ctx,stream,recorder,mime,chunks:[],bytes:0,discard:false,reason:'',lastFrame:-Infinity,timer:null};
   session=s;
   recorder.ondataavailable=e=>{
    if(session!==s||s.discard||!e.data?.size)return;
    s.bytes+=e.data.size;if(s.bytes>MAX_FILM_BYTES){s.chunks=[];cancel('影片超过 32 MB 上限，录制已取消');return;}
    s.chunks.push(e.data);
   };
   recorder.onstop=()=>reportStop(s);
   recorder.onerror=()=>{s.discard=true;s.reason='浏览器录制失败，可使用 PNG 留影';if(recorder.state==='inactive')reportStop(s);else cancel(s.reason);};
   recorder.start(250);frame(source,time,true);
   if(s.discard)return false;
   // A full-length show must never silently deliver a truncated movie.
   s.timer=maxDurationMs===MAX_FILM_MS
    ?setTimeout(()=>finish('已达到 25 秒上限，保存已录制片段'),MAX_FILM_MS)
    :setTimeout(()=>cancel('录制超时，未保存不完整影片。请改用自动成片。'),maxDurationMs);
   onStatus('recording','正在录制星光影片');return true;
  }catch(e){
   if(s){s.discard=true;s.reason='';try{if(s.recorder.state!=='inactive')s.recorder.stop();}catch{}cleanup(s);}
   else{for(const track of stream?.getTracks?.()||[])try{track.stop();}catch{}if(canvas)canvas.width=canvas.height=1;}
   onStatus('idle',e.message||'无法启动视频录制');return false;
  }
 }
 return {start,frame,finish,cancel,get active(){return session!==null;},get supported(){return Boolean(env.MediaRecorder&&env.HTMLCanvasElement?.prototype?.captureStream);}};
}
