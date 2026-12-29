// Two soft impulses, separated by 230 ms, with a resting interval.
export function heartbeat(t) {
    const phase=t%1.22;
    return Math.exp(-(((phase-.18)/.075)**2))+.59*Math.exp(-(((phase-.41)/.09)**2));
}

export function createGalaxy(THREE,scene,heartU,gu) {
    const time={value:0}, aspect={value:1}, strength={value:0};
    const common={t:time,aspect,dpr:heartU.uPixelRatio,tint:heartU.uTextTint,power:strength,scaleHeart:heartU.uHeartScale};
    function layer(name,count,order,vertexShader,fragmentShader) {
        const geometry=new THREE.BufferGeometry();
        const data=new Float32Array(count*3);
        let state=293;
        for(let i=0;i<data.length;i++){
            state=(Math.imul(1664525,state)+1013904223)>>>0;
            data[i]=state/4294967296;
        }
        geometry.setAttribute('position',new THREE.BufferAttribute(data,3));
        const obj=new THREE.Points(geometry,new THREE.ShaderMaterial({
            uniforms:common,transparent:true,depthWrite:false,depthTest:false,
            blending:THREE.AdditiveBlending,
            vertexShader:'uniform float t,aspect,dpr,power,scaleHeart; varying float light;\n'+vertexShader,
            fragmentShader:'uniform vec3 tint; varying float light;\n'+fragmentShader
        }));
        obj.name=name;obj.frustumCulled=false;obj.renderOrder=order;obj.visible=false;
        scene.add(obj);
        return obj;
    }
    const soft=`
        void main(){
            vec2 p=gl_PointCoord-.5;
            float a=exp(-19.*dot(p,p))*(1.-smoothstep(.35,.5,length(p)));
            gl_FragColor=vec4(mix(vec3(.42,.59,1.),tint,.52),a*light);
        }`;
    // Inclined logarithmic arms, with a diffuse dust population between the stars.
    const galaxy=layer('spiral-dust',4400,-970,`
        void main(){
            float r=.06+position.x*1.48;
            float angle=3.141593*step(.5,position.y)+log(r)*2.9+fract(position.y*2.)*1.1+t*.046/(.6+r);
            vec2 p=vec2(cos(angle),sin(angle)*.34)*r;
            p.y+=(position.z-.5)*.19;
            p=mat2(.91,.414,-.414,.91)*p;
            p.x/=max(aspect,.15);
            p+=vec2(.34,.39);
            float haze=step(.88,position.z);
            gl_Position=vec4(p,.99,1.);
            gl_PointSize=dpr*mix(1.4+position.z*2.6,22.+r*9.,haze);
            light=power*(1.-smoothstep(1.,1.54,r))*mix(.35,.023,haze)*(.84+.16*sin(t+position.x*172.));
        }`,soft);
    const petals=layer('rose-petals',220,2,`
        varying float roll;
        void main(){
            float a=position.x*6.2831853;
            float cycle=fract(t/9.+position.y*.22);
            float fall=cycle*1.65;
            float gather=smoothstep(.26,.69,cycle);
            vec3 drift=vec3((position.x-.5)*42.+2.7*sin(a+fall*6.),26.-fall*46.,position.z*6.-3.);
            vec3 target=vec3(16.*pow(abs(sin(a)),3.)*sign(sin(a)),
                13.*cos(a)-5.*cos(2.*a)-2.*cos(3.*a)-cos(4.*a),position.z-.5);
            vec3 p=mix(drift,target*1.05,gather)*scaleHeart;
            roll=a+fall*5.;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
            gl_PointSize=dpr*(8.+position.z*12.)*(1.-.48*gather);
            light=smoothstep(0.,.12,cycle)*(1.-smoothstep(.8,1.,cycle));
        }`,`
        varying float roll;
        void main(){
            vec2 p=gl_PointCoord-.5;
            p=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*p;
            p.x/=.55+.36*abs(cos(roll*1.7));
            p.y+=.36*abs(p.x);
            float edge=length(vec2(p.x*1.2,p.y-.06));
            float a=1.-smoothstep(.32,.41,edge);
            gl_FragColor=vec4(mix(vec3(.75,.015,.12),vec3(1.,.55,.67),smoothstep(-.32,.32,p.y)),a*light);
        }`);
    petals.position.y=.8;
    const trail=layer('fingertip-dust',96,3,`
        void main(){
            float age=t-position.z;
            float seed=fract(position.x*743.+position.y*37.);
            vec2 p=position.xy+vec2(sin(seed*56.)/aspect,cos(seed*56.)+.45)*age*.076;
            gl_Position=vec4(p,0.,1.);
            light=1.-smoothstep(0.,.65,age);
            gl_PointSize=dpr*(3.+seed*8.)*light+1.;
        }`,soft);
    const samples=trail.geometry.attributes.position;
    let cursor=0,last=-1,px=0,py=0;
    function clear(){
        cursor=0;last=-1;trail.visible=false;trail.geometry.setDrawRange(0,0);
    }
    function trace(x,y){
        const now=time.value;
        const steps=last<0||now-last>.14?1:Math.min(10,Math.ceil(Math.hypot(x-px,y-py)*100));
        for(let i=1;i<=steps;i++)samples.setXYZ(cursor++%96,px+(x-px)*i/steps,py+(y-py)*i/steps,now);
        px=x;py=y;last=now;samples.needsUpdate=true;
        trail.geometry.setDrawRange(0,Math.min(96,cursor));trail.visible=true;
    }
    function update(el,prefs,quiet,idle,ratio) {
        time.value=quiet?0:el;aspect.value=ratio;
        strength.value=gu.uIntensity.value;
        galaxy.visible=prefs.stars&&strength.value>0;
        galaxy.geometry.setDrawRange(0,prefs.quality==='eco'?1450:4400);
        petals.visible=idle&&!quiet&&prefs.theme==='rose';
        if(last>=0&&(quiet||!idle||el-last>.65))clear();
    }
    return {update,trace,clear,petals,trail};
}
