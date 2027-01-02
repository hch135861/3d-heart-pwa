try {
const [{mountCinema,celebrate},{createGalaxy},{createOptics},{BEAT_PERIOD,createComets,swayCamera},THREE, { OrbitControls }, core, { createVisuals }, preference, { mountStudio }, interaction, {createSoundEngine}, {createFilmRecorder}, portraitModule] = await Promise.all([
    import('./luobu-cinema.v21.0.mjs'), import('./luobu-galaxy.v8.0.mjs'), import('./luobu-optics.v21.0.mjs'), import('./luobu-motion.v21.0.mjs'), import('../vendor/three.module.js'), import('../vendor/OrbitControls.js'),
    import('./luobu-core.v7.7.mjs'), import('./luobu-scene.v21.0.mjs'),
    import('./luobu-preferences.v21.0.mjs'), import('./luobu-studio.v21.0.mjs'),
    import('./luobu-interaction.v7.7.mjs'), import('./luobu-audio.v7.7.mjs'), import('./luobu-film.v9.0.mjs'), import('./luobu-portrait.v9.0.mjs')
]);
const { COUNT, LOVE_TEXT, clamp01, createFrameClock, heartScaleForViewport } = core;
// Fonts are local; a stalled FontFaceSet must not block startup indefinitely.
if (document.fonts) await Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 1200))]);
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
let storage=null; try { storage=window.localStorage; } catch {}
const {THEMES,loadPreferences,normalizePreferences,effectiveReducedMotion,qualityProfile}=preference;
let prefs=loadPreferences(storage);
let hasSavedPreferences=false;try{hasSavedPreferences=Boolean(storage?.getItem(preference.STORAGE_KEY));}catch{}
const {samplePortrait,portraitLayout,readPortraitFile,loadPortrait,loadBuiltinPortrait,resolvePortraitPreset,cropPortraitRaster,savePortrait,clearPortrait}=portraitModule;
let reducedMotion=effectiveReducedMotion(prefs,motionQuery.matches);
const coarsePointer = matchMedia('(pointer: coarse)').matches;
let profile=qualityProfile(prefs.quality,coarsePointer,devicePixelRatio);
let pixelRatioCap=profile.cap;
const rotateEnabled=()=>!reducedMotion && prefs.rotate && prefs.gesture==='orbit';
const {createRippleBank,CHOREOGRAPHIES,anniversaryInfo}=interaction;
const ripple=createRippleBank();const sound=createSoundEngine(),previewSound=createSoundEngine();sound.setEnabled(prefs.sound);
document.body.dataset.motion = reducedMotion ? 'reduced' : 'full';
const BASE_CAMERA_DISTANCE = Math.hypot(12, 1.2);
const replayButton = document.getElementById('replay');
const resetButton = document.getElementById('reset-view');
const pauseButton = document.getElementById('pause');
const storyStatus = document.getElementById('story-status');

const camera = new THREE.PerspectiveCamera(50, Math.max(1, innerWidth) / Math.max(1, innerHeight), 0.1, 100);
camera.position.set(0, 1.5, 12);

