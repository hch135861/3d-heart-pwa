// Render the entire timeline at fixed timestamps. No animation frame or wall
// clock controls the movie length. The encoder and media never leave the device.
import {MAX_FILM_BYTES} from './luobu-film.v9.0.mjs';

export const FPS=30;
export const frameExportAvailable=()=>typeof VideoEncoder==='function'&&typeof VideoFrame==='function';

export async function selectEncoder(canvas,audio){
    if(!frameExportAvailable()||(audio&&typeof AudioEncoder!=='function'))return null;
    const media=await import('../vendor/mediabunny-1.66.8/mediabunny.min.mjs');
    const {width,height}=canvas;
    const videoQuality=new media.Quality({bitrate:width*height>500000?5600000:3500000});
    const audioQuality=new media.Quality({bitrate:128000});
    for(const [videoCodec,audioCodec,ext] of [['avc','aac','mp4'],['vp8','opus','webm']]){
        if(audio&&!await media.canEncodeAudio(audioCodec,{
            numberOfChannels:audio.numberOfChannels,sampleRate:audio.sampleRate,quality:audioQuality
        }))continue;
        if(await media.canEncodeVideo(videoCodec,{width,height,frameRate:FPS,quality:videoQuality})){
            return {media,videoCodec,audioCodec,ext,videoQuality,audioQuality};
        }
    }
    return null;
}

function soundtrack(audio,volume,seconds){
    const length=Math.round(seconds*audio.sampleRate);
    const buffer=new AudioBuffer({numberOfChannels:audio.numberOfChannels,length,sampleRate:audio.sampleRate});
    for(let channel=0;channel<buffer.numberOfChannels;channel++){
        const samples=audio.getChannelData(channel),out=buffer.getChannelData(channel);
        const count=Math.min(samples.length,length);
        for(let i=0;i<count;i++)out[i]=samples[i]*volume;
    }
    return buffer;
}

export async function exportMovie(config,{canvas,draw,audio,volume,seconds,signal,onProgress}){
    const {media,videoCodec,audioCodec,ext,videoQuality,audioQuality}=config;
    const output=new media.Output({
        format:ext==='mp4'?new media.Mp4OutputFormat():new media.WebMOutputFormat(),
        target:new media.BufferTarget()
    });
    let encoded=0,bytes=0;
    const video=new media.CanvasSource(canvas,{
        codec:videoCodec,quality:videoQuality,latencyMode:'quality',keyFrameInterval:1,
        onEncodedPacket(packet){encoded++;bytes+=packet.data.byteLength;}
    });
    output.addVideoTrack(video,{frameRate:FPS});
    const sound=audio?new media.AudioBufferSource({codec:audioCodec,quality:audioQuality}):null;
    if(sound)output.addAudioTrack(sound);
    const total=seconds*FPS;
    const cancel=()=>{if(output.state==='started')void output.cancel().catch(()=>{});};
    signal.addEventListener('abort',cancel,{once:true});
    try{
        signal.throwIfAborted();
        await output.start();
        const render=async()=>{
            let lastYield=performance.now();
            for(let n=0;n<total;n++){
                signal.throwIfAborted();
                if(bytes>MAX_FILM_BYTES)throw Error('影片超过 32 MB 上限，请切换节能画质。');
                const t=n/FPS;
                const act=draw(t);
                await video.add(t,1/FPS);
                onProgress(act,n+1,total);
                if(performance.now()-lastYield>45){
                    await new Promise(resolve=>setTimeout(resolve,0));
                    lastYield=performance.now();
                }
            }
            video.close();
        };
        const addSound=async()=>{
            if(!sound)return;
            await sound.add(soundtrack(audio,volume,seconds));
            sound.close();
        };
        await Promise.all([render(),addSound()]);
        signal.throwIfAborted();
        await output.finalize();
        signal.throwIfAborted();
        if(encoded!==total)throw Error('编码帧数不完整，请改用实时录制。');
        const data=output.target.buffer;
        if(!data?.byteLength||data.byteLength>MAX_FILM_BYTES)throw Error('影片大小异常，请调整画幅。');
        return {blob:new Blob([data],{type:'video/'+ext}),ext,encoded};
    }finally{
        signal.removeEventListener('abort',cancel);
        if(output.state==='started')await output.cancel().catch(()=>{});
    }
}
