// Fixed-capacity GPU impulse bank; no particle-array updates.
export function createRippleBank(capacity=4){
 if(!Number.isInteger(capacity)||capacity<1||capacity>8)throw new RangeError('Invalid ripple capacity');
 const pulses=new Float32Array(capacity*4);let cursor=0;
 return {
  pulses,
  push(x,y,strength=1){
   if(![x,y,strength].every(Number.isFinite)||Math.abs(x)>1||Math.abs(y)>1||strength<=0)return false;
   const i=cursor*4;pulses[i]=x;pulses[i+1]=y;pulses[i+2]=0;pulses[i+3]=Math.min(1,strength);
   cursor=(cursor+1)%capacity;return true;
  },
  tick(dt){if(!Number.isFinite(dt)||dt<=0)return;for(let i=0;i<pulses.length;i+=4){if(pulses[i+3]===0)continue;pulses[i+2]+=dt;if(pulses[i+2]>=1.15)pulses[i+3]=0;}},
  clear(){pulses.fill(0);cursor=0;}
 };
}
export const CHOREOGRAPHIES=Object.freeze({classic:0,orbit:1,gentle:2,journey:3,portrait:4});
export function normalizeDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return '';
 const [y,m,d]=value.split('-').map(Number);if(y<1900||y>2199)return '';
 const date=new Date(Date.UTC(y,m-1,d));return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d?value:'';
}
export function anniversaryInfo(value,now=new Date()){
 const date=normalizeDate(value);if(!date||!Number.isFinite(now.getTime()))return null;
 const [y,m,d]=date.split('-').map(Number);
 const days=Math.round((Date.UTC(y,m-1,d)-Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()))/86400000);
 return {date,days,text:days>0?'距星愿日 '+days+' 天':days<0?'星光相伴 '+(-days)+' 天':'今天是星愿日'};
}

// CPU reference for the same triangular star sampling used in the vertex shader.
export function starPoint(sector,edge,area,radius=1){
 const i=Math.max(0,Math.min(9,Math.floor(sector)));
 const a=i*Math.PI/5+Math.PI/2,b=(i+1)*Math.PI/5+Math.PI/2;
 const r0=i%2===0?1:.42,r1=i%2===0?.42:1;
 const t=Math.max(0,Math.min(1,edge)),s=Math.sqrt(Math.max(0,Math.min(1,area)))*radius;
 return [(Math.cos(a)*r0*(1-t)+Math.cos(b)*r1*t)*s,(Math.sin(a)*r0*(1-t)+Math.sin(b)*r1*t)*s];
}
