import * as THREE from '../vendor/three.module.js';
import {pulseGLSL,occlusionGLSL} from './luobu-motion.v21.0.mjs';
import {heartVolume} from './luobu-volume.v21.0.mjs';
import { COUNT, LOVE_TEXT, createTextPositions } from './luobu-core.v7.7.mjs';

function sampleMessage(message = LOVE_TEXT) {
    const canvas = document.createElement('canvas');
    canvas.width = 1220; canvas.height = 300;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('无法建立文字画布');
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 194px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
    ctx.fillText(message, canvas.width/2, canvas.height/2 + 4, 1120);
    const pixels = ctx.getImageData(0,0,canvas.width,canvas.height).data, points = [];
    for(let y=0;y<canvas.height;y+=4) for(let x=0;x<canvas.width;x+=4)
        if(pixels[(y*canvas.width+x)*4+3]>100) points.push([x,y]);
    return createTextPositions(points,canvas.width,canvas.height,COUNT);
}

export function createVisuals(renderer, initialScale, initialMessage = LOVE_TEXT) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050510);
    const data = heartVolume(COUNT);
    let {positions:textPos,halfWidth:textHalfWidth} = sampleMessage(initialMessage);
    const geo = new THREE.BufferGeometry();
    for (const [name,array,stride] of [
        ['position',data.position,3], ['normal',data.normal,3], ['aShell',data.shell,1], ['aBurstOffset',data.burstOffset,3], ['aTextPosition',textPos,3],
        ['color',data.color,3], ['size',data.size,1], ['aSeed',data.seed,1], ['aDelay',data.delay,1], ['aPortraitPosition',new Float32Array(COUNT*3),3], ['aPortraitColor',new Float32Array(COUNT*3),3], ['aPortraitRadius',new Float32Array(COUNT).fill(1),1]
    ]) geo.setAttribute(name,new THREE.BufferAttribute(array,stride));
    geo.computeBoundingSphere();
const heartU = {
    heartDepth:{value:null}, visibilityMix:{value:0},
    uPulsePhase:{value:0}, uBeatStrength:{value:0},
    uViewHeight:{value:renderer.domElement.height/renderer.getPixelRatio()}, uFocusShift:{value:0},
    uTime: { value: 0 }, uPhase: { value: 0 }, uProgress: { value: 0 },
    uFlash: { value: 0 }, uEnergy: { value: 0 }, uTextGlow: { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() }, uHeartScale: { value: initialScale },
    uPortraitHeight:{value:8}, uPortraitPointSize:{value:2}, uPortraitStyle:{value:0},
    uChoreography:{value:0}, uRippleAspect:{value:1}, uRipples:{value:new Float32Array(16)},
    uThemeMix: { value: 0 }, uTopColor: { value: new THREE.Vector3(0.01,0.80,1) },
    uBottomColor: { value: new THREE.Vector3(1,0.42,0.72) }, uTextTint: { value: new THREE.Vector3(1,0.68,0.91) }
};

