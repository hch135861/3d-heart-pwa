import assert from 'node:assert/strict';
import {samplePortrait,portraitLayout,savePortrait,clearPortrait,PORTRAIT_KEY} from '../assets/luobu-portrait.v7.1.mjs';
const w=8,h=10,rgba=new Uint8Array(w*h*4);
for(let y=1;y<9;y++)for(let x=2;x<6;x++){const k=(y*w+x)*4;rgba.set([25+x*40,80+y*12,180,255],k);}
const p=samplePortrait(rgba,w,h,50000,()=>.5);
assert.equal(p.positions.length,150000);assert.equal(p.colors.length,150000);
assert.equal(p.aspect,.5);assert.equal(p.coverage,1);
for(let i=0;i<p.positions.length;i+=3){assert.ok(Math.abs(p.positions[i])<=.25);assert.ok(Math.abs(p.positions[i+1])<=.5);assert.ok(Math.abs(p.positions[i+2])<=.0021);}
assert.ok(p.colors.every(x=>x>=.035&&x<=.835));
assert.throws(()=>samplePortrait(new Uint8Array(4),1,1,50000),/足够/);
assert.throws(()=>samplePortrait(rgba,w,h,50001),/无效/);
const layout=portraitLayout(390,844,50,12,.5,.7);
assert.ok(layout.height>0&&layout.height<=8);assert.ok(layout.pointSize>=1&&layout.pointSize<=4);
assert.ok(portraitLayout(844,390,50,12,2,.7).height<=8);
const storage=new Map(),s={setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
assert.equal(savePortrait(s,'https://example.test/image.png'),false);
assert.equal(savePortrait(s,'data:image/png;base64,a'),true);assert.ok(storage.has(PORTRAIT_KEY));
assert.equal(clearPortrait(s),true);assert.equal(storage.size,0);
