// A continuous closed surface in the original 32-unit heart frame.
// At each x, the old outline has two solutions for cos(t). Their average
// gives the spine of a tapered, oval cross-section running from tip to crown.
const slices = 224, segments = 144;
const sections = [];
const cdf = new Float64Array(slices * segments);
const da = 2 * Math.PI / segments;

function section(t) {
    const x = Math.sin(t), east = Math.max(0, Math.cos(t));
    const xx = x*x;
    // Soften the singular derivative of the analytic cusp over ~0.45 units.
    const q = Math.max(0, 1 - xx * Math.pow(1.0008 / (xx + .0008), 2/3));
    return {
        x:16*x,
        middle:4 - 2*q - 8*q*q,
        height:Math.sqrt(q)*(19 - 8*q),
        depth:8.2*east
    };
}

// Cache a surface-area distribution, not a cloud of vertices. The same
// distribution works at every resolution, with fresh sub-cell samples.
function prepare() {
    for (let i=0; i<=slices; i++) sections.push(section(Math.PI*(i/slices - .5)));
    let area = 0;
    for (let i=0; i<slices; i++) {
        const a=sections[i], b=sections[i+1];
        for (let j=0; j<segments; j++) {
            const theta = (j+.5)*da;
            const c=Math.cos(theta), s=Math.sin(theta);
            const dx=b.x-a.x, dy=b.middle-a.middle + (b.height-a.height)*c;
            const dz=(b.depth-a.depth)*s*(1+.22*c);
            const ya=-(a.height+b.height)*.5*s;
            const za=(a.depth+b.depth)*.5*(c+.22*(2*c*c-1));
            area += Math.hypot(dz*ya - dy*za, dx*za, -dx*ya);
            cdf[i*segments+j] = area;
        }
    }
}

// A coarse closed hull is used *only* in the offscreen visibility pass.
// No triangles contribute colour to the final image. All displayed detail
// is still carried by the 50,000 particles.
export function depthHull() {
    if (!sections.length) prepare();
    const rings=slices/2, width=segments/3;
    const position=new Float32Array((rings+1)*width*3);
    const index=new Uint16Array(rings*width*6);
    for(let i=0;i<=rings;i++){
        const sec=sections[2*i];
        for(let j=0;j<width;j++){
            const a=2*Math.PI*j/width, c=Math.cos(a), s=Math.sin(a);
            const k=i*width+j, next=i*width+(j+1)%width;
            position[3*k]=sec.x;
            position[3*k+1]=sec.middle+sec.height*c;
            position[3*k+2]=sec.depth*s*(1+.22*c);
            if(i<rings){
                index.set([k,next,k+width,next,next+width,k+width],k*6);
            }
        }
    }
    return {position,index};
}

export function heartVolume(count,random=Math.random) {
    if (!Number.isSafeInteger(count) || count < 1) throw new RangeError('Invalid particle count');
    if (!sections.length) prepare();
    const position=new Float32Array(count*3), normal=new Float32Array(count*3);
    const shell=new Float32Array(count), color=new Float32Array(count*3);
    const size=new Float32Array(count), seed=new Float32Array(count), delay=new Float32Array(count);
    const burstOffset=new Float32Array(count*3);
    // Shuffle indices, so that portrait assignment and every preview stride
    // cover both lobes. Each equal area stratum contributes exactly one point.
    const order=new Uint32Array(count);
    for(let i=0;i<count;i++) {
        const j=Math.floor(random()*(i+1));
        order[i]=order[j]; order[j]=i;
    }
    let cell=0;
    for(let n=0;n<count;n++) {
        const target=(n+random())/count*cdf[cdf.length-1];
        while(cell<cdf.length-1 && cdf[cell]<target) cell++;
        const col=Math.floor(cell/segments), a=sections[col], b=sections[col+1];
        const u=random(), theta=(cell%segments+random())*da;
        const c=Math.cos(theta), s=Math.sin(theta);
        const h=a.height+(b.height-a.height)*u;
        const d=a.depth+(b.depth-a.depth)*u;
        const x=a.x+(b.x-a.x)*u;
        const y=a.middle+(b.middle-a.middle)*u+h*c;
        const z=d*s*(1+.22*c);
        // Outward normal from the two local tangents.
        const dx=b.x-a.x, dy=b.middle-a.middle+(b.height-a.height)*c;
        const dz=(b.depth-a.depth)*s*(1+.22*c);
        const ya=-h*s, za=d*(c+.22*(2*c*c-1));
        const nx=dz*ya-dy*za, ny=dx*za, nz=-dx*ya;
        const inv=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);
        const i=order[n], k=3*i;
        normal[k]=nx*inv; normal[k+1]=ny*inv; normal[k+2]=nz*inv;
        // A thin luminous skin and a lower-density volume inside it.
        const r=random();
        const layer=r<.74 ? .976+random()*.028 : .20+.76*Math.cbrt(random());
        shell[i]=layer;
        position[k]=x*layer;
        position[k+1]=(y+2)*layer-2;
        position[k+2]=z*layer;
        const v=Math.max(0,Math.min(1,(y+17)/29));
        const power=1.18+.45*random();
        color[k]=(1-.91*v)*power;
        color[k+1]=(.33+.44*v)*power;
        color[k+2]=(.68+.32*v)*power;
        size[i]=.04+.048*random()**2;
        seed[i]=random(); delay[i]=random();
        const len=Math.sqrt(x*x+y*y+z*z)||1;
        const bx=x/len+(random()-.5)*.86, by=y/len+(random()-.42)*.88, bz=z/len+(random()-.5)*1.18;
        const distance=(4.6+random()*8.2)/(Math.sqrt(bx*bx+by*by+bz*bz)||1);
        burstOffset[k]=bx*distance; burstOffset[k+1]=by*distance+random()*1.35; burstOffset[k+2]=bz*distance;
    }
    return {position,normal,shell,burstOffset,color,size,seed,delay};
}