const renderer = new THREE.WebGLRenderer({ antialias: !coarsePointer, alpha: false, powerPreference: 'default' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, pixelRatioCap));
renderer.setSize(Math.max(1,innerWidth), Math.max(1,innerHeight), false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.5;
document.body.appendChild(renderer.domElement);
renderer.domElement.tabIndex = 0;
renderer.domElement.setAttribute('role', 'img');
renderer.domElement.setAttribute('aria-label', '送给洛布的三维粒子爱心。拖动旋转，按回车播放心意。');

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = !reducedMotion;
controls.dampingFactor = 0.08;
const AUTO_ROTATE_SPEED = 1.55;
const swing = new THREE.Spherical();
let motionTime = 0, swayTime = 0;
controls.autoRotate = rotateEnabled();
controls.autoRotateSpeed = prefs.turn==='sway'?0:AUTO_ROTATE_SPEED;
controls.minDistance = 3.5;
controls.maxDistance = 60;
controls.enablePan = false;
controls.enableRotate=prefs.gesture==='orbit'||reducedMotion;
controls.target.set(0, 0.3, 0);
controls.update();

document.body.dataset.particles = String(COUNT);
const scaleForScreen = () => heartScaleForViewport(innerWidth, innerHeight, camera.fov, BASE_CAMERA_DISTANCE);
const visuals=createVisuals(renderer,scaleForScreen());
const {scene,heart,heartU,starU,stars,gu,shock,flashSprite,textHalfWidth:initialTextHalfWidth,hitTarget,setMessage,setAppearance,setPortrait,meteors,meteorU} = visuals;
const sky=createGalaxy(THREE,scene,heartU,gu);
const optics=createOptics(renderer,visuals,camera);
function renderWorld(){
    const mode=prefs.quality==='eco'?'clear':prefs.optics;
    const phase=heartU.uPhase.value;
    const progress=heartU.uProgress.value;
    const mix=phase===0?1:phase===1?1-smootherStep(progress):phase===6?smootherStep((progress-.77)/.23):0;
    const rendered=optics.draw(mode,mix);
    if(document.body.dataset.optics!==rendered){
        document.body.dataset.optics=rendered;
        if(phase===0)updateSummary();
    }
}
const comets=createComets(THREE,heart,heartU);
let textHalfWidth=initialTextHalfWidth;
let portraitData=null, portraitPersisted=false,portraitSource='none',activePortraitPreset='none';
const portraitRasters={rose:null,cutout:null,local:null};
const portraitMode=()=>prefs.choreography==='portrait'&&Boolean(portraitData);
function layoutPortrait(){
    if(!portraitData)return;
    const layout=portraitLayout(innerWidth,innerHeight,camera.fov,BASE_CAMERA_DISTANCE,portraitData.aspect,portraitData.coverage,COUNT,prefs.portraitStyle);
    heartU.uPortraitHeight.value=layout.height;heartU.uPortraitPointSize.value=layout.pointSize;
    heartU.uPortraitStyle.value=prefs.portraitStyle==='stardust'?1:0;
}
function installPortrait(raster,preset='local',crop=prefs.portraitCrop){
    const framed=cropPortraitRaster(raster,crop);
    const sampled=samplePortrait(framed.rgba,framed.width,framed.height,COUNT,undefined,framed.focus);
    setPortrait(sampled);portraitData={aspect:sampled.aspect,coverage:sampled.coverage};
    activePortraitPreset=preset;portraitSource=preset==='local'?'local':'builtin';layoutPortrait();
    document.body.dataset.portraitReady='true';document.body.dataset.portraitSource=portraitSource;
    document.body.dataset.portraitPreset=preset;document.body.dataset.portraitFrame=framed.width+'x'+framed.height;
}
function clearActivePortrait(){
    portraitData=null;portraitSource='none';activePortraitPreset='none';setPortrait(null);
    document.body.dataset.portraitReady='false';document.body.dataset.portraitSource='none';
    document.body.dataset.portraitPreset='none';delete document.body.dataset.portraitFrame;
}
try{
    const [local,rose,cutout]=await Promise.all([loadPortrait(storage),loadBuiltinPortrait('rose'),loadBuiltinPortrait('cutout')]);
    Object.assign(portraitRasters,{local,rose,cutout});portraitPersisted=Boolean(local);
    for(let attempt=0;attempt<3&&!portraitData;attempt++){
        const key=resolvePortraitPreset(prefs.portraitPreset,portraitRasters);
        if(key==='none')break;
        try{installPortrait(portraitRasters[key],key);}
        catch(error){portraitRasters[key]=null;console.warn('Portrait preset unavailable',error);}
    }
    if(portraitData){
        if(prefs.portraitPreset!=='auto'&&prefs.portraitPreset!==activePortraitPreset)prefs={...prefs,portraitPreset:'auto'};
        if(!hasSavedPreferences)prefs={...prefs,choreography:'portrait',portraitHold:8};
    }
}catch(error){console.warn('Portrait presets unavailable',error);}
if(!portraitData){clearActivePortrait();if(prefs.choreography==='portrait')prefs={...prefs,choreography:'classic',portraitPreset:'auto'};}
if(prefs.message!==LOVE_TEXT){
    try{textHalfWidth=setMessage(prefs.message);}catch{prefs={...prefs,message:LOVE_TEXT};preference.savePreferences(storage,prefs);}
}
setAppearance(prefs,THEMES[prefs.theme]);
heartU.uRipples.value=ripple.pulses;heartU.uRippleAspect.value=camera.aspect;heartU.uChoreography.value=CHOREOGRAPHIES[prefs.choreography];
meteorU.uAspect.value=camera.aspect;meteors.visible=prefs.meteors&&!reducedMotion;
function getStoryRadius() {
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    return Math.max(BASE_CAMERA_DISTANCE, textHalfWidth / (tan * camera.aspect * 0.84) + 0.8);
}
let targetFPS=profile.fps, clock = createFrameClock(targetFPS), idleSince=0;
let elapsed = 0, rafId = null, lastRenderedState = null;
let burstState = 'idle', burstStart = 0, shake = 0;
let hidden = document.hidden, paused = false, contextLost = false;
let autoResumeAt = Infinity, studioOpen=false, autoStoryAt=prefs.loop?12:Infinity, filmResultOpen=false;
let frameSamples = 0, frameTotal = 0, qualityCheckAt = 0;
const savedCameraPos = new THREE.Vector3(); const savedTarget = new THREE.Vector3();
const frontCameraPos = new THREE.Vector3(0, 1.5, 12); const frontTarget = new THREE.Vector3(0, 0.3, 0);
const camTargetTmp = new THREE.Vector3(); const savedOffset = new THREE.Vector3(); const frontOffset = new THREE.Vector3();
const camDirTmp = new THREE.Vector3(); const storyQuat = new THREE.Quaternion(); const storyStepQuat = new THREE.Quaternion();
let savedRadius = 12, frontRadius = 12;
function prepareStoryCamera() {
    savedOffset.subVectors(savedCameraPos, savedTarget); frontOffset.subVectors(frontCameraPos, frontTarget); savedRadius = savedOffset.length(); frontRadius = getStoryRadius(); // 保留固定文字尺寸，只在窄屏上后移镜头防止截字
    storyQuat.setFromUnitVectors(camDirTmp.copy(savedOffset).normalize(), frontOffset.clone().normalize());
}
function setStoryCamera(blendToFront, radiusOverride) {
    const k = clamp01(blendToFront); camTargetTmp.lerpVectors(savedTarget, frontTarget, k);
    storyStepQuat.identity().slerp(storyQuat, k); camDirTmp.copy(savedOffset).normalize().applyQuaternion(storyStepQuat);
    const radius = radiusOverride ?? THREE.MathUtils.lerp(savedRadius, frontRadius, k); camera.position.copy(camTargetTmp).addScaledVector(camDirTmp, radius);
    controls.target.copy(camTargetTmp); camera.up.set(0, 1, 0); camera.lookAt(camTargetTmp);
}

const DUR = { charge: 0.18, out: 0.70, hold: 0.22, text: 0.95, textHold: 2.20, back: 1.36, release: 1.10 };
const duration = state => state==='textHold'?prefs.hold:portraitMode()?(state==='hold'?prefs.portraitHold:({charge:.55,out:1.8,text:1.5,back:1.4,release:.85}[state]||DUR[state])/prefs.speed):(prefs.choreography==='journey'?({charge:0.8,out:1.5,hold:2.7,text:1.35,back:1.65,release:0.9}[state]||DUR[state]):DUR[state]*(prefs.choreography==='gentle'?1.35:prefs.choreography==='orbit'?1.15:1))/prefs.speed;
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = t => t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2;
const smootherStep = t => { t = clamp01(t); return t*t*t*(t*(t*6 - 15) + 10); };
const themeButtons = Object.entries(THEMES).map(([key,theme]) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.title = theme.name;
    option.dataset.palette = key;
    option.setAttribute('aria-label', theme.name);
    const color = channels => 'rgb(' + channels.map(c=>Math.round(c*255)).join(',') + ')';
    option.style.setProperty('--top',color(theme.top));
    option.style.setProperty('--base',color(theme.bottom));
    option.addEventListener('click', () => {
        if (option.disabled || studioOpen || key === prefs.theme) return;
        // Change only colour. Leave the current pose, adaptive resolution and timers intact.
        prefs = {...prefs, theme:key};
        setAppearance(prefs,theme);
        meteors.visible = prefs.meteors && !reducedMotion;
        updateDecor();
        document.body.dataset.theme = key;
        syncButtons();
        renderStill();
        // Present a second static frame on double-buffered WebKit surfaces.
        // No time propagation or permanent animation while paused.
        if(paused||reducedMotion)requestAnimationFrame(()=>requestAnimationFrame(()=>{
            if(prefs.theme===key && (paused||reducedMotion) && burstState==='idle' && !studioOpen)renderStill();
        }));
        const saved = preference.savePreferences(storage,prefs);
        storyStatus.textContent = theme.name + (saved ? '，已保存' : '，仅本次生效');
    });
    document.getElementById('palette').append(option);
    return option;
});
function syncButtons() {
    const busy = contextLost || film.active || filmResultOpen || burstState !== 'idle';
    for (const option of themeButtons) {
        option.disabled = busy;
        option.setAttribute('aria-pressed', String(option.dataset.palette === prefs.theme));
    }
    document.getElementById('quick-focus').disabled = contextLost || film.active || filmResultOpen;
    const blocked = paused || contextLost || filmResultOpen;
    replayButton.disabled = blocked || film.active || burstState !== 'idle';
    document.getElementById('portrait-play').disabled=replayButton.disabled||!portraitData;
    document.getElementById('cinema-quick').disabled=contextLost||film.active||filmResultOpen||burstState!=='idle'||!portraitData;
    document.getElementById('moon-quick').disabled = document.getElementById('cinema-quick').disabled;
    document.getElementById('card-quick').disabled = document.getElementById('cinema-quick').disabled;
    resetButton.disabled = blocked || !['idle', 'release'].includes(burstState);
    pauseButton.disabled = contextLost;
    pauseButton.textContent = paused ? '继续' : '暂停';
    pauseButton.setAttribute('aria-pressed', String(paused));
    document.body.dataset.paused = String(paused);
    document.getElementById('settings').disabled=contextLost||film.active||filmResultOpen||burstState!=='idle';
    const focusPause=document.getElementById('focus-pause');
    focusPause.disabled=contextLost; focusPause.textContent=paused?'继续':'暂停';
    focusPause.setAttribute('aria-pressed',String(paused));
    document.getElementById('focus-play').disabled=replayButton.disabled;
    document.getElementById('focus-play').textContent=burstState==='idle'?'播放心意':'播放中';
}
function renderStill() {
    if (!hidden && !contextLost) renderWorld();
}
function setState(state, el) {
    if(state==='release')swayTime=0;
    const previous=burstState;burstState = state; burstStart = el;
    if(!paused&&!hidden&&!reducedMotion&&!film.active&&prefs.sound&&previous!==state&&['out','textHold','idle'].includes(state))sound.cue(state,prefs.volume);
    const phases = { idle:0, charge:1, out:2, hold:3, text:4, textHold:5, back:6, release:0 };
    heartU.uPhase.value = phases[state] ?? 0; heartU.uProgress.value = 0;
    document.body.dataset.state = state;
    const chapter=portraitMode()&&state!=='idle'?({charge:'序幕 · 心动',out:'第一幕 · 星光成像',hold:'第二幕 · 她的样子',text:'第三幕 · 寄语',textHold:'第三幕 · 寄语',back:'终幕 · 归心',release:'终幕 · 归心'}[state]||''):prefs.choreography==='journey'&&state!=='idle'?({charge:'序幕 · 启程',out:'第一幕 · 星河',hold:'第二幕 · 星愿',text:'第三幕 · 寄语',textHold:'第三幕 · 寄语',back:'终幕 · 归心',release:'终幕 · 归心'}[state]||''):'';
    const chapterLabel=document.getElementById('chapter-label');chapterLabel.hidden=!chapter;chapterLabel.textContent=chapter;document.body.dataset.chapter=chapter;
    syncButtons();
    replayButton.textContent = state === 'idle' ? '再看一次' : '播放中';
    if (state === 'idle') autoStoryAt=prefs.loop?el+12:Infinity;
    if(portraitMode()&&state==='hold') storyStatus.textContent='粒子肖像 · 她的样子';
    else if (state === 'textHold') storyStatus.textContent = prefs.message + ' 💗';
    else if (state === 'charge') storyStatus.textContent = '正在为洛布汇聚星光';
}
function triggerBurst(event) {
    if (burstState !== 'idle' || paused || contextLost || studioOpen || filmResultOpen || (film.active&&event!=='film')) return;
    autoStoryAt=Infinity; clearRipples();
    if(event!=='auto'&&event!=='film'&&prefs.sound&&!reducedMotion)void sound.unlock();
    // 清空旋转惯性，避免情书镜头被上一帧的拖动继续推走。
    controls.autoRotate = false;
    const damping = controls.enableDamping;
    controls.enableDamping = false; controls.update(0); controls.enableDamping = damping;
    savedCameraPos.copy(camera.position); savedTarget.copy(controls.target); prepareStoryCamera();
    controls.enabled = false; autoResumeAt = Infinity;
    setState(reducedMotion ? (portraitMode()?'hold':'textHold') : 'charge', elapsed);
    if (reducedMotion) { setStoryCamera(1,portraitMode()?BASE_CAMERA_DISTANCE:undefined); heart.scale.setScalar(1); }
    // The running animation frame already owns the next callback for autoplay.
    if(event!=='auto') startAnimation();
    if (event !== 'auto' && event !== 'film' && !reducedMotion && prefs.haptics && navigator.vibrate) navigator.vibrate(18);
}
function finishReducedStory(el) {
    camera.position.copy(frontCameraPos); controls.target.copy(frontTarget);
    controls.enabled = true; controls.autoRotate = false; controls.update(0);
    heartU.uTextGlow.value = 0; heart.scale.setScalar(1); setState('idle', el);
}
const cameraAxis=new THREE.Vector3(0,1,0);
function updateDecor(){
    const idle=burstState==='idle';
    sky.update(elapsed,prefs,reducedMotion,idle,camera.aspect);
    gu.uAspect.value=camera.aspect;
    const phase=motionTime%BEAT_PERIOD;
    const ramp=idle?1:burstState==='charge'?1-smootherStep(heartU.uProgress.value):
        burstState==='release'?smootherStep((elapsed-burstStart)/duration('release')):0;
    const amount=reducedMotion?0:ramp;
    heartU.uPulsePhase.value=phase;
    heartU.uBeatStrength.value=amount;
    comets(motionTime,prefs.comets?amount:0,prefs.quality==='eco');
    gu.uWave.value=phase/BEAT_PERIOD;
    gu.uPulse.value=idle&&!reducedMotion?Math.sin(Math.PI*gu.uWave.value):0;

}
function updateBurst(el, dt) {
    heartU.uFocusShift.value=0;
    heartU.uFlash.value = 0; heartU.uEnergy.value = 0; heartU.uTextGlow.value = 0;
    starU.uGlow.value *= Math.pow(0.90, dt*60); flashSprite.material.opacity *= Math.pow(0.78, dt*60);
    if (burstState === 'idle') { heart.scale.setScalar(1); heartU.uProgress.value = 0; return; }
    const t = el - burstStart;
    if (burstState === 'charge') {
        const p = clamp01(t / duration('charge')), e = easeOutCubic(p); heartU.uProgress.value = p; heartU.uFlash.value = Math.pow(p, 3) * 0.72;
        heartU.uEnergy.value = p * 0.34; heart.scale.setScalar(1 - 0.052 * e); if(portraitMode()){const k=easeInOutCubic(p);setStoryCamera(k,THREE.MathUtils.lerp(savedRadius,BASE_CAMERA_DISTANCE,k));}else if(prefs.choreography==='journey')setStoryCamera(easeInOutCubic(p)); flashSprite.material.opacity = p * 0.16; flashSprite.scale.setScalar(1.2 + p*1.5);
        if (p >= 1) { setState('out', el); shock.visible = true; shock.scale.setScalar(0.08); shock.material.opacity = 0.9; flashSprite.material.opacity = 0.95; flashSprite.scale.setScalar(1.8); shake = 1.0; }
    } else if (burstState === 'out') {
        const p = clamp01(t / duration('out')), e = easeOutCubic(p); heartU.uProgress.value = p; heartU.uFlash.value = (1-p) * 0.95;
        heartU.uEnergy.value = 1.0 - p*0.24; heart.scale.setScalar(portraitMode()?0.948+e*.052:prefs.choreography==='journey'?0.948+e*.052:0.96+e*.105); if(portraitMode())setStoryCamera(1,BASE_CAMERA_DISTANCE);else if(prefs.choreography==='orbit')setStoryCamera(0.55*easeInOutCubic(p));else if(prefs.choreography==='journey')setStoryCamera(1); starU.uGlow.value = Math.max(starU.uGlow.value, (1-p)*0.95 + 0.16); const sw = easeOutCubic(p); shock.scale.setScalar(0.12 + sw * 8.6); shock.material.opacity = Math.pow(1-p, 1.7) * 0.82;
        if(!reducedMotion && (portraitMode()||prefs.choreography==='journey'||prefs.choreography==='orbit')){
            // Start and finish on the original camera path. Keep the portrait and text holds flat.
            const sweep=Math.sin(Math.PI*p)**2;
            camDirTmp.subVectors(camera.position,controls.target).applyAxisAngle(cameraAxis,sweep*.34);
            camera.position.copy(controls.target).addScaledVector(camDirTmp,1.-.105*sweep);
            camera.lookAt(controls.target);
            heartU.uFocusShift.value=sweep;
        }
        flashSprite.material.opacity = Math.pow(1-p, 2.2) * 0.86; flashSprite.scale.setScalar(1.8 + p*5.5); shake = Math.max(shake, (1-p) * 0.88);
        if (p >= 1) { shock.visible = false; setState('hold', el); }
    } else if (burstState === 'hold') {
        const p = clamp01(t / duration('hold')); if(portraitMode())setStoryCamera(1,BASE_CAMERA_DISTANCE);else if(prefs.choreography==='orbit')setStoryCamera(0.55);else if(prefs.choreography==='journey')setStoryCamera(1); heartU.uProgress.value = p; heartU.uEnergy.value = 0.62 - p*0.12; starU.uGlow.value = Math.max(starU.uGlow.value, 0.18); heart.scale.setScalar(portraitMode()||prefs.choreography==='journey'?1:1.055-p*0.012); if(p>=1){if(portraitMode()&&reducedMotion){setStoryCamera(1);setState('textHold',el);}else setState('text',el);}
    } else if (burstState === 'text') {
        const p = clamp01(t / duration('text')); const cameraBlend=easeInOutCubic(clamp01(p / 0.48));if(portraitMode())setStoryCamera(1,THREE.MathUtils.lerp(BASE_CAMERA_DISTANCE,frontRadius,easeInOutCubic(p)));else setStoryCamera(prefs.choreography==='journey'?1:prefs.choreography==='orbit'?0.55+0.45*cameraBlend:cameraBlend); heartU.uProgress.value = p;
        heartU.uEnergy.value = (1-p)*0.28 + 0.12; heartU.uTextGlow.value = easeInOutCubic(p); starU.uGlow.value = Math.max(starU.uGlow.value, 0.14 + p*0.12);
        heart.scale.setScalar(1.0); // 文字形成阶段固定整体缩放，避免文字跟随爱心放大
        flashSprite.material.opacity = Math.sin(Math.PI*p)*0.10; flashSprite.scale.setScalar(2.0 + p*1.8); if (p >= 1) setState('textHold', el);
    } else if (burstState === 'textHold') {
        const p = clamp01(t / duration('textHold')); setStoryCamera(1); heartU.uProgress.value = p; heartU.uTextGlow.value = reducedMotion ? 1 : 0.92 + Math.sin(el*3.2)*0.08;
        starU.uGlow.value = Math.max(starU.uGlow.value, 0.22); heart.scale.setScalar(1.0); // 文字停留阶段保持截图基准大小
        if (p >= 1) { if (reducedMotion) finishReducedStory(el); else setState('back', el); }
    } else if (burstState === 'back') {
        const p = clamp01(t / duration('back')); setStoryCamera(1, THREE.MathUtils.lerp(frontRadius, BASE_CAMERA_DISTANCE, smootherStep(p))); heartU.uProgress.value = p; heartU.uEnergy.value = (1-p) * 0.58; heartU.uTextGlow.value = 1-p;
        starU.uGlow.value = Math.max(starU.uGlow.value, (1-p)*0.24); heart.scale.setScalar(1.0); const finishGlow = clamp01((p - 0.82) / 0.18);
        heartU.uFlash.value = finishGlow * 0.42; flashSprite.material.opacity = finishGlow * (1-p) * 1.8; flashSprite.scale.setScalar(0.9 + (1-p)*2.0); if (p >= 1) { setStoryCamera(1, BASE_CAMERA_DISTANCE); controls.enabled = true; controls.autoRotate = rotateEnabled(); controls.autoRotateSpeed = AUTO_ROTATE_SPEED * 0.32; setState('release', el); }
    } else if (burstState === 'release') {
        const p = clamp01(t / duration('release')); controls.autoRotateSpeed = AUTO_ROTATE_SPEED * (0.32 + 0.68 * smootherStep(p));
        heartU.uProgress.value = 0; heartU.uTextGlow.value = 0; heart.scale.setScalar(1.0); heartU.uFlash.value = 0; starU.uGlow.value = Math.max(starU.uGlow.value, (1-p)*0.08);
        if (p >= 1) { controls.autoRotateSpeed = AUTO_ROTATE_SPEED; setState('idle', el); }
    }
}

