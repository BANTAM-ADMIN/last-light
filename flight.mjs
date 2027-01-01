import {controls,screenHint} from './controls.mjs?v=11c300b50a614da9'
import {createTouch,screenFields} from './touch.mjs?v=11c300b50a614da9'
import {createScreen} from './screen.mjs?v=11c300b50a614da9'
import {precisionTarget} from './depth.mjs?v=11c300b50a614da9'
import {fetched,pictures,load as bring} from './load.mjs?v=11c300b50a614da9'
import {createCount} from './count.mjs?v=11c300b50a614da9'
import engine from './engine.mjs?v=11c300b50a614da9'
const $=s=>document.querySelector(s), canvas=$('canvas'), main=$('main'), vr=$('#vr'),flat=$('#flat'),full=$('#full'), msg=$('#status'), progress=$('progress')
const query=new URLSearchParams(location.search),keys=new Set(),status=s=>msg.textContent=s
// The release number, written here by tools/web-stamp.mjs. All small files of one release are asked for with it.
const build='11c300b50a614da9',release=build==='local'?'':'?v='+build
// ?at=dive:.54 starts the first flight in the middle of a scene, as practice: the saved flight stays as it is. ?at=dive:.54:auto lets
// the game fly itself. ?maps=webp takes the pictures for computers on a chip that could read those for phones.
const [scene,part='0',hand]=(query.get('at')||'').split(':')
let originalHint='',hintMethod=''
// The engine draws its captions as signs in the world. On a phone held sideways those are 8 pixels high, so the page writes them there.
const caption=$('#caption'),lines={prompt:'',subtitle:''}
let small=false
const tell=(type,key)=>M.ccall('receive',null,['string','string',...Array(6).fill('number')],[type,key,0,0,1,0,0,0])
function captions(){
 const now=!xr&&innerHeight<560
 if(now!==small){small=now;for(const type in lines)tell(type,small?'':lines[type])}
 const [who,...words]=lines.subtitle.split('\n')
 $('#captionHint').textContent=lines.prompt;$('#captionWho').textContent=who;$('#captionWords').textContent=words.join(' ')
 caption.hidden=!small||!playing||!!latest?.[screenFields.MENU]
}
function updateGuide(){
 const mode=xr?'VR':touch.method
 if(mode===hintMethod)return
 hintMethod=mode
 if(originalHint){lines.prompt=screenHint(originalHint,mode);if(!small)tell('prompt',lines.prompt)}
 captions()
}
let tabNavigation=false
const keyTaps=new Set()
const touch=createTouch($('#touch'),pause)
const diag=window.flightStats={frames:0,underruns:0,peak:0}
let target,screen,begun=false,M,gl,ptr,poses,xr,base,space,sources=[],audio,next=0,prev=0,debt=0,playing=false,ready=false
function stop(reason){
 clearInput();touch.stop()
 playing=false;main.hidden=false;caption.hidden=true
 if(xr)xr.end().catch(()=>{})
 audio?.suspend()
 status(String(reason));console.error(reason)
}
async function load(){
 for(const [there,what] of [[typeof DecompressionStream,'unpack the flight'],[typeof WebAssembly,'run the engine'],[typeof createImageBitmap,'read the pictures']])
  if(there==='undefined')throw Error('This browser is too old to '+what+'. Please update it.')
 M=await engine({canvas,locateFile:f=>new URL(f+release,import.meta.url).href,printErr:s=>{diag.log=s;console.info(s)}})
 if(!M._initgl())throw Error('WebGL 2 is required')
 gl=canvas.getContext('webgl2')
 const capable=await navigator.xr?.isSessionSupported('immersive-vr').catch(()=>false)
 if(capable){main.classList.add('xr-capable');vr.hidden=false;await gl.makeXRCompatible()}
 canvas.onwebglcontextlost=()=>stop('Graphics context lost. Reload to resume from your last save.')
 const manifest=await (await fetched('flight.json'+release)).json()
 if(release&&manifest.build!==build)throw Error('Flight changed while loading. Refresh to use the latest build.')
 diag.build=build
 const maps=pictures(gl,query.get('maps'))
 diag.textures=maps.kind;diag.chip=maps.chip
 screen=createScreen(canvas,{small:maps.small,handheld:matchMedia('(pointer:coarse)').matches})
 full.hidden=!screen.canFill
 const {rest,before,after}=await bring({M,gl,manifest,maps,progress(done,total){
  progress.value=done/total
  status('Loading flight · '+Math.round(done/1e6)+' / '+Math.ceil(total/1e6)+' MB')
 }})
 diag.megabytes=[before/1e6,after/1e6]
 status('Warming up the cockpit…')
 // Let the page show it, the engine keeps the browser busy for a while now.
 await new Promise(done=>{requestAnimationFrame(()=>setTimeout(done));setTimeout(done,300)})
 const warm=performance.now()
 target=precisionTarget(gl,M,4)
 diag.depthMode=M.clip?'reversed-float32':'standard'
 diag.samples=target.count||1
 ptr=M._initgame(+!!M.clip)>>>2
 if(!ptr)throw Error(diag.log||'Failed to initialize renderer')
 poses=M._matrices()>>>2
 diag.warmMs=Math.round(performance.now()-warm)
 window.native=(type,key,v=0,pan=0,start=1,end=0,duration=0,delay=0)=>{
  if(type==='menu'||type==='prompt'||type==='section')touch.notice(type,key)
  if(type==='prompt'){
   originalHint=key
   hintMethod=xr?'VR':touch.method
   key=screenHint(key,hintMethod)
  }
  if(type in lines){lines[type]=key;if(small)key=''}
  if(type==='save'||type==='prefs'){
   try{localStorage.setItem('afterburn.v2.'+type,key)}catch{diag.storageError=true}
  }else if(type==='exitVR'){
   queueMicrotask(()=>{if(xr)xr.end().catch(stop);else pause()})
  }else if(type==='center'){space=null;lookYaw=lookPitch=0}
  else if(type==='buzz'){
   for(const s of sources)if(key===s.handedness||key==='both')s.gamepad?.hapticActuators?.[0]?.pulse(Math.min(v,1),pan)?.catch(()=>{})
  }else M.ccall('receive',null,['string','string',...Array(6).fill('number')],[type,key,v,pan,start,end,duration,delay])
 }
 const read=k=>{try{return localStorage.getItem('afterburn.v2.'+k)||''}catch{return ''}}
 commit(Afterburn.boot(read('prefs'),read('save')))
 count.opened()
 ready=true;flat.disabled=false;vr.hidden=!capable;vr.disabled=!capable
 status(capable?'Ready · Sit comfortably and look forward':'Ready · Screen mode')
 // The sounds of the later chapters arrive while you fly.
 diag.waiting=after/1e6
 rest(bytes=>{diag.waiting-=bytes/1e6;diag.heapMB=Math.round(M.HEAPU8.length/1048576)}).catch(e=>{diag.soundError=String(e);console.warn('Some later sounds are missing. '+e)})
 diag.heapMB=Math.round(M.HEAPU8.length/1048576)
}
let latest
const count=createCount(query,diag)
function commit(state){
 M.HEAPF32.set(state,ptr);M._commit()
 latest=state
 if(!xr)touch.update(state)
 captions()
}
// Audio is queued up to 125 ms ahead. Match the camera lamp to the
// intercom block the listener hears, never the album or engine signal.
const levels=new Float32Array(256),starts=new Float64Array(256)
let written=0,playingBlock=0
function intercom(now){
 while(playingBlock+1<written&&starts[(playingBlock+1)&255]<=now)playingBlock++
 const i=playingBlock&255,age=now-starts[i]
 return written>playingBlock&&age>=0&&age<256/48000?levels[i]:0
}
function sound(){
 if(audio.state!=='running')return 0
 if(!next)written=playingBlock=0
 const now=audio.currentTime
 if(next<now){if(next)diag.underruns++;next=now+.005}
 while(next<now+(xr ? .086 : .125)){
  const p=M._pcm()>>>2, data=M.HEAPF32,buffer=audio.createBuffer(2,2048,48000)
  const lamp=M._kitEnvelopeBlock()>>>2
  for(let j=0;j<8;j++){
   const slot=written++&255
   starts[slot]=next+j*256/48000;levels[slot]=data[lamp+j]
  }
  for(let i=0;i<2;i++){
   const a=buffer.getChannelData(i)
   for(let j=0;j<a.length;j++){a[j]=data[p+2*j+i];diag.peak=Math.max(diag.peak,Math.abs(a[j]))}
  }
  const node=audio.createBufferSource()
  node.buffer=buffer;node.connect(audio.destination);node.start(next);next+=buffer.duration
 }
 const stamp=audio.getOutputTimestamp?.()
 const clock=stamp?.contextTime
 // Some browsers report a zero or stale output clock before their first
 // output callback. Fall back to the latency estimate while it settles.
 const heard=clock>0&&Math.abs(now-clock)<.6?clock:now-(audio.outputLatency||0)
 return intercom(heard)
}
function input(){
 let pad
 if(!xr){
  // A browser frame can allow touch while denying the gamepad API.
  try{
   const pads=navigator.getGamepads?.()
   if(pads)for(const p of pads)if(p?.connected&&p.mapping==='standard'){pad=p;break}
  }catch{}
  if(pad&&(pad.axes.some(v=>Math.abs(v)>.23)||pad.buttons.some(b=>b.pressed)))touch.physical('Gamepad')
 }
 // A complete keyboard tap can fall between display frames on slow screens.
 const held=!xr&&keyTaps.size?new Set([...keys,...keyTaps]):keys
 if(debt>=1)keyTaps.clear()
 return controls(held,sources,pad)
}
const clamp=x=>Math.max(-1,Math.min(1,x))
let sum=0,measured=0,miss=0
diag.quality=.84
function measure(ms){
 if(ms<=0)return
 if(!xr)screen.pace(ms)
 const budget=1000/(xr?.frameRate||60)
 diag.gapMs=Math.max(diag.gapMs||0,ms)
 sum+=ms;measured++
 if(ms>budget*1.45)miss++
 if(sum>=1000){
  diag.fps=Math.round(10000*measured/sum)/10
  diag.longIntervals=miss
  if(xr){
   if(miss>measured*.08)diag.quality=Math.max(.54,diag.quality-.06)
   else if(!miss)diag.quality=Math.min(.94,diag.quality+.015)
  }
  sum=measured=miss=0
 }
}
// Quest Browser may leave INVALID_OPERATION pending while creating the
// opaque XR framebuffer. Sample this boundary before issuing game draws.
// Never discard errors from renderer->render or steady-state frames.
function checkXRStart(){
 gl.finish()
 for(let i=0;i<8;i++){
  const e=gl.getError()
  if(e===gl.NO_ERROR)return
  diag.boundaryErrors.push(e)
  console.warn('XR layer before first draw',e)
  if(e!==gl.INVALID_OPERATION)throw Error('XR layer setup GL '+e)
 }
 throw Error('XR layer did not clear')
}
// Screen equivalent of looking around from the seat. Never feeds axes.
let lookYaw=0,lookPitch=0,drag
function clearInput(){
 keys.clear();keyTaps.clear();tabNavigation=false;touch.clear()
 if(drag&&canvas.hasPointerCapture(drag.id))canvas.releasePointerCapture(drag.id)
 drag=null
}
canvas.onpointerdown=e=>{
 if(!playing||xr||e.button!==0||drag||(!touch.active&&e.pointerType==='touch'&&!latest))return
 if((e.pointerType==='touch'||e.pointerType==='pen')&&!touch.active){
  touch.update(latest);touch.reveal()
  return
 }
 if(e.pointerType==='mouse')touch.physical()
 canvas.setPointerCapture(e.pointerId)
 drag={id:e.pointerId,x:e.clientX,y:e.clientY}
}
canvas.onpointermove=e=>{
 if(!playing||xr||drag?.id!==e.pointerId||!canvas.hasPointerCapture(e.pointerId))return
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y
 drag.x=e.clientX;drag.y=e.clientY
 lookYaw+=dx*.004
 lookPitch=Math.max(-1.52,Math.min(1.52,lookPitch-dy*.004))
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
 if(drag?.id===e.pointerId)drag=null
}
function frame(time,xf){
 if(!playing||!!xf!==!!xr||xf&&xf.session!==xr)return
 try{
 let hx=0,hy=0
 if(xf){
  if(!diag.xrStarted){
   checkXRStart()
   diag.xrStarted=true
  }
  const hz=M._refreshRate()
  if(diag.requestedHz!==hz&&xr.supportedFrameRates?.includes(hz)&&xr.updateTargetFrameRate){
   diag.requestedHz=hz
   xr.updateTargetFrameRate(hz).catch(()=>{diag.rateRejected=true})
  }
  diag.sessionHz=xr.frameRate
  if(!space){
   const start=xf.getViewerPose(base)
   if(!start){xr.requestAnimationFrame(frame);return}
   const m=start.transform.matrix,a=Math.atan2(m[8],m[10])/2
   space=base.getOffsetReferenceSpace(new XRRigidTransform(start.transform.position,{x:0,y:Math.sin(a),z:0,w:Math.cos(a)}))
  }
  const pose=xf.getViewerPose(space)
  if(!pose){prev=0;xr.requestAnimationFrame(frame);return}
  const m=pose.transform.matrix
  hx=clamp(Math.atan2(-m[8],m[10]));hy=clamp(Math.asin(clamp(-m[9])))
  if(pose.views.length!==2)throw Error('Two headset views required')
  const layer=xr.renderState.baseLayer
  M.eyeFB=layer.framebuffer
  M.ports=pose.views.map((view,i)=>{
   M.HEAPF32.set(view.transform.inverse.matrix,poses+i*32)
   M.HEAPF32.set(view.projectionMatrix,poses+i*32+16)
   const v=layer.getViewport(view);return [v.x,v.y,v.width,v.height]
  })
  sources=xr.inputSources
 }else{
  const [w,h]=screen.size()
  M.ports=[[0,0,w,h]];M.eyeFB=null;diag.pixels=[w,h];diag.level=screen.level
  const c=Math.cos(lookYaw),s=Math.sin(lookYaw),u=Math.cos(lookPitch),v=Math.sin(lookPitch)
  hx=clamp(Math.atan2(s,c));hy=clamp(lookPitch)
  M.HEAPF32.set([c,-v*s,-u*s,0,0,u,-v,0,s,v*c,u*c,0,0,0,0,1],poses)
 }
 if(prev)measure(time-prev)
 debt+=prev?Math.max(0,Math.min(6,(time-prev)*.06)):1;prev=time
 const pad=input()
 updateGuide()
 // Touch taps survive display frames in which no simulation step runs.
 while(debt>=1){
  const stepPad=!xf?touch.read(pad):pad
  commit(Afterburn.step(...stepPad,hx,hy,1));count.step(latest,!!xr);debt--
 }
 diag.kitLevel=sound()
 const dest=M.eyeFB,layer=xr?.renderState.baseLayer
 M.eyeFB=target.bind(layer?.framebufferWidth||canvas.width,layer?.framebufferHeight||canvas.height)
 diag.triangles=M._drawEyes(M.ports.length,...M.ports[0].slice(2),debt,xr?diag.quality:screen.detail,diag.kitLevel)
 if(diag.triangles<0)throw Error(diag.log)
 target.present(dest)
 diag.draws=M._draws();diag.ranges=M._drawRanges();diag.multi=M._multiDraws();diag.frames++
 ;(xr||window).requestAnimationFrame(frame)
 }catch(e){stop(e)}
}
function pause(){
 if(playing){Afterburn.suspend();clearInput();touch.stop();audio.suspend();next=prev=0;playing=false;main.hidden=false;caption.hidden=true;screen.awake(false);status('Flight suspended · Select a mode to resume')}
}
async function begin(immersive,touched=false){
 if(!ready||playing||xr||diag.joining)return
 clearInput();touch.stop()
 diag.joining=true;status(immersive?"Starting VR…":"Starting flight…")
 try{
 // An iPhone with its side switch on silent plays this like a film, not like a ringtone.
 if(navigator.audioSession)navigator.audioSession.type='playback'
 audio??=new AudioContext({sampleRate:48000});audio.resume()
 if(immersive){
  xr=await navigator.xr.requestSession('immersive-vr')
  xr.addEventListener('end',()=>{pause();xr=null;space=null;sources=[]})
  diag.requestedHz=null;diag.xrStarted=false;diag.boundaryErrors=[]
  base=await xr.requestReferenceSpace('local')
  base.addEventListener('reset',()=>{space=null})
  xr.addEventListener('visibilitychange',()=>{
   if(xr?.visibilityState==='hidden'){Afterburn.suspend();audio.suspend();next=prev=0}
   else if(playing)audio.resume()
  })
  xr.updateRenderState({depthNear:.06,depthFar:90000,baseLayer:new XRWebGLLayer(xr,gl,{alpha:true,antialias:false,depth:false,framebufferScaleFactor:.8})})
 }
 if(scene&&!begun)try{Afterburn.seek(scene,Number(part)||0,hand==='auto'?1:0)}catch(e){console.warn('No scene '+scene+'. '+e)}
 begun=true
 main.hidden=true;playing=true;prev=debt=0;screen.awake(true);screen.settle()
 if(!immersive){touch.update(latest);touch.start(touched)}
 ;(xr||window).requestAnimationFrame(frame)
 }catch(e){stop(e)}finally{diag.joining=false}
}
vr.onclick=()=>begin(true)
let lastTouch=false
flat.onpointerdown=e=>{lastTouch=e.pointerType==='touch'||e.pointerType==='pen'}
flat.onclick=e=>{
 const touched=lastTouch||e.pointerType==='touch'||e.pointerType==='pen'
 // Android hides its bars for a game. On an iPad a downward drag would end the full screen, there it stays a choice.
 if(ready&&touched&&!main.classList.contains('xr-capable')&&/Android/.test(navigator.userAgent)&&screen.canFill)screen.whole()
 begin(false,touched);lastTouch=false
}
full.onclick=()=>screen.whole(!document.fullscreenElement).then(()=>{if(document.fullscreenElement)navigator.keyboard?.lock?.(['Escape']).catch(()=>{})})
document.onfullscreenchange=()=>{
 full.textContent=document.fullscreenElement?'Leave full screen':'Full screen'
 // The browser keeps the key or gesture that ended it. In flight it means the same as Escape.
 if(!document.fullscreenElement&&playing&&!xr&&latest&&!latest[screenFields.MENU])keyTaps.add('Escape')
}
onkeydown=e=>{
 if(!playing)return
 if(!xr){
  if(e.metaKey||e.ctrlKey||e.altKey)return
  if(e.code==='Tab'){tabNavigation=true;return}
  if(tabNavigation&&(e.code==='Enter'||e.code==='Space')&&e.target?.matches?.('#touchMenu button'))return
  if(!/^(Arrow(Up|Down|Right|Left)|Key[WASDQEXBYGLRF]|Enter|Escape|Space|ShiftLeft|ShiftRight)$/.test(e.code))return
  tabNavigation=false
  touch.physical()
  if(!e.repeat)keyTaps.add(e.code)
 }
 keys.add(e.code)
 if(e.code==='Space'||e.code==='Enter'||e.code.startsWith('Arrow'))e.preventDefault()
}
addEventListener('pointerdown',()=>{tabNavigation=false},true)
onkeyup=e=>keys.delete(e.code)
onblur=clearInput
addEventListener('resize',()=>{if(!xr&&touch.active)clearInput()})
document.onvisibilitychange=()=>{if(document.hidden&&!xr)pause()}
load().catch(stop)
