import * as THREE from '../vendor/three.module.js';
import {depthHull} from './luobu-volume.v21.0.mjs';
import {pulseGLSL} from './luobu-motion.v21.0.mjs';

function makeDepthPass(heartU){
    const {position,index}=depthHull();
    const hull=new THREE.BufferGeometry();
    hull.setAttribute('position',new THREE.BufferAttribute(position,3));
    hull.setIndex(new THREE.BufferAttribute(index,1));
    const material=new THREE.ShaderMaterial({
        side:THREE.DoubleSide,blending:THREE.NoBlending,toneMapped:false,
        uniforms:{scaleHeart:heartU.uHeartScale,phase:heartU.uPulsePhase,strength:heartU.uBeatStrength},
        vertexShader:`
            uniform float scaleHeart, phase, strength;
            varying float frontDistance;
            ${pulseGLSL}
            void main(){
                float travel=clamp(.04*length(position.xy+vec2(0.,2.))+.007*(position.y+17.),0.,1.);
                float beat=strength*pulseAt(phase,travel);
                vec3 p=position+(position+vec3(0.,2.,0.))*vec3(.043,.050,.096)*beat;
                vec4 mv=modelViewMatrix*vec4(p*scaleHeart,1.);
                frontDistance=(mv.z-modelViewMatrix[3].z)/scaleHeart;
                gl_Position=projectionMatrix*mv;
            }`,
        fragmentShader:`
            varying float frontDistance;
            void main(){gl_FragColor=vec4((frontDistance+24.)/48.,0.,0.,1.);}
        `
    });
    const scene=new THREE.Scene();
    scene.background=new THREE.Color(0);
    const mesh=new THREE.Mesh(hull,material);
    mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;
    scene.add(mesh);
    return scene;
}

const vertexShader=`
    varying vec2 sampleUv;
    void main(){
        gl_Position=vec4(position.xy,0.,1.);
        sampleUv=position.xy*.5+.5;
    }
`;
function fullscreen(fragment,uniforms){
    return new THREE.ShaderMaterial({
        depthTest:false,depthWrite:false,toneMapped:false,blending:THREE.NoBlending,
        uniforms,vertexShader,
        fragmentShader:'varying vec2 sampleUv;\n'+fragment
    });
}
function target(depthBuffer=false){
    return new THREE.WebGLRenderTarget(1,1,{depthBuffer,stencilBuffer:false,
        minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:false});
}

