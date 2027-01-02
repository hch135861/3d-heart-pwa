import {DEFAULTS,normalizePreferences,savePreferences} from './luobu-preferences.v21.0.mjs';
export function mountStudio({mountCinema,cinemaInput,storage,getPreferences,applyPreferences,setOpen,capture,play,playScene,pause,preview,record,portraitState,importPortrait,removePortrait}){
 const byId=id=>document.getElementById(id);
 const dialog=byId('settings-dialog'),form=byId('settings-form'),note=byId('settings-note');
 const fields=['theme','message','motion','quality','optics','speed','hold','ambient','stars','rotate','turn','comets','loop','haptics','gesture','choreography','sound','volume','anniversary','meteors','portraitStyle','portraitHold','portraitCrop','portraitPreset'];
 const numeric=new Set(['speed','hold','ambient','volume','portraitHold']);
 let objectURL=null,generation=0,portraitGeneration=0;
 const portraitInput=byId('portrait-file'),portraitPreview=byId('portrait-preview'),portraitNote=byId('portrait-note'),portraitDelete=byId('portrait-delete'),portraitCapture=byId('portrait-capture'),portraitSelect=byId('pref-portraitPreset');
 const selectedPortrait=()=>portraitState(portraitSelect.value);
 function showPortrait(state){
  const ready=Boolean(state?.url);portraitPreview.hidden=!ready;portraitDelete.disabled=!state?.localAvailable;portraitCapture.disabled=!ready;
  for(const option of portraitSelect.options)if(option.value!=='auto')option.disabled=!state?.available?.[option.value];
  if(ready)portraitPreview.src=state.url;else portraitPreview.removeAttribute('src');
  portraitNote.textContent=ready?(state.preset==='rose'?'内置 · 玫瑰花墙与阳光，无需导入。':state.preset==='cutout'?'内置 · 原版透明背景人物肖像，无需导入。':state.persisted?'自定义素材已保存在此设备，未上传。':'自定义素材仅在当前页面可用；浏览器存储不可用。'):'所选肖像暂不可用。可切换其他内置素材或导入图片。';
 }
 portraitSelect.addEventListener('change',()=>{cleanSnapshot();showPortrait(selectedPortrait());});
 portraitInput.addEventListener('change',async()=>{
  const file=portraitInput.files?.[0];portraitInput.value='';if(!file)return;
  const current=++portraitGeneration;portraitInput.disabled=true;portraitSelect.disabled=true;portraitDelete.disabled=true;portraitCapture.disabled=true;portraitNote.textContent='正在从本地素材采样五万粒子…';
  try{await importPortrait(file,()=>current===portraitGeneration&&dialog.open);if(current===portraitGeneration&&dialog.open){portraitSelect.value='local';showPortrait(selectedPortrait());byId('pref-choreography').value='portrait';byId('pref-portraitCrop').value='full';syncScenes();portraitNote.textContent+=' 已选中「她的样子」，请保存设置。';}}
  catch(error){if(current===portraitGeneration&&dialog.open){showPortrait(selectedPortrait());portraitNote.textContent=error.message||'素材导入失败';}}
  finally{if(current===portraitGeneration){portraitInput.disabled=false;portraitSelect.disabled=false;}}
 });
 portraitDelete.addEventListener('click',()=>{
  portraitGeneration++;portraitInput.disabled=false;cleanSnapshot();const removed=removePortrait();
  if(portraitSelect.value==='local')portraitSelect.value=getPreferences().portraitPreset;
  const state=selectedPortrait();showPortrait(state);
  if(state.source==='builtin')byId('pref-choreography').value='portrait';
  else if(byId('pref-choreography').value==='portrait'&&!state.url)byId('pref-choreography').value='classic';
  syncScenes();portraitNote.textContent=removed?'已清除自定义素材，两套内置素材仍可选择。':'无法确认本机素材是否已删除。';
 });
 function cleanSnapshot(){
  generation++;if(objectURL)URL.revokeObjectURL(objectURL);objectURL=null;
  byId('snapshot-result').hidden=true;byId('snapshot-preview').removeAttribute('src');byId('snapshot-download').removeAttribute('href');byId('snapshot').disabled=false;portraitCapture.disabled=!selectedPortrait().url;
 }
 const scenes={
  rose:{theme:'rose',choreography:'portrait',ambient:1,speed:1},
  sky:{theme:'aurora',choreography:'journey',ambient:1.5,speed:1},
  night:{theme:'moon',choreography:'gentle',ambient:0.5,speed:0.75},
  sun:{theme:'gold',choreography:'orbit',ambient:1,speed:1.25}
 };
 const buttons=form.querySelectorAll('[data-scene]');
 function syncScenes(){
  for(const button of buttons){
   const matches=Object.entries(scenes[button.dataset.scene]).every(([key,value])=>
    byId('pref-'+key).value===String(value));
   button.setAttribute('aria-pressed',String(matches));
  }
 }
 for(const button of buttons)button.addEventListener('click',()=>{
  for(const [key,value] of Object.entries(scenes[button.dataset.scene])){
   byId('pref-'+key).value=String(value);
  }
  cleanSnapshot();
  syncScenes();
 });
 form.addEventListener('change',syncScenes);
 byId('scene-play').addEventListener('click',()=>{
  if(portraitInput.disabled){portraitNote.scrollIntoView({block:'center'});return;}
  if(!form.reportValidity())return;
  if(!apply()){note.scrollIntoView({block:'center'});return;}
  // Release the animation lock during the gesture so iOS can unlock audio.
  dialog.close();
  setOpen(false);
  playScene();
 });
 function write(prefs){for(const key of fields){const el=byId('pref-'+key);if(el.type==='checkbox')el.checked=prefs[key];else el.value=String(prefs[key]);}syncScenes();}
 function read(){const raw={};for(const key of fields){const el=byId('pref-'+key);raw[key]=el.type==='checkbox'?el.checked:numeric.has(key)?Number(el.value):el.value;}return normalizePreferences(raw);}
 function apply(){
  const next=read();
  try{
   if(next.choreography==='portrait'&&!portraitState(next.portraitPreset).url){note.textContent='请先导入肖像素材。';return false;}
   if(!applyPreferences(next)){note.textContent='请在爱心静止阶段调整设置。';return false;}
   write(getPreferences());showPortrait(selectedPortrait());note.textContent=savePreferences(storage,next)?'设置已保存到此设备。':'设置已应用；此浏览器暂不能永久保存。';return true;
  }catch(error){note.textContent='设置暂未应用，请尝试其他文字或恢复默认。';console.warn('Studio apply failed',error);return false;}
 }
 let focusOrigin;
 function focusMode(on,origin=byId('settings')){
  if(on)focusOrigin=origin;
  document.body.dataset.focus=String(on);
  byId('focus-controls').hidden=!on;
  if(on)byId('exit-focus').focus();
  else (focusOrigin.disabled?document.querySelector('body > canvas'):focusOrigin)?.focus();
 }
 byId('quick-focus').addEventListener('click',e=>focusMode(true,e.currentTarget));
 byId('settings').addEventListener('click',()=>{
  if(dialog.open)return;write(getPreferences());note.textContent='';cleanSnapshot();portraitInput.disabled=false;showPortrait(selectedPortrait());setOpen(true);
  try{dialog.showModal();}catch{setOpen(false);}
 });
 byId('settings-close').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{portraitGeneration++;portraitInput.disabled=false;portraitSelect.disabled=false;portraitPreview.removeAttribute('src');cleanSnapshot();setOpen(false);if(document.body.dataset.focus==='true')byId('exit-focus').focus();});
 form.addEventListener('submit',event=>{event.preventDefault();if(apply())dialog.close();});
 form.querySelectorAll('[data-message]').forEach(button=>button.addEventListener('click',()=>{byId('pref-message').value=button.dataset.message;}));
 byId('settings-reset').addEventListener('click',()=>{write(DEFAULTS);if(!selectedPortrait().url){portraitSelect.value='auto';if(!selectedPortrait().url)byId('pref-choreography').value='classic';}cleanSnapshot();showPortrait(selectedPortrait());note.textContent='已恢复默认选项，点击保存设置生效。';});
 byId('enter-focus').addEventListener('click',()=>{if(apply()){dialog.close();focusMode(true);}});
 byId('exit-focus').addEventListener('click',()=>focusMode(false));
 byId('focus-play').addEventListener('click',play);
 byId('focus-pause').addEventListener('click',pause);
 addEventListener('keydown',event=>{if(event.key==='Escape'&&!dialog.open&&document.body.dataset.focus==='true')focusMode(false);});
 byId('sound-preview').addEventListener('click',async()=>{
  const button=byId('sound-preview');button.disabled=true;
  try{const ok=await preview(read().volume);if(dialog.open)note.textContent=ok?'星光音效试听中。':'设备暂不支持音效，视觉功能仍可使用。';}
  catch{if(dialog.open)note.textContent='音效暂不可用。';}finally{button.disabled=false;}
 });
 mountCinema(()=>{
  if(portraitInput.disabled){byId('cinema-note').textContent='请等待素材导入完成。';return null;}
  if(!form.reportValidity())return null;
  return cinemaInput(read());
 });
 byId('record-film').addEventListener('click',()=>{if(!apply())return;dialog.close();setOpen(false);record();});
 async function makeSnapshot(portraitOnly){
  if(!apply())return;cleanSnapshot();const current=generation;
  byId('snapshot').disabled=true;portraitCapture.disabled=true;note.textContent=portraitOnly?'正在生成真实 GPU 肖像留影…':'正在生成无界面星光图片…';
  try{
   const blob=await capture(portraitOnly);if(current!==generation||!dialog.open)return;
   objectURL=URL.createObjectURL(blob);byId('snapshot-preview').src=objectURL;byId('snapshot-download').href=objectURL;
   byId('snapshot-download').download=portraitOnly?'luobu-portrait.png':'luobu-starlight.png';
   byId('snapshot-result').hidden=false;note.textContent='留影已生成，可保存 PNG 或长按图片。';
   if(portraitOnly)byId('snapshot-result').scrollIntoView({block:'nearest'});
  }catch{if(current===generation)note.textContent='图片暂时无法生成，请重试。';}
  finally{if(current===generation){byId('snapshot').disabled=false;portraitCapture.disabled=!selectedPortrait().url;}}
 }
 byId('snapshot').addEventListener('click',()=>makeSnapshot(false));
 portraitCapture.addEventListener('click',()=>makeSnapshot(true));
}
