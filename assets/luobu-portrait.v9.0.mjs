// A versioned public preset plus private local imports; no face reconstruction or biometric model.
export const PORTRAIT_KEY='luobu.portrait.v1';
export const MAX_SIDE=512;
export const MAX_FILE_BYTES=50*1024*1024;
const MAX_URL_LENGTH=2*1024*1024;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

// The stable seed is image-local, not a biometric identifier. It is never stored or sent.
function pixelRandom(rgba){
    let seed=2166136261;
    for(let i=0;i<rgba.length;i++)seed=Math.imul(seed^rgba[i],16777619);
    return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}
export function samplePortrait(rgba,width,height,count=50000,random,focus=null){
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>MAX_SIDE||height>MAX_SIDE||rgba.length!==width*height*4||!Number.isInteger(count)||count<1||count>100000)throw Error('无效肖像数据');
    random=random||pixelRandom(rgba);
    const size=width*height,luma=new Float32Array(size),cdf=new Float64Array(size),detail=new Float32Array(size);
    let left=width,right=-1,top=height,bottom=-1,coverage=0,total=0,alphaMass=0;
    const focusValid=focus&&[focus.cx,focus.cy,focus.rx,focus.ry].every(Number.isFinite)&&focus.rx>0&&focus.ry>0;
    for(let i=0;i<size;i++){
        const k=i*4;
        luma[i]=(rgba[k]*.2126+rgba[k+1]*.7152+rgba[k+2]*.0722)/255;
        if(rgba[k+3]>23){
            const x=i%width,y=Math.floor(i/width);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);coverage++;
        }
    }
    if(coverage<16)throw Error('图片没有足够可见像素');
    const cropW=right-left+1,cropH=bottom-top+1;
    function contrast(i,j){
        if(j<0||j>=size||rgba[j*4+3]<=23)return 0;
        const k=i*4,p=j*4;
        const chroma=(Math.abs(rgba[k]-rgba[p])+Math.abs(rgba[k+1]-rgba[p+1])+Math.abs(rgba[k+2]-rgba[p+2]))/765;
        return .65*Math.abs(luma[i]-luma[j])+.35*chroma;
    }
    for(let i=0;i<size;i++){
        const k=i*4,alpha=rgba[k+3]/255;
        if(alpha>23/255){
            const x=i%width,y=Math.floor(i/width);
            const edge=Math.min(1,2.5*Math.max(x?contrast(i,i-1):0,x+1<width?contrast(i,i+1):0,y?contrast(i,i-width):0,y+1<height?contrast(i,i+width):0));
            // Do not favor bright skin over dark eyes or hair. Allocate extra samples to detail.
            const boost=focusValid?1+1.9*Math.exp(-2*((((x+.5)/width-focus.cx)/focus.rx)**2+(((y+.5)/height-focus.cy)/focus.ry)**2)):1;
            // Compare across a wider span too, so softly lit eye and mouth contours
            // retain detail at different input resolutions. Keep the same 50k budget.
            const span=Math.max(2,Math.round(Math.min(width,height)/130));
            const wide=Math.max(x>=span?contrast(i,i-span):0,x+span<width?contrast(i,i+span):0,
                y>=span?contrast(i,i-width*span):0,y+span<height?contrast(i,i+width*span):0);
            const structure=Math.min(1,wide*2.4);
            const weight=(1+.85*edge+.48*structure*(1+.55*(boost-1))+.12*(1-Math.abs(2*luma[i]-1)))*boost;
            detail[i]=weight;alphaMass+=alpha;
        }
    }
    // 8x8 tile strata: contiguous weighted quotas avoid scanline banding.
    const order=new Uint32Array(size);let n=0;
    for(let by=0;by<height;by+=8)for(let bx=0;bx<width;bx+=8){
        for(let y=by;y<Math.min(by+8,height);y++)for(let k=0;k<Math.min(8,width-bx);k++){
            const x=bx+(y%2?Math.min(8,width-bx)-1-k:k),i=y*width+x;
            total+=detail[i]*rgba[i*4+3]/255;order[n]=i;cdf[n++]=total;
        }
    }
    const positions=new Float32Array(count*3),colors=new Float32Array(count*3),radii=new Float32Array(count);
    const averageDetail=total/alphaMass;
    for(let i=0;i<count;i++){
        const threshold=(i+random())*total/count;
        let low=0,high=size-1;
        while(low<high){const mid=(low+high)>>>1;if(cdf[mid]<=threshold)low=mid+1;else high=mid;}
        const pixel=order[low],x=pixel%width,y=Math.floor(pixel/width),k=pixel*4,j=i*3;
        positions[j]=(x-left+.5+(random()-.5)*.94-cropW/2)/cropH;
        positions[j+1]=(cropH/2-(y-top+.5+(random()-.5)*.94))/cropH;
        positions[j+2]=(random()-.5)*.002;
        // Store original encoded RGB; the shader composites it without additive washout.
        for(let c=0;c<3;c++)colors[j+c]=rgba[k+c]/255;
        radii[i]=clamp(Math.sqrt(averageDetail/detail[pixel]),.56,1.35);
    }
    for(let i=count-1;i>0;i--){
        const j=Math.floor(random()*(i+1));
        for(let k=0;k<3;k++){
            let a=i*3+k,b=j*3+k,t=positions[a];positions[a]=positions[b];positions[b]=t;
            t=colors[a];colors[a]=colors[b];colors[b]=t;
        }
        const r=radii[i];radii[i]=radii[j];radii[j]=r;
    }
    return {positions,colors,radii,aspect:cropW/cropH,coverage:alphaMass/(cropW*cropH)};
}
export function portraitLayout(width,height,fov,distance,aspect,coverage,count=50000,style='faithful'){
    const h=Math.max(1,height),w=Math.max(1,width);
    const world=2*Math.tan(fov*Math.PI/360)*distance;
    const wide=aspect>=1.15;
    const portraitHeight=Math.max(.01,Math.min(world*(wide?.80:.76),world*w/h*(wide?.94:.90)/Math.max(.01,aspect),9.0));
    const projected=h*portraitHeight/world;
    const spacing=Math.sqrt(Math.max(.0001,aspect*projected*projected*coverage/count));
    return {height:portraitHeight,pointSize:style==='stardust'?clamp(spacing*1.9,1,4):clamp(spacing*2.65,1.5,7)};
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
// A same-origin, user-authorized processed reference; the original screenshot/video is not distributed.
// Reuse both exact, immutable released photographs. Neither is a user-local upload.
export const BUILTIN_PORTRAIT_PATH='./luobu-portrait-builtin.v7.4.webp';
export const BUILTIN_PORTRAITS=Object.freeze({rose:BUILTIN_PORTRAIT_PATH,cutout:'./luobu-portrait-builtin.v7.3.webp'});
export function resolvePortraitPreset(preferred,available,allowFallback=true){
    const order=preferred==='auto'?['local','cutout','rose']:[preferred,...(allowFallback?['cutout','rose','local']:[])];
    return order.find(key=>['rose','cutout','local'].includes(key)&&Boolean(available?.[key]))||'none';
}
export async function loadBuiltinPortrait(preset='rose'){
    if(!Object.hasOwn(BUILTIN_PORTRAITS,preset))return null;
    try{
        const raster=await decodeImage(new URL(BUILTIN_PORTRAITS[preset],import.meta.url).href);
        // Only the landscape source needs the fixed left-of-center framing.
        // Fixed composition regions for these two supplied sources, not face inference.
        return preset==='rose'?{...raster,builtinCloseup:{left:.075,top:.02,right:.56,bottom:.84},focus:{cx:.28,cy:.31,rx:.13,ry:.23}}:{...raster,focus:{cx:.47,cy:.38,rx:.29,ry:.30}};
    }catch{return null;}
}
function slicePortraitRaster(raster,x0,y0,w,h){
    const {rgba,width}=raster,output=new Uint8ClampedArray(w*h*4);
    let visible=0;
    for(let y=0;y<h;y++){
        const row=rgba.subarray(((y0+y)*width+x0)*4,((y0+y)*width+x0+w)*4);
        output.set(row,y*w*4);
        for(let k=3;k<row.length;k+=4)if(row[k]>23)visible++;
    }
    const f=raster.focus;
    const focus=f?{cx:(f.cx*raster.width-x0)/w,cy:(f.cy*raster.height-y0)/h,rx:f.rx*raster.width/w,ry:f.ry*raster.height/h}:null;
    return visible>=16?{...raster,width:w,height:h,rgba:output,focus,crop:{x:x0,y:y0,width:w,height:h}}:raster;
}
// Optional geometric crop, never a face detector or synthetic face.
// The full raster stays intact so switching compositions is reversible.
export function cropPortraitRaster(raster,mode='full'){
    if(mode!=='closeup')return raster;
    const {rgba,width,height}=raster;
    if(!rgba||!Number.isInteger(width)||!Number.isInteger(height)||rgba.length!==width*height*4)return raster;
    if(raster.builtinCloseup){
        const box=raster.builtinCloseup;
        const x0=clamp(Math.floor(width*box.left),0,width-1),y0=clamp(Math.floor(height*box.top),0,height-1);
        const x1=clamp(Math.ceil(width*box.right),x0+1,width),y1=clamp(Math.ceil(height*box.bottom),y0+1,height);
        return slicePortraitRaster(raster,x0,y0,x1-x0,y1-y0);
    }
    let left=width,right=-1,top=height,bottom=-1;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        if(rgba[(y*width+x)*4+3]<=23)continue;
        left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    if(right<left||bottom<top)return raster;
    const bw=right-left+1,bh=bottom-top+1;
    const h=Math.max(1,Math.round(bh*.70)),w=Math.max(1,Math.round(bw*.75));
    // Center the crop on visible upper-subject mass, not the image background.
    let sum=0,mass=0;
    for(let y=top;y<top+Math.max(1,Math.round(bh*.45));y++)for(let x=left;x<=right;x++){
        const a=rgba[(y*width+x)*4+3]/255;if(a<=23/255)continue;
        sum+=(x+.5)*a;mass+=a;
    }
    const center=mass?sum/mass:(left+right+1)/2;
    const x0=Math.max(left,Math.min(right-w+1,Math.round(center-w/2)));
    return slicePortraitRaster(raster,x0,top,w,h);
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
