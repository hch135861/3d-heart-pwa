// Local portrait data; no network, face reconstruction, or biometric model.
export const PORTRAIT_KEY='luobu.portrait.v1';
export const MAX_SIDE=384;
export const MAX_FILE_BYTES=50*1024*1024;
const MAX_URL_LENGTH=2*1024*1024;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

export function samplePortrait(rgba,width,height,count=50000,random=Math.random){
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>MAX_SIDE||height>MAX_SIDE||rgba.length!==width*height*4||!Number.isInteger(count)||count<1||count>50000)throw Error('无效肖像数据');
    const size=width*height,luma=new Float32Array(size),cdf=new Float64Array(size);
    let left=width,right=-1,top=height,bottom=-1,coverage=0,total=0;
    for(let i=0;i<size;i++){
        const k=i*4;
        luma[i]=(rgba[k]*.2126+rgba[k+1]*.7152+rgba[k+2]*.0722)/255;
        if(rgba[k+3]>23){
            const x=i%width,y=Math.floor(i/width);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);coverage++;
        }
    }
    if(coverage<16)throw Error('图片没有足够可见像素');
    const cropW=right-left+1,cropH=bottom-top+1;
    for(let i=0;i<size;i++){
        const k=i*4,alpha=rgba[k+3]/255;
        if(alpha>23/255){
            const x=i%width,y=Math.floor(i/width);
            const edge=Math.min(1,2*((x?Math.abs(luma[i]-luma[i-1]):0)+(y?Math.abs(luma[i]-luma[i-width]):0)));
            total+=alpha*(.8+.4*edge+.15*luma[i]);
        }
        cdf[i]=total;
    }
    const positions=new Float32Array(count*3),colors=new Float32Array(count*3);
    // Stratified sampling gives a stable, fine-grained image rather than random clumps.
    for(let i=0;i<count;i++){
        const threshold=(i+random())*total/count;
        let low=0,high=size-1;
        while(low<high){const mid=(low+high)>>>1;if(cdf[mid]<=threshold)low=mid+1;else high=mid;}
        const x=low%width,y=Math.floor(low/width),k=low*4,j=i*3;
        positions[j]=(x-left+.5+(random()-.5)*.9-cropW/2)/cropH;
        positions[j+1]=(cropH/2-(y-top+.5+(random()-.5)*.9))/cropH;
        positions[j+2]=(random()-.5)*.004;
        for(let c=0;c<3;c++)colors[j+c]=Math.pow(rgba[k+c]/255,.86)*.8+.035;
    }
    // Shuffle correspondence, not the image, for a naturally distributed morph.
    for(let i=count-1;i>0;i--){
        const j=Math.floor(random()*(i+1));
        for(let k=0;k<3;k++){
            let a=i*3+k,b=j*3+k,t=positions[a];positions[a]=positions[b];positions[b]=t;
            t=colors[a];colors[a]=colors[b];colors[b]=t;
        }
    }
    return {positions,colors,aspect:cropW/cropH,coverage:coverage/(cropW*cropH)};
}
export function portraitLayout(width,height,fov,distance,aspect,coverage,count=50000){
    const h=Math.max(1,height),w=Math.max(1,width);
    const world=2*Math.tan(fov*Math.PI/360)*distance;
    const portraitHeight=Math.max(.01,Math.min(world*.72,world*w/h*.86/Math.max(.01,aspect),8.0));
    const projected=h*portraitHeight/world;
    return {height:portraitHeight,pointSize:clamp(Math.sqrt(aspect*projected*projected*coverage/count)*2,1,4)};
}
function waitEvent(el,name,timeout=10000){
    return new Promise((resolve,reject)=>{
        let timer;
        function clean(){clearTimeout(timer);el.removeEventListener(name,done);el.removeEventListener('error',fail);}
        function done(){clean();resolve();}
        function fail(){clean();reject(Error('无法读取素材'));}
        el.addEventListener(name,done,{once:true});el.addEventListener('error',fail,{once:true});timer=setTimeout(fail,timeout);
    });
}
function rasterize(source,w,h){
    if(!Number.isFinite(w)||!Number.isFinite(h)||w<1||h<1)throw Error('素材没有可用画面');
    const canvas=document.createElement('canvas'),scale=Math.min(1,MAX_SIDE/Math.max(w,h));
    canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('无法建立肖像画布');
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    return {width:canvas.width,height:canvas.height,rgba:ctx.getImageData(0,0,canvas.width,canvas.height).data,url:canvas.toDataURL('image/png')};
}
async function decodeImage(url){
    const im=new Image(),ready=waitEvent(im,'load');
    im.src=url;await ready;return rasterize(im,im.naturalWidth,im.naturalHeight);
}
export async function readPortraitFile(file){
    if(!file||file.size<1||file.size>MAX_FILE_BYTES)throw Error('请选择不超过 50 MB 的图片或视频');
    const url=URL.createObjectURL(file);
    try{
        if(file.type.startsWith('video/')||/\.(mp4|mov|webm|m4v)$/i.test(file.name||'')){
            const video=document.createElement('video');video.muted=true;video.playsInline=true;video.preload='auto';
            try{
                const ready=waitEvent(video,'loadedmetadata');video.src=url;await ready;
                if(Number.isFinite(video.duration)&&video.duration>.15){
                    const seek=waitEvent(video,'seeked');video.currentTime=Math.min(video.duration*.42,video.duration-.08);await seek;
                }else if(video.readyState<2)await waitEvent(video,'loadeddata');
                return rasterize(video,video.videoWidth,video.videoHeight);
            }finally{video.pause();video.removeAttribute('src');video.load();}
        }
        return await decodeImage(url);
    }finally{URL.revokeObjectURL(url);}
}
export async function loadPortrait(storage){
    try{
        const url=storage?.getItem(PORTRAIT_KEY);
        if(typeof url!=='string'||!url.startsWith('data:image/png;base64,')||url.length>MAX_URL_LENGTH)return null;
        return await decodeImage(url);
    }catch{return null;}
}
export function savePortrait(storage,url){
    try{if(!storage||typeof url!=='string'||!url.startsWith('data:image/png;base64,')||url.length>MAX_URL_LENGTH)return false;storage.setItem(PORTRAIT_KEY,url);return true;}
    catch{return false;}
}
export function clearPortrait(storage){try{if(!storage)return false;storage.removeItem(PORTRAIT_KEY);return true;}catch{return false;}}
