// Touch and a standard dual-stick gamepad feed the same OpenXR input bits.
const pressed=(g,i,threshold=.5)=>{
 const b=g.buttons[i]
 return b?.value==null?!!b?.pressed:b.value>threshold
}
export function controls(keys,sources,pad){
 const key=k=>Number(keys.has(k))
 let bits=key('Enter')|key('KeyB')*2|key('KeyX')*4|key('KeyY')*8|key('ShiftLeft')*16|key('KeyG')*32|key('KeyF')*64|key('Space')*128|key('KeyL')*256|key('KeyR')*512|key('Escape')*1024
 let lx=key('KeyD')-key('KeyA'),ly=key('KeyW')-key('KeyS'),rx=key('KeyE')-key('KeyQ'),ry=0
 if(keys.has('ArrowUp')||keys.has('ArrowDown'))ly=key('ArrowUp')-key('ArrowDown')
 if(keys.has('ArrowRight')||keys.has('ArrowLeft'))lx=key('ArrowRight')-key('ArrowLeft')
 if(key('ShiftLeft')||key('ShiftRight')){
  bits|=16
  if(!rx)rx=lx
  ry=ly;lx=ly=0
 }
 if(pad){
  for(let i=0;i<8;i++)if(pressed(pad,i,i>=6?.43:i>=4?.55:.5))bits|=1<<i
  if(pressed(pad,9))bits|=1024
  if(pressed(pad,10))bits|=256
  if(pressed(pad,11))bits|=512
  const a=pad.axes
  const dx=Number(pressed(pad,15))-Number(pressed(pad,14))
  const dy=Number(pressed(pad,12))-Number(pressed(pad,13))
  lx=lx||dx||a[0]||0;ly=ly||dy||-a[1]||0;rx=rx||a[2]||0;ry=ry||-a[3]||0
 }
 let right=false,left=false
 for(const s of sources){
  const g=s.gamepad
  if(!g||s.hand||!['left','right'].includes(s.handedness))continue
  const r=s.handedness==='right'
  if(pressed(g,0,.43))bits|=r?128:64
  if(pressed(g,1,.55))bits|=r?32:16
  if(pressed(g,3))bits|=r?512:256
  if(pressed(g,4))bits|=r?1:4
  if(pressed(g,5))bits|=r?2:8
  const stick=g.axes.length>=4?2:0
  const x=g.axes[stick]||0,y=-(g.axes[stick+1]||0)
  if(r){rx=x;ry=y;right=true}else{lx=x;ly=y;left=true}
 }
 if(right&&!left)bits|=2048
 if((bits&768)===768)bits|=1024
 return [bits,lx,ly,rx,ry]
}

// Translate only authored input prompts. Dialogue, chapter timing, decisions
// and the controller instructions the player sees in immersive VR stay intact.
export function screenHint(source,device){
 if(!source||device==='VR')return source
 const touch=device==='Touch',keys=device==='Keyboard'
 if(source==='Left stick Steer / Right stick Roll'||source==='Right stick Steer / Grip + stick Roll')
  return touch?'Drag Steer to fly / Drag Roll to bank':keys?'WASD or arrows to fly / Q and E to roll':source
 if(source.startsWith('Left Menu ')||source.startsWith('Hold stick Pause'))
  return touch?'Tap Menu to pause / Center to look ahead':keys?'Esc to pause / Drag to look / R to center':'Start to pause / Click right stick to center'
 if(!touch&&!keys)return source
 const steer=touch?'Steer':'WASD'
 let text=source.replace(/\bright grip safety\b/i,touch?'Safety':'G Safety')
  .replace(/\bright grip\b/i,touch?'Safety':'G').replace(/\bleft grip\b/i,touch?'Drift':'Shift')
  .replace(/\bleft trigger\b/i,touch?'Missile':'F').replace(/\b(?:right )?trigger\b/i,touch?'Laser':'Space')
  .replace(/\bleft stick up\b/i,touch?'Steer up':'W or Up').replace(/\bleft stick down\b/i,touch?'Steer down':'S or Down')
  .replace(/\b(?:the )?left stick\b/i,steer)
  .replace(/\b(?:right stick|Grip \+ stick|stick) left or right\b/i,touch?'Roll left or right':'Q or E')
  .replace(/\b(?:right stick|Grip \+ stick|stick) (left|right)\b/i,(_,d)=>touch?'Roll '+d:d.toLowerCase()==='left'?'Q':'E')
  .replace(/\b(?:right stick|Grip \+ stick) roll\b/i,touch?'Drag Roll':'Q or E to roll')
  .replace(/\bright stick\b/i,touch?'Roll':'Q or E')
  .replace('Roll / Hold Roll','Hold Roll')
  .replace('Ease off the stick',touch?'Release Steer':'Release the keys')
 if(keys)text=text.replace(/^(Hold )?A /,(_,hold)=>(hold||'')+'Enter ')
 return text
}
