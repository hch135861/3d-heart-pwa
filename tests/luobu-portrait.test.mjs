import assert from 'node:assert/strict';
import {samplePortrait,portraitLayout,savePortrait,clearPortrait,PORTRAIT_KEY,cropPortraitRaster,BUILTIN_PORTRAIT_PATH,BUILTIN_PORTRAITS,resolvePortraitPreset} from '../assets/luobu-portrait.v9.0.mjs';
const w=8,h=10,rgba=new Uint8Array(w*h*4);
for(let y=1;y<9;y++)for(let x=2;x<6;x++){const k=(y*w+x)*4;rgba.set([25+x*40,80+y*12,180,255],k);}
const p=samplePortrait(rgba,w,h,50000,()=>.5);
assert.equal(p.positions.length,150000);assert.equal(p.colors.length,150000);
assert.equal(p.aspect,.5);assert.equal(p.coverage,1);
for(let i=0;i<p.positions.length;i+=3){assert.ok(Math.abs(p.positions[i])<=.25);assert.ok(Math.abs(p.positions[i+1])<=.5);assert.ok(Math.abs(p.positions[i+2])<=.0021);}
assert.ok(p.colors.every(x=>x>=0&&x<=1));
assert.equal(p.radii.length,50000);assert.ok(p.radii.every(x=>x>=.5599&&x<=1.3501));
assert.ok(p.colors.some(x=>Math.abs(x-105/255)<1e-6));
assert.throws(()=>samplePortrait(new Uint8Array(4),1,1,50000),/足够/);
assert.equal(samplePortrait(rgba,w,h,100000).radii.length,100000);
assert.throws(()=>samplePortrait(rgba,w,h,100001),/无效/);
const layout=portraitLayout(390,844,50,12,.5,.7);
assert.ok(layout.height>0&&layout.height<=9);assert.ok(layout.pointSize>=1.5&&layout.pointSize<=7);
assert.ok(portraitLayout(844,390,50,12,2,.7).height<=9);
const storage=new Map(),s={setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
assert.equal(savePortrait(s,'https://example.test/image.png'),false);
assert.equal(savePortrait(s,'data:image/png;base64,a'),true);assert.ok(storage.has(PORTRAIT_KEY));
assert.equal(clearPortrait(s),true);assert.equal(storage.size,0);

const stableA=samplePortrait(rgba,w,h,1000),stableB=samplePortrait(rgba,w,h,1000);
assert.deepEqual(stableA.positions,stableB.positions);
assert.deepEqual(stableA.colors,stableB.colors);
assert.deepEqual(stableA.radii,stableB.radii);
assert.ok(portraitLayout(390,844,50,12,.5,.7,50000,'faithful').pointSize>=portraitLayout(390,844,50,12,.5,.7,50000,'stardust').pointSize);
const black=new Uint8Array(8*8*4);for(let k=3;k<black.length;k+=4)black[k]=255;
assert.ok(samplePortrait(black,8,8,1000).colors.every(x=>x===0));

const fullRaster={rgba,width:w,height:h,url:'original'};
assert.equal(cropPortraitRaster(fullRaster,'full'),fullRaster);
const close=cropPortraitRaster(fullRaster,'closeup');
assert.equal(close.width,3);assert.equal(close.height,6);
assert.equal(close.url,'original');
assert.equal(fullRaster.width,8);assert.equal(fullRaster.height,10);
assert.equal(close.rgba.length,3*6*4);
assert.ok(close.rgba.every((v,i)=>i%4!==3||v===255));
assert.equal(samplePortrait(close.rgba,close.width,close.height,1000).positions.length,3000);
assert.equal(cropPortraitRaster({rgba:new Uint8Array(4),width:1,height:1},'closeup').width,1);
assert.equal(BUILTIN_PORTRAIT_PATH,'./luobu-portrait-builtin.v7.4.webp');

// Fixed left-of-center close-up for the supplied complete photograph, with no change to its full frame.
const landscape={width:512,height:373,rgba:new Uint8ClampedArray(512*373*4).fill(255),builtinCloseup:{left:.075,top:.02,right:.56,bottom:.84}};
assert.equal(cropPortraitRaster(landscape,'full'),landscape);
const subject=cropPortraitRaster(landscape,'closeup');
assert.equal(subject.crop.x,38);assert.equal(subject.crop.y,7);
assert.equal(subject.width,249);assert.equal(subject.height,307);
assert.ok(subject.crop.x+subject.width<landscape.width);
assert.equal(landscape.rgba.length,512*373*4);
const frame=portraitLayout(390,844,50,12,512/373,1);
const visibleWorld=2*Math.tan(50*Math.PI/360)*12;
const projectedWidth=frame.height*(512/373)*844/visibleWorld;
assert.ok(projectedWidth>=390*.93&&projectedWidth<=390*.941);

assert.equal(BUILTIN_PORTRAITS.rose,'./luobu-portrait-builtin.v7.4.webp');
assert.equal(BUILTIN_PORTRAITS.cutout,'./luobu-portrait-builtin.v7.3.webp');
assert.equal(resolvePortraitPreset('auto',{rose:true,cutout:true}),'cutout');
assert.equal(resolvePortraitPreset('auto',{rose:true,local:true}),'local');
assert.equal(resolvePortraitPreset('cutout',{rose:true,cutout:true,local:true}),'cutout');
assert.equal(resolvePortraitPreset('rose',{cutout:true}),'cutout');
assert.equal(resolvePortraitPreset('rose',{cutout:true},false),'none');
assert.equal(resolvePortraitPreset('local',{rose:true},false),'none');
assert.equal(resolvePortraitPreset('auto',{}),'none');

const uniform=new Uint8Array(64*64*4);for(let i=0;i<uniform.length;i+=4)uniform.set([96,96,96,255],i);
const balanced=samplePortrait(uniform,64,64,50000);
const tiles=new Uint32Array(64);
function focusCount(p){let n=0;for(let i=0;i<p.positions.length;i+=3)if(Math.abs(p.positions[i])<.15&&Math.abs(p.positions[i+1])<.15)n++;return n;}
for(let i=0;i<balanced.positions.length;i+=3){
    const x=Math.min(7,Math.floor((balanced.positions[i]+.5)*8)),y=Math.min(7,Math.floor((.5-balanced.positions[i+1])*8));tiles[y*8+x]++;
}
assert.ok(Math.max(...tiles)-Math.min(...tiles)<=2);
const focused=samplePortrait(uniform,64,64,50000,undefined,{cx:.5,cy:.5,rx:.24,ry:.24});
assert.ok(focusCount(focused)>focusCount(balanced)*1.5);
assert.equal(focused.positions.length,150000);
assert.deepEqual(focused.colors,balanced.colors);
const croppedFocus=cropPortraitRaster({...landscape,focus:{cx:.28,cy:.31,rx:.13,ry:.23}},'closeup');
assert.ok(Math.abs((croppedFocus.focus.cx*croppedFocus.width+croppedFocus.crop.x)/landscape.width-.28)<1e-10);

assert.equal(resolvePortraitPreset('cutout',{rose:true,cutout:true,local:true}),'cutout');
assert.equal(resolvePortraitPreset('cutout',{rose:true}),'rose');