function applyPixelRatio() {
    const ratio = Math.min(devicePixelRatio || 1,pixelRatioCap);
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    heartU.uPixelRatio.value = ratio; starU.uPixelRatio.value = ratio;
    updateSummary();
}
function updateSummary(){
    const label={clear:'通透星尘',depth:'立体星尘',glow:'电影柔光'}[document.body.dataset.optics] || '';
    const ratio=renderer.getPixelRatio().toFixed(2);
    document.getElementById('render-summary').textContent=`50,000 粒子 · ${targetFPS} FPS 上限 · ${ratio}× 像素密度 · ${label}`;
}
function animate(timestamp) {
    rafId = null;
    if (hidden || paused || contextLost || studioOpen || filmResultOpen) return;
    // Monotonic callback budget, independently measured render delta.
    // After 15 s without interaction, spare the GPU in automatic mode.
    // High refresh is opt-in and still yields to the display's callback cadence.
    if(burstState!=='idle'||activePointers.size||film.active)idleSince=elapsed;
    const limit=prefs.quality==='auto'&&elapsed-idleSince>15?30:profile.fps;
    if(limit!==targetFPS){
        targetFPS=limit;clock=createFrameClock(limit);frameSamples=frameTotal=0;applyPixelRatio();
    }
    const frame = clock.tick(timestamp);
    if (!frame) { rafId = requestAnimationFrame(animate); return; }
    const {rawDt,dt,timelineDt} = frame; elapsed += timelineDt;
    if (!reducedMotion) motionTime+=timelineDt*prefs.speed;
    if (burstState === 'idle' && rotateEnabled() && elapsed >= autoResumeAt) {
        controls.autoRotate = true; autoResumeAt = Infinity;
    }
    if (burstState==='idle' && prefs.loop && !film.active && !reducedMotion && elapsed>=autoStoryAt && activePointers.size===0) triggerBurst('auto');
    updateBurst(elapsed, dt);updateDecor();
    ripple.tick(dt);syncRippleStatus();
    if(prefs.choreography==='gentle'||portraitMode()) {heartU.uFlash.value*=0.2;heartU.uEnergy.value*=0.55;flashSprite.material.opacity*=0.15;shock.visible=false;shake=0;}
    heartU.uTime.value = reducedMotion ? 0 : elapsed; gu.uTime.value = reducedMotion ? 0 : elapsed;
    meteorU.uTime.value=reducedMotion?0:elapsed;
    const starSpeed = burstState === 'out' ? 0.30 : burstState === 'text' ? 0.18 : burstState === 'textHold' ? 0.07 : 0.12;
    if (!reducedMotion) { stars.rotation.y += dt * starSpeed; stars.rotation.x += dt * 0.03; }
    controls.dampingFactor = 1 - Math.pow(1 - 0.08, dt * 60);
    if (controls.enabled) {
        const sway=prefs.turn==='sway';
        if(sway) controls.autoRotateSpeed=0;
        controls.update(dt);
        if(sway && controls.autoRotate){
            swayTime+=timelineDt*prefs.speed;
            swayCamera(camera,controls,swing,swayTime,dt);
        }
    }
    let sx=0, sy=0, sz=0;
    if (!reducedMotion && shake > 0.002) {
        const amp = 0.055 * shake;
        sx=(Math.random()-0.5)*amp; sy=(Math.random()-0.5)*amp; sz=(Math.random()-0.5)*amp*0.35;
        camera.position.x += sx; camera.position.y += sy; camera.position.z += sz;
        shake *= Math.pow(0.84, dt * 60);
    }
    if (reducedMotion) { shock.visible = false; flashSprite.material.opacity = 0; heartU.uFlash.value = 0; }
    // Reduced motion has only two static pictures; the active clock can advance
    // the hold without repeatedly asking the GPU to draw an identical frame.
    if (!reducedMotion || lastRenderedState !== burstState) {
        renderWorld(); lastRenderedState = burstState;
        if(film.active){film.frame(renderer.domElement,timestamp);if(burstState==='idle')film.finish();}
    }
    camera.position.x -= sx; camera.position.y -= sy; camera.position.z -= sz;
    // 仅持续掉帧才降低像素密度，不削减五万粒子或改变文字形状。
    if (burstState === 'idle' && targetFPS>30 && rawDt < 0.2) { frameSamples++; frameTotal += rawDt; }
    if (elapsed - qualityCheckAt > 5 && frameSamples >= 60) {
        if (!film.active && profile.adaptive && frameTotal / frameSamples > 1/(targetFPS===120?52:38) && pixelRatioCap > 1) {
            pixelRatioCap = Math.max(1, pixelRatioCap - 0.25); applyPixelRatio();
        } else if (!film.active && profile.adaptive && frameTotal / frameSamples < 1/(targetFPS===120?95:57) && pixelRatioCap < profile.cap) {
            pixelRatioCap=Math.min(profile.cap,pixelRatioCap+0.25); applyPixelRatio();
        }
        frameSamples = 0; frameTotal = 0; qualityCheckAt = elapsed;
    }
    // Reduced-motion idle is truly on-demand: no permanent render loop.
    if (!filmResultOpen&&(!reducedMotion || burstState !== 'idle')) rafId = requestAnimationFrame(animate);
    else clock.reset();
}
function stopAnimation() {
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null; clock.reset();
}
function startAnimation() {
    if (rafId === null && !hidden && !paused && !contextLost && !studioOpen && !filmResultOpen) rafId = requestAnimationFrame(animate);
}
function resizeScene() {
    const width = Math.max(1,innerWidth), height = Math.max(1,innerHeight);
    camera.aspect = width/height; camera.updateProjectionMatrix();
    heartU.uRippleAspect.value=camera.aspect;meteorU.uAspect.value=camera.aspect;clearRipples();
    const nextProfile=qualityProfile(prefs.quality,coarsePointer,devicePixelRatio);
    if(nextProfile.cap!==profile.cap) pixelRatioCap=nextProfile.cap;
    profile=nextProfile; applyPixelRatio(); renderer.setSize(width,height,false);
    // All 50,000 vertices remain immutable; resize updates a single GPU uniform.
    heartU.uHeartScale.value = scaleForScreen();layoutPortrait();
    frontRadius = getStoryRadius();
    if(portraitMode()&&['out','hold'].includes(burstState))setStoryCamera(1,BASE_CAMERA_DISTANCE);
    else if (burstState === 'textHold' || (prefs.choreography==='journey'&&['out','hold','text'].includes(burstState))) setStoryCamera(1);
    updateDecor();
    if (paused || reducedMotion || filmResultOpen) renderStill();
}
let resizeFrame = null;
function requestResize() {
    if (resizeFrame !== null) return;
    resizeFrame = requestAnimationFrame(() => { resizeFrame = null; resizeScene(); });
}
addEventListener('resize', requestResize, { passive: true });
// Mobile Safari can resize its visible viewport without a layout viewport event.
window.visualViewport?.addEventListener('resize', requestResize, { passive: true });

