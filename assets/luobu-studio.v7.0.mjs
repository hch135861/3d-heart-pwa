import {DEFAULTS,normalizePreferences,savePreferences} from './luobu-preferences.v7.0.mjs';
export function mountStudio({storage,getPreferences,applyPreferences,setOpen,capture,play,pause,preview,record}){
 const byId=id=>document.getElementById(id);
 const dialog=byId('settings-dialog'),form=byId('settings-form'),note=byId('settings-note');
 const fields=['theme','message','motion','quality','speed','hold','ambient','stars','rotate','loop','haptics','gesture','choreography','sound','volume','anniversary','meteors'];
 const numeric=new Set(['speed','hold','ambient','volume']);
 let objectURL=null,generation=0;
 function cleanSnapshot(){
  generation++;if(objectURL)URL.revokeObjectURL(objectURL);objectURL=null;
  byId('snapshot-result').hidden=true;byId('snapshot-preview').removeAttribute('src');byId('snapshot-download').removeAttribute('href');byId('snapshot').disabled=false;
 }
 function write(prefs){for(const key of fields){const el=byId('pref-'+key);if(el.type==='checkbox')el.checked=prefs[key];else el.value=String(prefs[key]);}}
 function read(){const raw={};for(const key of fields){const el=byId('pref-'+key);raw[key]=el.type==='checkbox'?el.checked:numeric.has(key)?Number(el.value):el.value;}return normalizePreferences(raw);}
 function apply(){
  const next=read();
  try{
   if(!applyPreferences(next)){note.textContent='请在爱心静止阶段调整设置。';return false;}
   write(next);note.textContent=savePreferences(storage,next)?'设置已保存到此设备。':'设置已应用；此浏览器暂不能永久保存。';return true;
  }catch(error){note.textContent='设置暂未应用，请尝试其他文字或恢复默认。';console.warn('Studio apply failed',error);return false;}
 }
 function focusMode(on){document.body.dataset.focus=String(on);byId('focus-controls').hidden=!on;if(on)byId('exit-focus').focus();else byId('settings').focus();}
 byId('settings').addEventListener('click',()=>{
  if(dialog.open)return;write(getPreferences());note.textContent='';cleanSnapshot();setOpen(true);
  try{dialog.showModal();}catch{setOpen(false);}
 });
 byId('settings-close').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{cleanSnapshot();setOpen(false);if(document.body.dataset.focus==='true')byId('exit-focus').focus();});
 form.addEventListener('submit',event=>{event.preventDefault();if(apply())dialog.close();});
 form.querySelectorAll('[data-message]').forEach(button=>button.addEventListener('click',()=>{byId('pref-message').value=button.dataset.message;}));
 byId('settings-reset').addEventListener('click',()=>{write(DEFAULTS);note.textContent='已恢复默认选项，点击保存设置生效。';});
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
 byId('record-film').addEventListener('click',()=>{if(!apply())return;dialog.close();setOpen(false);record();});
 byId('snapshot').addEventListener('click',async()=>{
  if(!apply())return;cleanSnapshot();const current=generation;
  byId('snapshot').disabled=true;note.textContent='正在生成无界面星光图片…';
  try{
   const blob=await capture();if(current!==generation||!dialog.open)return;
   objectURL=URL.createObjectURL(blob);byId('snapshot-preview').src=objectURL;byId('snapshot-download').href=objectURL;byId('snapshot-result').hidden=false;
   note.textContent='留影已生成，可保存 PNG 或长按图片。';
  }catch{if(current===generation)note.textContent='图片暂时无法生成，请重试。';}
  finally{if(current===generation)byId('snapshot').disabled=false;}
 });
}
