// One clock for the live pulse and the film. The negative lobes are
// anticipation and recoil. All four supports close before the next cycle.
export const BEAT_PERIOD = 1.32;
const bump = x => Math.max(0,1-x*x)**3;
export function pulseAt(phase,travel) {
    const t=phase-.20*travel;
    return bump((t-.23)/.16) + .56*bump((t-.51)/.155)
         - .24*bump((t-.10)/.095) - .14*bump((t-.76)/.235);
}

export const pulseGLSL = `
    float bump(float x) {
        float h = max(0.,1.-x*x);
        return h*h*h;
    }
    float pulseAt(float phase, float travel) {
        float t = phase-.20*travel;
        return bump((t-.23)/.16)+.56*bump((t-.51)/.155)
             -.24*bump((t-.10)/.095)-.14*bump((t-.76)/.235);
    }
`;

// Follow the gaze along a shallow arc. Limit recovery from a manual
// orbit in radians per second and take the short way across the seam.
export function followAngle(current,target,dt){
    const delta=target-current;
    const shortest=Math.atan2(Math.sin(delta),Math.cos(delta));
    const step=shortest*(1-Math.exp(-3.4*dt));
    return current+Math.min(.56*dt,Math.max(-.56*dt,step));
}

export function swayCamera(camera,controls,spherical,time,dt){
    const p=camera.position.sub(controls.target);
    spherical.setFromVector3(p);
    spherical.theta=followAngle(spherical.theta,-.59*Math.sin(time*.49),dt);
    spherical.phi=followAngle(spherical.phi,Math.atan2(12,1.2)-.079*Math.sin(time*.98),dt);
    p.setFromSpherical(spherical).add(controls.target);
    camera.lookAt(controls.target);
}

// The offscreen hull is measured in the same units as the particles. Zero
// is reserved for open sky. R8 precision across 48 units is ~0.19 units.
export const occlusionGLSL=`
    uniform sampler2D heartDepth;
    uniform float visibilityMix;
    float visibilityAt(vec4 clip, float depth, float transparency) {
        if(visibilityMix<=0. || clip.w<=0.)return 1.;
        vec2 uv=clip.xy/clip.w*.5+.5;
        float surface=texture2D(heartDepth,uv).r*48.-24.;
        float behind=smoothstep(.5,4.7,surface-depth);
        return 1.-visibilityMix*(1.-transparency)*behind;
    }
`;

// Tail samples are evaluated at earlier times on the same tilted 3D orbit.
// No per-frame upload, history buffer or frame-rate-dependent trail length.
export function createComets(THREE,heart,heartU) {
    const count=1800, attributes=new Float32Array(count*3);
    let seed=714;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let i=0;i<count;i++) {
        const k=i*3;
        attributes[k]=i<2?0:.002+.998*random();
        attributes[k+1]=random();
        attributes[k+2]=(i%2)+random();
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(attributes,3));
    const power={value:0}, clock={value:0};
    const layer=new THREE.Points(geometry,new THREE.ShaderMaterial({
        uniforms:{power,clock,heartDepth:heartU.heartDepth,visibilityMix:heartU.visibilityMix,scaleHeart:heartU.uHeartScale,viewHeight:heartU.uViewHeight,
            pixelRatio:heartU.uPixelRatio,top:heartU.uTopColor,base:heartU.uBottomColor,phase:heartU.uPhase},
        transparent:true, depthTest:false, depthWrite:false, blending:THREE.AdditiveBlending,
        vertexShader:`
            ${occlusionGLSL}
            uniform float power, clock, scaleHeart, viewHeight, pixelRatio, phase;
            uniform vec3 top, base;
            varying vec3 tint;
            varying float light, head;
            void main() {
                float trail = floor(position.z);
                float age = position.x;
                head = 1.-step(.001,age);
                float t = clock*1.08 + .83 + trail*3.14159265 - age*1.82;
                float a = t + .14*sin(t*2.);
                float u=cos(a), v=sin(a);
                float spread=age*(.92+1.85*age);
                float seed=fract(position.z);
                float swirl=position.y*6.2831853+age*6.+clock*.76;
                vec3 p=vec3(17.12*u, -.85 + 5.2*u - 4.45*v, 12.4*v);
                p += vec3(cos(swirl),sin(swirl),.5-seed)*spread*seed;
                p.y += .34*sin(age*8.+clock*1.3)*age;
                vec4 mv=modelViewMatrix*vec4(p*scaleHeart,1.);
                gl_Position=projectionMatrix*mv;
                float span=viewHeight*scaleHeart*projectionMatrix[1][1]*16./max(.5,-mv.z);
                float size=clamp(span/390.,.54,2.)*pixelRatio;
                float halo=step(.82,position.y)*(1.-head);
                gl_PointSize=size*mix(1.38+1.72*seed+halo*9.,26.,head);
                float depth=(mv.z-modelViewMatrix[3].z)/scaleHeart;
                float visibility = mix(.075,1.,smoothstep(-5.5,5.5,depth));
                // A tail is visible outside the silhouette even on the rear half.
                visibility = mix(visibility,visibilityAt(gl_Position,depth,.045),visibilityMix);
                float life=1.-smoothstep(.0,1.,age);
                tint=mix(mix(base,top,trail),vec3(1.),.16+.37*head);
                light=power*visibility*life*mix(.18+.78*seed,1.3,head)*mix(1.,.085,halo);
                if(phase>1.5) light=0.;
            }`,
        fragmentShader:`
            varying vec3 tint;
            varying float light, head;
            void main(){
                vec2 p=abs(gl_PointCoord-.5);
                float d=length(p);
                if(d>.5)discard;
                float a=exp(-18.*d*d);
                if(head>.5){
                    a=a*.38+exp(-160.*d*d)+exp(-min(p.x,p.y)*46.)*(1.-smoothstep(.04,.48,d));
                }
                gl_FragColor=vec4(tint,a*light);
            }`
    }));
    layer.name='twin-comets';
    layer.frustumCulled=false;
    layer.visible=false;
    layer.renderOrder=2;
    heart.add(layer);
    return (time,amount,eco)=>{
        clock.value=time;
        power.value=amount*(eco?1.55:1);
        layer.visible=amount>0;
        geometry.setDrawRange(0,eco?count/2:count);
    };
}