const raycaster = new THREE.Raycaster(); raycaster.params.Points.threshold = 0.24;
const pointer = new THREE.Vector2(), activePointers = new Set();
let tap = null, multiTouch = false, lastRippleAt=-Infinity;
function syncRippleStatus(){
    let count=0;for(let i=3;i<ripple.pulses.length;i+=4)if(ripple.pulses[i]>0)count++;
    const value=String(count);if(document.body.dataset.rippleCount!==value)document.body.dataset.rippleCount=value;
}
function clearRipples(){sky.clear();ripple.clear();lastRippleAt=-Infinity;syncRippleStatus();}
function emitRipple(e,force=false){
    if(prefs.gesture!=='ripple'||reducedMotion||paused||contextLost||studioOpen||burstState!=='idle'||activePointers.size!==1)return;
    const now=performance.now();
    const r=renderer.domElement.getBoundingClientRect();if(r.width<=0||r.height<=0)return;
    if(force)sky.clear();
    sky.trace((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);
    if(!force&&now-lastRippleAt<85)return;
    if(ripple.push((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2,force?1:0.8)){lastRippleAt=now;syncRippleStatus();}
}
renderer.domElement.addEventListener('pointerdown', e => {
    idleSince=elapsed;activePointers.add(e.pointerId);
    if (activePointers.size > 1) { multiTouch = true; tap = null; clearRipples();return; }
    tap = e.button === 0 ? { id:e.pointerId, x:e.clientX, y:e.clientY, moved:false, time:performance.now() } : null;
    if(tap)emitRipple(e,true);
}, { passive:true });
renderer.domElement.addEventListener('pointermove', e => {
    if (tap && e.pointerId === tap.id && Math.hypot(e.clientX-tap.x, e.clientY-tap.y) > 10) tap.moved = true;
    if(!multiTouch&&activePointers.has(e.pointerId))emitRipple(e);
}, { passive:true });
renderer.domElement.addEventListener('pointerup', e => {
    const candidate = tap;
    const valid = candidate && candidate.id === e.pointerId && !candidate.moved && !multiTouch &&
        performance.now()-candidate.time < 650 && Math.hypot(e.clientX-candidate.x, e.clientY-candidate.y) <= 10;
    activePointers.delete(e.pointerId); tap = null;
    if (!activePointers.size) multiTouch = false;
    if (!valid || burstState !== 'idle' || paused) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set((e.clientX-rect.left)/rect.width*2-1, -(e.clientY-rect.top)/rect.height*2+1);
    if(!reducedMotion)celebrate(e.clientX,e.clientY);
    scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    raycaster.setFromCamera(pointer, camera);
    hitTarget.position.copy(heart.position);
    hitTarget.scale.copy(heart.scale).multiplyScalar(heartU.uHeartScale.value);
    hitTarget.updateMatrixWorld(true);
    if (raycaster.intersectObject(hitTarget, false).length) triggerBurst();
}, { passive:true });
function cancelTap(e) {
    activePointers.delete(e.pointerId); tap = null;
    if (!activePointers.size) multiTouch = false;
}
renderer.domElement.addEventListener('pointercancel', cancelTap, { passive:true });
renderer.domElement.addEventListener('lostpointercapture', cancelTap, { passive:true });
controls.addEventListener('start', () => { controls.autoRotate = false; autoResumeAt = Infinity; });
controls.addEventListener('change', () => {
    if (reducedMotion && !paused && burstState === 'idle') renderStill();
});
controls.addEventListener('end', () => { autoResumeAt = elapsed + 3; autoStoryAt=prefs.loop?elapsed+12:Infinity; });
replayButton.addEventListener('click', triggerBurst);
function resetView() {
    if (paused || !['idle', 'release'].includes(burstState)) return;
    controls.autoRotate = false; controls.enableDamping = false; controls.update(0);
    camera.position.copy(frontCameraPos); controls.target.copy(frontTarget);
    controls.update(0); controls.enableDamping = !reducedMotion; controls.autoRotate = rotateEnabled();
    autoResumeAt = Infinity;
    swayTime=0;
    if (reducedMotion) renderStill();
}
resetButton.addEventListener('click', resetView);
pauseButton.addEventListener('click', () => {
    paused = !paused;
    controls.enabled = !paused && !contextLost && ['idle', 'release'].includes(burstState);
    if(!paused && burstState==='idle' && autoResumeAt===Infinity)controls.autoRotate=rotateEnabled();
    syncButtons();
    if (paused) {film.cancel('播放已暂停，录制已取消');sound.stop();clearRipples();stopAnimation();renderStill();} else startAnimation();
});
renderer.domElement.addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); triggerBurst(); }
    if (e.key === 'Home') { e.preventDefault(); resetView(); }
    if (e.key.toLowerCase() === 'p') { e.preventDefault(); pauseButton.click(); }
});
document.addEventListener('visibilitychange', () => {
    hidden = document.hidden; tap = null; activePointers.clear(); multiTouch = false;
    if (hidden) {film.cancel('切换到后台，录制已取消');clearTimeout(anniversaryTimer);sound.stop();previewSound.stop();clearRipples();stopAnimation();} else {updateAnniversary();startAnimation();}
});
addEventListener('pagehide',()=>{film.cancel('页面已离开');clearTimeout(anniversaryTimer);sound.stop();previewSound.stop();clearRipples();stopAnimation();});
addEventListener('pageshow', () => { hidden = document.hidden; updateAnniversary();startAnimation(); });
function syncMotion() {
    reducedMotion = effectiveReducedMotion(prefs,motionQuery.matches); shake = 0; lastRenderedState = null;
    document.body.dataset.motion = reducedMotion ? 'reduced' : 'full';
    controls.enableDamping = !reducedMotion;
    controls.enableRotate=prefs.gesture==='orbit'||reducedMotion;
    meteors.visible=Boolean(prefs.meteors)&&!reducedMotion;
    if(reducedMotion){film.cancel('已切换静谧模式，录制取消');clearRipples();sound.stop();}
    controls.autoRotate = rotateEnabled() && !paused && burstState === 'idle';
    controls.autoRotateSpeed = prefs.turn==='sway'?0:AUTO_ROTATE_SPEED;
    if (reducedMotion && !['idle', 'textHold'].includes(burstState)) {
        prepareStoryCamera(); controls.enabled = false; setState(portraitMode()?'hold':'textHold', elapsed); setStoryCamera(1,portraitMode()?BASE_CAMERA_DISTANCE:undefined); heart.scale.setScalar(1);
    }
    if (reducedMotion) {
        heartU.uTime.value = 0; gu.uTime.value = 0;
        shock.visible = false; flashSprite.material.opacity = 0; heartU.uFlash.value = 0;
    }
    syncExperience();updateDecor();
    updateCinemaLabel();
    if (paused || studioOpen) { updateBurst(elapsed,0); renderStill(); } else startAnimation();
}
motionQuery.addEventListener('change',syncMotion);
renderer.domElement.addEventListener('webglcontextlost', e => {
    e.preventDefault(); contextLost = true; optics.release(); controls.enabled = false; film.cancel('图形上下文中断，录制取消');sound.stop();previewSound.stop();clearRipples();syncButtons(); stopAnimation();
    window.showHeartError('画面暂时中断，正在尝试恢复；也可以重新加载。');
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    controls.enabled = !studioOpen && !filmResultOpen && !paused && ['idle', 'release'].includes(burstState);
    syncButtons(); resizeScene(); renderStill();
    const panel = document.getElementById('loading'); panel.hidden = true; panel.classList.remove('error');
    startAnimation();
});