const heartMat = new THREE.ShaderMaterial({
    uniforms: heartU,
    transparent: true,
    depthWrite: false,
    // Premultiplied RGB: classic fragments keep destination color; portrait fragments use source-over.
    blending: THREE.CustomBlending, blendEquation:THREE.AddEquation,
    blendSrc:THREE.OneFactor, blendDst:THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha:THREE.OneFactor, blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
        attribute float size; attribute vec3 color; attribute vec3 aBurstOffset;
        attribute float aShell; uniform float uViewHeight, uPulsePhase, uBeatStrength;
        ${pulseGLSL}
        ${occlusionGLSL}
        attribute vec3 aTextPosition; attribute float aSeed; attribute float aDelay;
        attribute vec3 aPortraitPosition; attribute vec3 aPortraitColor; attribute float aPortraitRadius;
        varying vec3 vC; varying float vGlint, vMist, vBody; varying float vSpark; varying vec3 vPortraitColor; varying float vPortraitMix;
        uniform float uFocusShift; varying float vBlur; uniform float uPortraitHeight; uniform float uPortraitPointSize;
        uniform float uTime; uniform float uPhase; uniform float uProgress;
        uniform float uFlash; uniform float uEnergy; uniform float uTextGlow; uniform float uPixelRatio; uniform float uHeartScale;
        uniform float uThemeMix; uniform vec3 uTopColor; uniform vec3 uBottomColor;
        uniform float uChoreography; uniform float uRippleAspect; uniform vec4 uRipples[4];
        float easeOutCubic(float t) { return 1.0 - pow(1.0 - t, 3.0); }
        float easeInOutCubic(float t) { return t < 0.5 ? 4.0*t*t*t : 1.0 - pow(-2.0*t + 2.0, 3.0) / 2.0; }
        float smoother(float t){return t*t*t*(t*(t*6.0-15.0)+10.0);}
        mat2 rot(float a) { float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
        float hashSeed(float n){return fract(sin(n*91.3458+17.13)*47453.5453);}
        vec3 galaxyTarget(){
            float r=pow(max(aDelay,0.001),0.68);
            float theta=floor(aSeed*3.0)*2.0943951 + r*5.4 + (hashSeed(aSeed+aDelay)-0.5)*(0.45+0.55*r);
            float radius=16.0*uHeartScale;
            return vec3(cos(theta)*r*radius,sin(theta)*r*radius*0.72,(hashSeed(aSeed*2.0+aDelay)-0.5)*(0.5+0.3*r));
        }
        vec3 starTarget(){
            float sector=min(9.0,floor(aSeed*10.0));
            float a=sector*0.62831853+1.57079633,b=a+0.62831853;
            float outer=1.0-step(0.5,mod(sector,2.0));
            vec2 v0=vec2(cos(a),sin(a))*mix(0.42,1.0,outer);
            vec2 v1=vec2(cos(b),sin(b))*mix(1.0,0.42,outer);
            vec2 p=mix(v0,v1,aDelay)*sqrt(hashSeed(aSeed+aDelay*3.7))*15.0*uHeartScale;
            return vec3(p,(hashSeed(aSeed*3.1+aDelay)-0.5)*0.35);
        }
        void main() {
            float colorHeight = clamp((position.y + 17.0) / 30.0, 0.0, 1.0);
            vec3 paletteColor = mix(uBottomColor,uTopColor,smoothstep(0.0,1.0,colorHeight)) * (1.25 + 0.5*aSeed);
            vC = mix(color,paletteColor,uThemeMix);
            vSpark = step(.86,aSeed);
            // Impulses arrive at the apex and crown at different times.
            // The front and rear skins breathe more deeply along Z.
            vec3 heartPosition = position * uHeartScale;
            float beat=0.;
            if (uBeatStrength>0.) {
                float travel=clamp(.04*length(position.xy+vec2(0.,2.))+.007*(position.y+17.),0.,1.);
                beat=uBeatStrength*pulseAt(uPulsePhase,travel);
                vec3 rest=position+vec3(0.,2.,0.);
                heartPosition += uHeartScale*beat*(rest*vec3(.043,.050,.096)+normal*.078);
            }
            bool portrait=uChoreography>3.5;
            bool journey=uChoreography>2.5 && uChoreography<3.5;
            bool gentle=uChoreography>1.5 && uChoreography<2.5;
            vec3 burstPosition=journey ? galaxyTarget() : heartPosition+aBurstOffset*(gentle?.52:1.);
            vec3 p=heartPosition;
            float burstMix=0.;
            vPortraitMix=0.;
            vPortraitColor=aPortraitColor;
            vec3 portraitPosition=aPortraitPosition*uPortraitHeight;
            if (uPhase > 1.5 && uPhase < 2.5) {
                float localP = clamp((uProgress - aDelay * 0.13) / 0.87, 0.0, 1.0);
                burstMix = easeOutCubic(localP); p = mix(heartPosition, burstPosition, burstMix);
                if(portrait){float m=smoother(clamp((uProgress-aDelay*.09)/.91,0.0,1.0));p=mix(heartPosition,portraitPosition,m);p+=aBurstOffset*.22*sin(m*3.14159265);vPortraitMix=m;}
                if(uChoreography > 0.5 && uChoreography < 1.5) p.xz = rot(sin(burstMix * 3.14159265) * (2.0 + aSeed * 1.8)) * p.xz;
            } else if (uPhase > 2.5 && uPhase < 3.5) {
                burstMix = 1.0; p = burstPosition;
                float drift = sin(uTime * (1.5 + aSeed) + aSeed * 19.0) * 0.08;
                if(portrait){p=portraitPosition;vPortraitMix=1.0;}
                else if(journey){float m=easeInOutCubic(clamp((uProgress-0.2)/0.65,0.0,1.0));p=mix(burstPosition,starTarget(),m);p.z+=sin(m*3.14159265)*(aSeed-0.5)*0.7;}
                else p += normalize(burstPosition + vec3(0.01)) * drift;
            } else if (uPhase > 3.5 && uPhase < 4.5) {
                float localP = clamp((uProgress - aDelay * 0.12) / 0.88, 0.0, 1.0);
                float m = portrait?smoother(localP):easeInOutCubic(localP); p = mix(portrait ? portraitPosition : journey ? starTarget() : burstPosition, aTextPosition, m);
                if(portrait)vPortraitMix=1.0-m;
                float arc = sin(m * 3.14159265); p.y += arc * (aSeed - 0.5) * 1.5;
                p.xz = rot(arc * (uChoreography > 0.5 && uChoreography < 1.5 ? (2.2 + aSeed * 1.4) : (aSeed - 0.5) * 1.8)) * p.xz;
            } else if (uPhase > 4.5 && uPhase < 5.5) {
                p = aTextPosition; p.z += sin(uTime*2.2 + aSeed*20.0) * 0.055;
            } else if (uPhase > 5.5 && uPhase < 6.5) {
                float localP = clamp((uProgress - aDelay * 0.08) / 0.92, 0.0, 1.0);
                float back = easeInOutCubic(localP); p = mix(aTextPosition, heartPosition, back);
                float swirl = sin(back * 3.14159265); float turns = (0.62 + aSeed * 1.0) * 6.2831853 * (journey ? 0.65 : gentle ? 0.23 : uChoreography > 0.5 ? 1.35 : 1.0);
                p.xz = rot(swirl * turns) * p.xz;
                p.y += sin((back * 3.2 + aSeed * 5.0) * 6.2831853) * swirl * 0.24;
            }
            float hero = vSpark * (0.55 + uEnergy * 1.65);
            float textBoost = uTextGlow * 0.30; vec4 mv = modelViewMatrix * vec4(p, 1.0);
            if(vPortraitMix>0.0){
                // Face the viewer at the portrait endpoint, without perspective skew or a new camera pass.
                vec3 origin=(modelViewMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;
                float localScale=length(modelViewMatrix[0].xyz);
                vec3 projectedPortrait=(modelViewMatrix*vec4(portraitPosition,1.0)).xyz;
                mv.xyz+=vPortraitMix*(origin+portraitPosition*localScale-projectedPortrait);
            }
            float pointScale = 1.0 + uFlash * 0.75 + hero * uEnergy + textBoost;
            float classicSize=min(40.0 * uPixelRatio,size*pointScale*(150.0*uPixelRatio/max(0.5,-mv.z)));
            // Fade the heart lighting out before the portrait and lettering take over.
            float body = uPhase < 1.5 ? 1.0 : uPhase < 2.5 ? 1.0-smoothstep(0.,.65,uProgress)
                         : uPhase > 5.5 ? smoothstep(.45,1.,uProgress) : 0.;
            // Filter the point field against the projected heart size. Front,
            // grazing and back-facing particles carry different amounts of light.
            vBody = body;
            vMist = 0.;
            vGlint = 0.;
            if (body > 0.) {
                vec3 N = normalize(normalMatrix*normal);
                vec3 V = normalize(-mv.xyz);
                float facing = dot(N,V);
                float front = smoothstep(-.22,.32,facing);
                float skin = smoothstep(.84,.986,aShell);
                float depth = (mv.z-modelViewMatrix[3].z)/max(.001,uHeartScale);
                float nearSide = smoothstep(-7.,7.,depth);
                float visible=visibilityAt(projectionMatrix*mv,depth,mix(.55,.12,skin));
                float key = max(0.,dot(N,vec3(-.52,.72,.46)));
                float sheen = pow(max(0.,dot(N,normalize(V+vec3(-.62,.79,.09)))),20.);
                float rim = pow(max(0.,1.-abs(facing)),3.);
                float twinkle = .5+.5*sin(uTime*(1.2+aDelay*1.7)+aSeed*974.+aDelay*73.);
                float wave = beat;
                float dust = .72+.28*twinkle;
                float light = .062+(.29+.65*key+.70*sheen)*front+.46*rim;
                light *= mix(.41,1.,skin)*(.32+.80*nearSide)*dust*(1.+.42*wave);
                vec3 tint = mix(uBottomColor,uTopColor,smoothstep(-15.,11.,position.y));
                vec3 ice = mix(vec3(1.),uTopColor,.32);
                tint = mix(tint,ice,.31*sheen+.18*rim+.11*max(0.,beat));
                if(uThemeMix<.5) tint.g *= 1.-.48*(1.-abs(colorHeight*2.-1.));
                // Warm palettes have more energy in the green channel.
                // Keep the skin's detail through the pulse on rose and gold.
                float luma=dot(tint,vec3(.213,.715,.072));
                light*=1.-.17*smoothstep(.6,.9,luma);
                vC = mix(vC,tint*light*visible,body);

                // The haze uses a sparse subset of these same points. A soft
                // splat glows beyond its neighbours without a full-screen blur.
                float span = uViewHeight*uHeartScale*projectionMatrix[1][1]*16./max(.5,-mv.z);
                float unit = clamp(span/390.,.55,2.1)*uPixelRatio;
                vMist = 1.-step(.145,aSeed);
                vGlint = visible*step(.994,aSeed)*skin*front*(.20+.80*twinkle*twinkle);
                float diameter = unit*(1.28+size*16.+.4*twinkle);
                diameter = mix(diameter,unit*(10.+aDelay*10.),vMist);
                diameter += 11.*unit*vGlint;
                classicSize = mix(classicSize,diameter,body);
            }
            // Approximate a changing circle of confusion only during the camera sweep.
            vBlur=uFocusShift*smoothstep(.45,4.5,abs(mv.z+12.))*(1.-vPortraitMix);
            classicSize*=1.+vBlur*1.45;
            gl_PointSize=mix(classicSize,uPortraitPointSize*uPixelRatio*clamp(aPortraitRadius,.56,1.35),vPortraitMix);
            gl_Position = projectionMatrix * mv;
            // Screen-space wave field stays aligned to the finger at every camera angle.
            if(uPhase < 0.5 && gl_Position.w > 0.001){
                vec2 ndc = gl_Position.xy / gl_Position.w;
                vec2 metric = vec2(max(uRippleAspect,0.1),1.0);
                vec2 shift = vec2(0.0);
                for(int k=0;k<4;k++){
                    vec4 pulse = uRipples[k];
                    if(pulse.w > 0.0){
                        vec2 delta = (ndc-pulse.xy)*metric;
                        float r = length(delta);
                        float age = pulse.z;
                        float radius = age*0.85;
                        float distanceFromWave=(r-radius)*9.0;
                        float band = exp(-distanceFromWave*distanceFromWave);
                        float fade = max(0.0,1.0-age/1.15);
                        float wave = sin((r-radius)*22.0)*band*fade*pulse.w*0.16;
                        shift += delta/max(r,0.025)*wave/metric;
                    }
                }
                gl_Position.xy += clamp(shift,vec2(-0.22),vec2(0.22))*gl_Position.w;
            }
        }`,
    fragmentShader: `
        varying float vBlur; varying vec3 vC; varying float vGlint, vMist, vBody; varying float vSpark; varying vec3 vPortraitColor; varying float vPortraitMix; uniform float uTime; uniform float uFlash;
        uniform float uEnergy; uniform float uTextGlow; uniform float uThemeMix; uniform vec3 uTextTint; uniform float uPortraitStyle;
        void main() {
            float d = distance(gl_PointCoord, vec2(0.5)); if (d > 0.5) discard;
            vec3 bodyLight=vec3(0.);
            if(vBody>0.){
                float hot = 1.-smoothstep(.02,.48,d);
                float halo = exp(-21.*d*d);
                bodyLight = vC*mix(hot*1.30,halo*.094,vMist);
                if(vGlint>0.) {
                    vec2 ray = abs(gl_PointCoord-.5);
                    float crossLight = exp(-min(ray.x,ray.y)*42.)*(1.-smoothstep(.04,.49,d));
                    bodyLight = vC*exp(-54.*d*d)+vec3(1.,.94,.99)*(crossLight*.91+exp(-d*12.))*vGlint;
                }
                bodyLight /= 1.+3.*vBlur;
                if(vBody>=1.){gl_FragColor=vec4(bodyLight,0.); return;}
            }
            float a = 1.0 - smoothstep(0.0, 0.49, d); float g = exp(-d * 6.0);
            float shimmer = 1.02 + sin(uTime*1.5 + vC.r*20.0)*0.04;
            vec3 c = vC + vec3(0.5, 0.25, 0.7)*g*0.55;
            c = mix(c, vec3(1.0, 0.91, 1.0), clamp(uFlash, 0.0, 1.0) * 0.82);
            c += vec3(0.55, 0.20, 0.65) * vSpark * uEnergy * 0.75;
            c = mix(c, mix(vec3(1.0, 0.68, 0.91),uTextTint,uThemeMix) + vec3(g*0.22), clamp(uTextGlow,0.0,1.0)*0.72);
            float classicAlpha=clamp(a*shimmer*(1.0+uEnergy*0.12),0.0,1.0);
            float faithfulAlpha=.90*(1.0-smoothstep(.16,.5,d));
            float dustAlpha=.82*(1.0-smoothstep(.08,.5,d));
            vec3 rgb=clamp(vPortraitColor,0.0,1.0);
            vec3 faithful=rgb*faithfulAlpha;
            vec3 dust=(pow(rgb,vec3(.86))*.8+.035)*dustAlpha;
            // With src=ONE,dst=ONE_MINUS_SRC_ALPHA, the old additive effect has zero coverage.
            // At the portrait endpoint overlapping splats no longer accumulate to white.
            vec3 classic=clamp(c,0.0,1.0)*classicAlpha/pow(1.+1.45*vBlur,2.);
            classic = mix(classic,bodyLight,vBody);
            gl_FragColor=vec4(mix(classic,mix(faithful,dust,uPortraitStyle),vPortraitMix),vPortraitMix*faithfulAlpha*(1.0-uPortraitStyle));
        }`
});

const heart = new THREE.Points(geo, heartMat); heart.position.y = 0.8; scene.add(heart);
heart.renderOrder=1;
heart.onBeforeRender = () => {
    heartU.uViewHeight.value = renderer.domElement.height / renderer.getPixelRatio();
};
heart.frustumCulled = false; // GPU 爆散范围超出静态几何包围球，不能用旧范围剔除。

const SC2 = 900;
const sg = new THREE.BufferGeometry();
const sp = new Float32Array(SC2*3), ss = new Float32Array(SC2), sc = new Float32Array(SC2*3);
for (let n=0; n<SC2; n++) {
    const r = 12+Math.random()*35, ta = Math.random()*Math.PI*2, pa = Math.acos(2*Math.random()-1);
    sp[n*3]=r*Math.sin(pa)*Math.cos(ta); sp[n*3+1]=r*Math.cos(pa)*0.55; sp[n*3+2]=r*Math.sin(pa)*Math.sin(ta)-8;
    ss[n] = 0.015+Math.random()*0.07; const tc = Math.random()*0.4;
    sc[n*3]=0.27+tc*0.26; sc[n*3+1]=0.27+tc*0.13; sc[n*3+2]=0.53+tc*0.47;
}
sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
sg.setAttribute('size', new THREE.BufferAttribute(ss, 1));
sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
const starU = { uGlow: { value: 0 }, uPixelRatio: { value: renderer.getPixelRatio() }, uTint: {value:new THREE.Vector3(1,1,1)} };
const stars = new THREE.Points(sg, new THREE.ShaderMaterial({
    uniforms: starU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; uniform float uGlow; uniform float uPixelRatio; void main(){vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*(1.0+uGlow*0.7)*(110.0*uPixelRatio/max(0.5,-mv.z)); gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec3 vC; uniform float uGlow; uniform vec3 uTint; void main(){float d=distance(gl_PointCoord,vec2(0.5)); if(d>0.5)discard; vec3 c=vC*uTint*(1.0+uGlow*2.1); gl_FragColor=vec4(c,exp(-d*8.0)*(0.4+uGlow*0.24));}`
}));
scene.add(stars);

// Screen-space nebula: two triangles, no inner hole or world-space ring edges.
// Render first among transparent objects so it never masks the particles.
const gu = { uPulse:{value:0},uWave:{value:0},uAspect:{value:1}, uTime: { value: 0 }, uTint: {value:new THREE.Vector3(0.30,0.15,0.70)}, uIntensity:{value:1} };
const gm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: gu,
    transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = vec4(position.xy, 1.0, 1.0);
        }`,
    fragmentShader: `
        varying vec2 vUv;
        uniform float uTime; uniform vec3 uTint; uniform float uIntensity; uniform float uPulse,uWave,uAspect;
        void main() {
            vec2 p = (vUv - vec2(0.5)) * vec2(2.0, 2.6);
            float falloff = exp(-3.0 * dot(p, p));
            float alpha = falloff * (0.065 + 0.005 * sin(uTime * 0.3));
            vec2 q=(vUv-vec2(.5,.54))*vec2(uAspect,1.);
            float wave=length(q)-.05-.44*uWave;
            float halo=exp(-wave*wave*110.)*(1.-uWave)*uPulse;
            float fold=sin(p.x*4.+sin(p.y*3.+uTime*.17)+uTime*.13);
            alpha+=falloff*(.09+.06*fold*fold);
            gl_FragColor = vec4(uTint, (alpha+.105*halo) * uIntensity);
        }`
}));
gm.name = 'ambient-nebula';
gm.frustumCulled = false;
gm.renderOrder = -1000;
scene.add(gm);

// Staggered meteor ribbons, one tiny GPU mesh, no animation allocations.
const meteorCount=14;
const meteorGeo=new THREE.BufferGeometry(),meteorPositions=new Float32Array(meteorCount*18),meteorIds=new Float32Array(meteorCount*6);
const quad=[0,-1,0, 1,-1,0, 1,1,0, 0,-1,0, 1,1,0, 0,1,0];
for(let i=0;i<meteorCount;i++){meteorPositions.set(quad,i*18);meteorIds.fill(i,i*6,i*6+6);}
meteorGeo.setAttribute('position',new THREE.BufferAttribute(meteorPositions,3));
meteorGeo.setAttribute('aMeteorId',new THREE.BufferAttribute(meteorIds,1));
const meteorU={uTime:{value:0},uAspect:{value:1},uTint:{value:new THREE.Vector3(0.72,0.82,1)}};
const meteors=new THREE.Mesh(meteorGeo,new THREE.ShaderMaterial({
    uniforms:meteorU,transparent:true,depthTest:false,depthWrite:false,
    blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide,
    vertexShader:`
        attribute float aMeteorId;uniform float uTime;uniform float uAspect;
        varying vec2 vTail;varying float vLife;
        void main(){
            float cycle=uTime/(4.3+aMeteorId*0.23)+aMeteorId*0.173;
            float life=fract(cycle);
            float activeLife=clamp(life/0.29,0.0,1.0);
            float seed=fract(sin(aMeteorId*89.1+floor(cycle)*19.7+1.0)*43758.5453);
            vec2 aspect=vec2(max(uAspect,0.1),1.0);
            vec2 dir=normalize(vec2(-0.78,-0.62));
            vec2 start=vec2(1.5-seed*1.85,1.12+seed*0.13);
            vec2 head=start+dir*activeLife*2.55/aspect;
            vec2 normal=vec2(-dir.y,dir.x);
            vec2 p=head-dir*(position.x*(0.21+seed*0.19))/aspect+normal*(position.y*0.008)/aspect;
            vTail=vec2(position.x,position.y);
            vLife=sin(activeLife*3.14159265)*step(life,0.29);
            gl_Position=vec4(p,0.99,1.0);
        }`,
    fragmentShader:`
        uniform vec3 uTint;varying vec2 vTail;varying float vLife;
        void main(){float a=pow(1.0-vTail.x,2.2)*(1.0-smoothstep(0.0,1.0,abs(vTail.y)))*vLife*0.68;
            gl_FragColor=vec4(uTint,a);}
    `
}));
meteors.name='meteor-ribbons';meteors.frustumCulled=false;meteors.renderOrder=-900;meteors.visible=false;scene.add(meteors);

const shock = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1.0, 128),
    new THREE.MeshBasicMaterial({ color: 0xffa6ec, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
);
shock.position.set(0, 0.8, 0.25); shock.scale.setScalar(0.05); shock.visible = false; scene.add(shock);

const glowCanvas = document.createElement('canvas'); glowCanvas.width = glowCanvas.height = 128;
const gctx = glowCanvas.getContext('2d'); const grad = gctx.createRadialGradient(64,64,0,64,64,64);
grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.18, 'rgba(255,220,247,.92)');
grad.addColorStop(0.48, 'rgba(255,105,210,.30)'); grad.addColorStop(1, 'rgba(120,70,255,0)');
gctx.fillStyle = grad; gctx.fillRect(0,0,128,128);
const glowTex = new THREE.CanvasTexture(glowCanvas);
const flashSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
flashSprite.position.set(0, 0.8, 1.0); flashSprite.scale.set(0.1,0.1,1); scene.add(flashSprite);


    // Raycasting is CPU-side: keep a non-rendered proxy at the same scale as the shader.
    const hitTarget = new THREE.Points(geo,heartMat);
    function setMessage(message) {
        const sampled=sampleMessage(message);
        const target=geo.getAttribute('aTextPosition');
        target.array.set(sampled.positions);
        target.needsUpdate=true;
        textHalfWidth=sampled.halfWidth;
        return textHalfWidth;
    }
    function setPortrait(portrait){
        const pos=geo.getAttribute('aPortraitPosition'),rgb=geo.getAttribute('aPortraitColor'),radius=geo.getAttribute('aPortraitRadius');
        if(portrait){pos.array.set(portrait.positions);rgb.array.set(portrait.colors);radius.array.set(portrait.radii);}else{pos.array.fill(0);rgb.array.fill(0);radius.array.fill(1);}
        pos.needsUpdate=true;rgb.needsUpdate=true;radius.needsUpdate=true;
    }
    function setAppearance(prefs,theme) {
        heartU.uThemeMix.value=prefs.theme==='classic'?0:1;
        heartU.uTopColor.value.fromArray(theme.top);
        heartU.uBottomColor.value.fromArray(theme.bottom);
        heartU.uTextTint.value.fromArray(theme.text);
        starU.uTint.value.fromArray(theme.star);
        gu.uTint.value.fromArray(theme.nebula); gu.uIntensity.value=prefs.ambient;
        gm.visible=prefs.ambient>0; stars.visible=prefs.stars;
        meteors.visible=Boolean(prefs.meteors);meteorU.uTint.value.fromArray(theme.text);
        if(prefs.theme==='classic')shock.material.color.setHex(0xffa6ec);
        else shock.material.color.setRGB(...theme.text);
    }
    return {scene,heart,heartU,stars,starU,gu,shock,flashSprite,textHalfWidth,hitTarget,setMessage,setAppearance,setPortrait,meteors,meteorU};
}