// Bright-pass downsampling isolates the sparks. Two soft radii are enough
// for a small halo and a broader wash, without blurring the image itself.
function makeGlow(){
    const source=target(), fine=target(), wide=target(), halo=target();
    const triangle=new THREE.BufferGeometry();
    triangle.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
    const camera=new THREE.Camera();
    const gather=fullscreen(`
        uniform sampler2D image;
        uniform vec2 texel;
        uniform float threshold;
        void main(){
            vec3 sum=vec3(0.);
            for(int i=0;i<4;i++){
                vec2 corner=vec2(mod(float(i),2.),floor(float(i)*.5))-.5;
                vec3 col=texture2D(image,sampleUv+corner*texel).rgb;
                float light=max(col.r,max(col.g,col.b));
                sum+=col*smoothstep(threshold,threshold+.36,light);
            }
            gl_FragColor=vec4(sum*.25,1.);
        }`,{image:{value:source.texture},texel:{value:new THREE.Vector2()},threshold:{value:.13}});
    const soften=fullscreen(`
        uniform sampler2D nearGlow, farGlow;
        uniform vec2 fineStep, wideStep;
        vec3 soft(sampler2D img, vec2 delta){
            vec2 a=vec2(delta.x,delta.y);
            vec2 b=vec2(delta.x,-delta.y);
            return .36*texture2D(img,sampleUv).rgb+
                .16*(texture2D(img,sampleUv+a).rgb+texture2D(img,sampleUv-a).rgb+
                     texture2D(img,sampleUv+b).rgb+texture2D(img,sampleUv-b).rgb);
        }
        void main(){
            vec3 glow=soft(nearGlow,fineStep)*.38+soft(farGlow,wideStep)*.78;
            gl_FragColor=vec4(glow,1.);
        }`,{nearGlow:{value:fine.texture},farGlow:{value:wide.texture},
            fineStep:{value:new THREE.Vector2()},wideStep:{value:new THREE.Vector2()}});
    // Only two lookups per full-resolution pixel. All blur taps above run
    // at a quarter of the width and height or less.
    const blend=fullscreen(`
        uniform sampler2D image, halo;
        uniform float weight;
        void main(){
            vec3 base=texture2D(image,sampleUv).rgb;
            vec3 glow=texture2D(halo,sampleUv).rgb;
            gl_FragColor=vec4(base+(1.-base)*glow*weight,1.);
        }`,{image:{value:source.texture},halo:{value:halo.texture},weight:{value:1}});
    const quad=new THREE.Mesh(triangle,gather);
    quad.frustumCulled=false;
    const pass=new THREE.Scene();pass.add(quad);
    let width=0,height=0;
    function resize(w,h){
        if(width===w && height===h)return;
        width=w;height=h;
        source.setSize(w,h);
        fine.setSize(Math.max(1,Math.ceil(w/4)),Math.max(1,Math.ceil(h/4)));
        wide.setSize(Math.max(1,Math.ceil(w/12)),Math.max(1,Math.ceil(h/12)));
        halo.setSize(fine.width,fine.height);
        soften.uniforms.fineStep.value.set(.86/fine.width,.86/fine.height);
        soften.uniforms.wideStep.value.set(1.1/wide.width,1.1/wide.height);
    }
    return {
        begin(renderer){
            resize(renderer.domElement.width,renderer.domElement.height);
            renderer.setRenderTarget(source);
        },
        finish(renderer,weight){
            quad.material=gather;
            gather.uniforms.image.value=source.texture;
            gather.uniforms.texel.value.set(2/width,2/height);
            gather.uniforms.threshold.value=.11;
            renderer.setRenderTarget(fine);renderer.render(pass,camera);
            gather.uniforms.image.value=fine.texture;
            gather.uniforms.texel.value.set(1.78/fine.width,1.78/fine.height);
            gather.uniforms.threshold.value=-.32;
            renderer.setRenderTarget(wide);renderer.render(pass,camera);
            quad.material=soften;
            renderer.setRenderTarget(halo);renderer.render(pass,camera);
            quad.material=blend;
            blend.uniforms.weight.value=weight;
            renderer.setRenderTarget(null);renderer.render(pass,camera);
        },
        dispose(){
            source.dispose();fine.dispose();wide.dispose();halo.dispose();
            triangle.dispose();blend.dispose();gather.dispose();soften.dispose();
        }
    };
}

export function createOptics(renderer,visuals,camera){
    const {scene,heart,heartU}=visuals;
    const canSample=renderer.capabilities.maxVertexTextures>0;
    let depthScene=null,depthMap=null,glow=null;
    let failed=false;
    const background=scene.background;
    const displayBackground=background.clone().convertLinearToSRGB();
    function release(){
        if(glow){glow.dispose();glow=null;}
        if(depthScene){
            depthScene.children[0].geometry.dispose();
            depthScene.children[0].material.dispose();
            depthScene=null;depthMap.dispose();depthMap=null;
            heartU.heartDepth.value=null;
        }
        heartU.visibilityMix.value=0;
    }
    function draw(mode,amount){
        heartU.visibilityMix.value=0;
        if(failed||!canSample||mode==='clear'||amount<=0){
            if(mode==='clear' && depthMap)release();
            renderer.render(scene,camera);
            return 'clear';
        }
        try{
            if(!depthScene){
                depthScene=makeDepthPass(heartU);
                depthMap=target(true);
                heartU.heartDepth.value=depthMap.texture;
            }
            const {width,height}=renderer.domElement;
            const ratio=Math.min(.46,600/Math.max(width,height));
            depthMap.setSize(Math.max(1,Math.round(width*ratio)),Math.max(1,Math.round(height*ratio)));
            heart.updateMatrixWorld(true);
            const proxy=depthScene.children[0];
            proxy.matrix.copy(heart.matrixWorld);proxy.matrixWorldNeedsUpdate=true;
            renderer.setRenderTarget(depthMap);renderer.render(depthScene,camera);
            heartU.visibilityMix.value=amount;
            if(mode==='glow' && width*height<=3200000) {
                glow??=makeGlow();
                glow.begin(renderer);
                scene.background=displayBackground;
                renderer.render(scene,camera);
                scene.background=background;
                glow.finish(renderer,amount);
                return 'glow';
            }
            if(glow){glow.dispose();glow=null;}
            renderer.setRenderTarget(null);renderer.render(scene,camera);
            return 'depth';
        }catch(error){
            scene.background=background;
            renderer.setRenderTarget(null);
            release();failed=true;
            console.warn('光效暂不可用，已恢复直接绘制',error);
            renderer.render(scene,camera);
            return 'clear';
        }
    }
    return {draw,release};
}