let anniversaryTimer=null;
function updateAnniversary(){
    clearTimeout(anniversaryTimer);anniversaryTimer=null;
    const result=anniversaryInfo(prefs.anniversary);
    const el=document.getElementById('anniversary-badge');el.hidden=!result;el.textContent=result?.text||'';
    if(result&&!document.hidden)anniversaryTimer=setTimeout(updateAnniversary,60000);
}
function syncExperience(){
    const actual=reducedMotion?'orbit':prefs.gesture;
    document.body.dataset.turn=rotateEnabled()?prefs.turn:'off';
    document.body.dataset.comets=String(prefs.comets&&!reducedMotion);
    document.body.dataset.gesture=actual;document.body.dataset.choreography=prefs.choreography;
    document.body.dataset.portraitStyle=prefs.portraitStyle;document.body.dataset.portraitHold=String(prefs.portraitHold);document.body.dataset.portraitCrop=prefs.portraitCrop;
    document.body.dataset.sound=String(prefs.sound);document.body.dataset.meteors=String(meteors.visible);
    document.getElementById('install-hint').textContent=actual==='ripple'?
        (coarsePointer?'滑动爱心 · 指尖星波 · 双指缩放':'拖动爱心 · 星波扩散 · 滚轮缩放'):
        (coarsePointer?'轻点播放 · 滑动旋转 · 双指缩放':'轻点爱心 · 拖动旋转 · 滚轮缩放');
    renderer.domElement.setAttribute('aria-label',actual==='ripple'?'三维粒子爱心，拖动激起星波，按回车播放心意。':'送给洛布的三维粒子爱心。拖动旋转，按回车播放心意。');
    updateAnniversary();
}
function applyPreferences(next) {
    if(burstState!=='idle'||contextLost||film.active||filmResultOpen) return false;
    const value=normalizePreferences(next);
    const key=resolvePortraitPreset(value.portraitPreset,portraitRasters,false);
    if(key==='none'&&(value.choreography==='portrait'||value.portraitPreset!=='auto'))throw new Error('所选肖像暂不可用');
    if(value.message!==prefs.message) textHalfWidth=setMessage(value.message);
    if(key!=='none'&&(key!==activePortraitPreset||value.portraitCrop!==prefs.portraitCrop))installPortrait(portraitRasters[key],key,value.portraitCrop);
    else if(key==='none'&&portraitData)clearActivePortrait();
    prefs=value; setAppearance(prefs,THEMES[prefs.theme]);layoutPortrait();
    clearRipples();sound.setEnabled(prefs.sound);heartU.uChoreography.value=CHOREOGRAPHIES[prefs.choreography];
    profile=qualityProfile(prefs.quality,coarsePointer,devicePixelRatio);
    pixelRatioCap=profile.cap; idleSince=elapsed;targetFPS=profile.fps;clock=createFrameClock(targetFPS);
    frameSamples=0; frameTotal=0; qualityCheckAt=elapsed;
    applyPixelRatio(); frontRadius=getStoryRadius();
    autoStoryAt=prefs.loop?elapsed+12:Infinity;
    document.body.dataset.theme=prefs.theme;
    document.body.dataset.quality=prefs.quality;
    document.body.dataset.message=prefs.message;
    syncMotion(); renderStill();syncButtons();
    return true;
}
const byId=id=>document.getElementById(id);
const filmPanel=byId('film-panel'),filmDialog=byId('film-dialog'),filmVideo=byId('film-video');
let filmURL=null;
const film=createFilmRecorder({
    onStatus(state,message){
        document.body.dataset.recording=state==='recording'?'true':'false';
        filmPanel.hidden=state==='ready';
        byId('film-status').textContent=message;
        byId('film-stop').hidden=state!=='recording';byId('film-cancel').hidden=state!=='recording';byId('film-dismiss').hidden=state==='recording';
        syncButtons();
    },
    onResult(blob,extension){
        if(filmURL)URL.revokeObjectURL(filmURL);
        filmURL=URL.createObjectURL(blob);filmVideo.src=filmURL;byId('film-download').href=filmURL;
        byId('film-download').download='luobu-universe.'+extension;
        byId('film-details').textContent=extension.toUpperCase()+' · '+(blob.size/1024/1024).toFixed(2)+' MB · 无声影片';
        filmResultOpen=true;controls.enabled=false;stopAnimation();sound.stop();syncButtons();
        try{filmDialog.showModal();}catch{filmDialog.setAttribute('open','');}
    }
});
function showFilmNotice(message){
    filmPanel.hidden=false;byId('film-status').textContent=message;
    byId('film-stop').hidden=true;byId('film-cancel').hidden=true;byId('film-dismiss').hidden=false;
}
function startFilm(){
    if(!film.supported){showFilmNotice('当前浏览器不支持视频录制，可使用 PNG 留影');return false;}
    if(reducedMotion){showFilmNotice('静谧模式保留 PNG 留影；录制动画需切换普通动态');return false;}
    if(paused||hidden||contextLost||studioOpen||burstState!=='idle'||film.active||filmResultOpen){showFilmNotice('请在爱心静止、未暂停时开始录制');return false;}
    sound.stop();clearRipples();renderWorld();
    if(!film.start(renderer.domElement,performance.now()))return false;
    triggerBurst('film');return true;
}
byId('film-stop').addEventListener('click',()=>film.finish('已保存当前录制片段'));
byId('film-cancel').addEventListener('click',()=>film.cancel());
byId('film-dismiss').addEventListener('click',()=>{filmPanel.hidden=true;});
filmDialog.addEventListener('close',()=>{
    filmVideo.pause();filmVideo.removeAttribute('src');filmVideo.load();
    byId('film-download').removeAttribute('href');
    if(filmURL)URL.revokeObjectURL(filmURL);filmURL=null;
    filmResultOpen=false;controls.enabled=!paused&&!contextLost&&['idle','release'].includes(burstState);
    syncButtons();startAnimation();
});
byId('film-close').addEventListener('click',()=>filmDialog.close());
document.body.dataset.recording='false';
byId('record-film').disabled=!film.supported;
byId('record-film').title=film.supported?'录制一次完整星光演出':'此浏览器暂不支持视频导出';
function updateCinemaLabel(){
    document.querySelector('#moon-quick span').textContent=reducedMotion?'月海留影':'月海来信';
    document.querySelector('#cinema-quick span').textContent=reducedMotion?'六幕留影':'星河微电影';
}
function cinemaInput(next){
    // Offscreen buffers can be reclaimed before the movie or postcard is built.
    optics.release();
    const key=resolvePortraitPreset(next.portraitPreset,portraitRasters,false);
    return {prefs:next,raster:portraitRasters[key],quiet:effectiveReducedMotion(next,motionQuery.matches)};
}
function setStudioOpen(open){
    studioOpen=open;
    controls.enabled=!open&&!filmResultOpen&&!paused&&!contextLost&&['idle','release'].includes(burstState);
    if(open){sound.stop();clearRipples();stopAnimation();}
    else{previewSound.setEnabled(false);startAnimation();}
}
updateCinemaLabel();
mountStudio({
    cinemaInput,
    mountCinema(getDraft){
        const getSaved = () => cinemaInput(prefs);
        mountCinema(getDraft,getSaved,setStudioOpen);
        const openCard = async quick => {
            const input = quick ? getSaved() : getDraft();
            if (!input) return;
            const dialog = byId('card-dialog');
            if (dialog.open) return;
            activeCard = input;
            if (quick) setStudioOpen(true);
            const release = () => { if (quick) setStudioOpen(false); };
            dialog.addEventListener('close',release,{once:true});
            byId('card-status').textContent='正在收集星光…';
            dialog.showModal();
            try {
                const {makeCard} = await import('./luobu-card.v19.0.mjs');
                if (dialog.open && activeCard === input) makeCard(input);
            } catch {
                if (dialog.open && activeCard === input) byId('card-status').textContent='未能载入明信片，请关闭后重试。';
            }
        };
        let activeCard;
        byId('card-quick').onclick = () => openCard(true);
        byId('card-create').onclick = () => openCard(false);
        byId('card-close').onclick = () => byId('card-dialog').close();
    },
    storage, getPreferences:()=>({...prefs}), applyPreferences,
    portraitState(preset=prefs.portraitPreset){
        const key=resolvePortraitPreset(preset,portraitRasters,false),raster=portraitRasters[key];
        return {url:raster?.url||'',persisted:key==='local'&&portraitPersisted,source:key==='none'?'none':key==='local'?'local':'builtin',preset:key,
            available:Object.fromEntries(Object.entries(portraitRasters).map(([id,value])=>[id,Boolean(value)])),localAvailable:Boolean(portraitRasters.local)};
    },
    async importPortrait(file,isCurrent){
        const raster=await readPortraitFile(file);
        if(!isCurrent()||!studioOpen||burstState!=='idle'||contextLost)throw Error('导入已取消');
        installPortrait(raster,'local','full');portraitRasters.local=raster;portraitPersisted=savePortrait(storage,raster.url);
        prefs={...prefs,portraitPreset:'local',portraitCrop:'full'};preference.savePreferences(storage,prefs);
        syncButtons();return true;
    },
    removePortrait(){
        if(!studioOpen||burstState!=='idle'||contextLost||!portraitRasters.local)return false;
        const removed=clearPortrait(storage);portraitRasters.local=null;portraitPersisted=false;
        if(activePortraitPreset==='local')clearActivePortrait();
        const next={...prefs,portraitPreset:prefs.portraitPreset==='local'?preference.DEFAULTS.portraitPreset:prefs.portraitPreset};
        const key=resolvePortraitPreset(next.portraitPreset,portraitRasters);
        if(key==='none'){next.choreography='classic';next.portraitPreset='auto';}
        else if(next.portraitPreset!=='auto'&&key!==next.portraitPreset)next.portraitPreset='auto';
        applyPreferences(next);preference.savePreferences(storage,prefs);syncButtons();return removed;
    },
    setOpen:setStudioOpen,
    capture(portraitOnly=false) {
        if(contextLost||hidden||!studioOpen||burstState!=='idle') return Promise.reject(new Error('画面暂不可用'));
        if(portraitOnly&&!portraitData)return Promise.reject(new Error('请先导入肖像'));
        const copy=document.createElement('canvas');
        copy.width=renderer.domElement.width;copy.height=renderer.domElement.height;
        const context=copy.getContext('2d');if(!context)return Promise.reject(new Error('无法创建图片画布'));
        const oldPosition=camera.position.clone(),oldQuaternion=camera.quaternion.clone(),oldScale=heart.scale.clone();
        const oldPhase=heartU.uPhase.value,oldProgress=heartU.uProgress.value,oldChoreography=heartU.uChoreography.value;
        const oldShock=shock.visible,oldFlash=flashSprite.material.opacity;
        try{
            if(portraitOnly){
                layoutPortrait();camera.position.copy(frontCameraPos);camera.lookAt(frontTarget);heart.scale.setScalar(1);
                heartU.uChoreography.value=CHOREOGRAPHIES.portrait;heartU.uPhase.value=3;heartU.uProgress.value=0;
                shock.visible=false;flashSprite.material.opacity=0;sky.petals.visible=false;gu.uPulse.value=0;
            }
            renderWorld();context.drawImage(renderer.domElement,0,0);
        }catch(error){copy.width=copy.height=1;return Promise.reject(error);}
        finally{
            if(portraitOnly){camera.position.copy(oldPosition);camera.quaternion.copy(oldQuaternion);heart.scale.copy(oldScale);
                heartU.uPhase.value=oldPhase;heartU.uProgress.value=oldProgress;heartU.uChoreography.value=oldChoreography;
                shock.visible=oldShock;flashSprite.material.opacity=oldFlash;updateDecor();renderStill();}
        }
        return new Promise((resolve,reject)=>copy.toBlob(blob=>{copy.width=copy.height=1;blob?resolve(blob):reject(new Error('无法生成图片'));},'image/png'));
    },
    play:()=>triggerBurst(),playScene:()=>{if(paused)pauseButton.click();triggerBurst();},pause:()=>pauseButton.click(),record:startFilm,
    async preview(volume){previewSound.stop();previewSound.setEnabled(true);return await previewSound.unlock()&&previewSound.cue('preview',volume);}
});
document.getElementById('portrait-play').addEventListener('click',()=>{
    if(!portraitData||paused||studioOpen||burstState!=='idle'||contextLost||film.active||filmResultOpen)return;
    if(prefs.choreography!=='portrait'){
        if(!applyPreferences({...prefs,choreography:'portrait'}))return;
        preference.savePreferences(storage,prefs);
    }
    triggerBurst();
});
document.body.dataset.theme=prefs.theme;
document.body.dataset.quality=prefs.quality;
document.body.dataset.message=prefs.message;
applyPixelRatio();syncExperience();syncRippleStatus();updateDecor();
renderWorld(); // 首帧真正渲染完成后才收起加载提示。
clearTimeout(window.heartLoadTimer);
const loading = document.getElementById('loading'); loading.classList.remove('error'); loading.classList.add('hide');
setTimeout(() => { if (!contextLost && loading.classList.contains('hide')) loading.hidden = true; }, 700);
syncButtons();
document.body.dataset.state = 'idle'; document.body.dataset.ready = 'true';
window.dispatchEvent(new Event('heartready'));
startAnimation();
console.log('❤️ 洛布辛苦啦 · V21.0 · 50,000 粒子');
} catch (error) {
    clearTimeout(window.heartLoadTimer);
    console.error('爱心初始化失败：', error);
    window.showHeartError('暂时无法点亮爱心。请使用支持 WebGL 的浏览器，或重新加载。');
}
