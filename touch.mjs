// Web screen controls feed the existing native pad contract. This module
// never constructs a head pose, reads device orientation or drives WebXR.
export const screenFields={MENU:76,SELECT:77,TOTAL:78,ACTIVE:90,ONE_HAND:124}
const bits={a:1,b:2,x:4,y:8,drift:16,guard:32,missile:64,laser:128,level:256,center:512,menu:1024}
const clamp=n=>Math.min(1,Math.max(-1,n))
const idle=[0,0,0,0,0]
// Preserve the native guide order and menu behavior while describing
// the controls that are actually on a phone or tablet.
const touchGuide={
 'Left stick':['Steering','Drag Steer to fly. Push up to climb. Release for guidance when flight assist is on.'],
 'Right stick':['Roll','Drag Roll left or right to bank. Open Systems and tap Level to level out.'],
 'Left grip':['Thrusters','Open Systems and hold Drift. Drag Roll sideways to strafe or vertically to change height.'],
 Triggers:['Weapons','Hold Laser to fire. Tap Missile when a missile lock fills.'],
 'Cockpit switch':['Action','Tap A to wave, flip a switch or answer a call. Hold A for a scanner ping.'],
 'Right Touch only':['Controller layout','Keep Controllers on Auto in Flight setup for independent steering and roll. Use a connected controller or keyboard to hide the touch controls.'],
 'One-hand menu':['Changing controls','Tap the screen to bring touch controls back. Use Menu to pause and Center to return to a forward view.'],
 Decisions:['Decisions','Use X to approve, B to wait, Y to ignite and Safety to lift or close the guard. These controls also appear under Systems.'],
 'Menu and seat':['Menu and view','Tap Menu to pause. Drag the view to look around. Tap Center to look ahead. Exit to browser returns to the launcher.']
}

const keysGuide={
 'Left stick':['Steering','Use WASD or the arrow keys. W or Up climbs. Release for guidance when flight assist is on.'],
 'Right stick':['Roll','Hold Q or E to roll. Press L to level the ship.'],
 'Left grip':['Thrusters','Hold Shift with WASD or the arrows to strafe, lift or descend.'],
 Triggers:['Weapons','Hold Space to fire. Press F when you have missile lock.'],
 'Cockpit switch':['Action','Press Enter to use a switch, answer a call or wave. Hold Enter for a scanner ping.'],
 Decisions:['Decisions','Press X to approve, B to wait, Y to ignite and G to lift or close the safety cover.'],
 'Menu and seat':['Menu and view','Drag the view with the mouse. Press R to look ahead or Escape to pause. B or Escape returns to the previous menu.'],
 'Right Touch only':['Changing controls','Use a gamepad or tap the screen to switch controls. The button alongside Back cycles the control guide.'],
 'One-hand menu':['Menus','Click a row or move with the arrow keys and press Enter. In Flight setup, use left and right to adjust the selected setting.']
}
const padGuide={
 'Left stick':['Steering','Steer with the left stick. Push up to climb. Release for guidance when flight assist is on.'],
 'Right stick':['Roll','Use the right stick to roll. Click the left stick to level out.'],
 'Left grip':['Thrusters','Hold LB and move the right stick sideways to strafe, up to lift or down to descend.'],
 Triggers:['Weapons','Hold RT to fire. Press LT when you have missile lock.'],
 'Cockpit switch':['Action','Press A to use a switch, answer a call or wave. Hold A for a scanner ping.'],
 Decisions:['Decisions','Use X to approve, B to wait, Y to ignite and RB to lift or close the safety cover.'],
 'Menu and seat':['Menu and view','Press Start to pause. Click the right stick to look ahead. Holding it also pauses.'],
 'Right Touch only':['Changing controls','Use the keyboard or tap the screen to change controls. Select Auto for twin-stick steering.'],
 'One-hand menu':['Menus','Use either stick or the D-pad to move. A selects and B goes back. Adjust settings with left and right.']
}
export function createTouch(root,leave){
 const $=q=>root.querySelector(q)
 const panel=$('#touchMenu'),flight=$('#touchFlight'),rows=$('#touchRows')
 const more=$('#touchMore'),extra=$('#touchDecisions'),aux=$('#touchAux')
 const back=$('#touchBack'),select=$('#touchSelect')
 const pads=new Map(),held=new Set()
 let screen=false,active=false,opened=false,pending=0
 const choose=$('#chooseInput')
 let method='Keyboard'
 const guides={Keyboard:keysGuide,Touch:touchGuide,Gamepad:padGuide}
 let page=-1,index=-1,count=0,locked=0,nav=null,gap=false
 let section='',prompt='',menu=[],one=false,choice=''
 let drawn='',lit=-1,dirty=true
 const steer=$('[data-pad=steer]'),roll=$('[data-pad=roll]')

 function release(id,cancel=false){
  const p=pads.get(id)
  if(!p)return
  pads.delete(id);held.delete(p.el)
  p.el.classList.remove('down')
  if(p.knob)p.knob.style.transform=''
  // Latch a complete tap between two steps until the next *simulation*
  // tick. A cancellation must never turn into a delayed switch press.
  if(!cancel&&!p.seen)pending|=p.bit
  if(p.el.hasPointerCapture(id))p.el.releasePointerCapture(id)
 }
 function clear(){
  for(const id of pads.keys())release(id,true)
  pending=0;nav=null;gap=false
 }
 function move(p,e){
  if(!p.knob)return
  let x=(e.clientX-p.cx)/p.rx,y=(p.cy-e.clientY)/p.ry
  if(p.el===steer){
   const length=Math.max(1,Math.hypot(x,y))
   x/=length;y/=length
  }else{
   x=clamp(x);y=clamp(y)
  }
  // Fractional pixels can otherwise keep a centered pad slightly off
  // zero. The flight model applies its regular 13% dead zone afterward.
  if(Math.hypot(x,y)<.07)x=y=0
  p.x=x;p.y=y
  p.knob.style.transform='translate('+x*p.rx+'px,'+(-y*p.ry)+'px)'
 }
 for(const el of root.querySelectorAll('[data-pad],[data-key]')){
  el.addEventListener('pointerdown',e=>{
   if(!active||page||e.button!==0||held.has(el)||pads.has(e.pointerId))return
   e.preventDefault()
   const knob=el.querySelector('i'),key=el.dataset.key
   const p={el,knob,bit:bits[key]||0,seen:false,x:0,y:0}
   if(knob){
    const r=el.getBoundingClientRect(),thumb=knob.getBoundingClientRect()
    p.cx=r.x+r.width/2;p.cy=r.y+r.height/2
    p.rx=Math.max(1,(r.width-thumb.width)/2)
    p.ry=Math.max(1,(r.height-thumb.height)/2)
   }
   el.setPointerCapture(e.pointerId)
   el.classList.add('down')
   pads.set(e.pointerId,p);held.add(el);move(p,e)
  })
  el.addEventListener('pointermove',e=>{
   const p=pads.get(e.pointerId)
   if(p&&p.el===el)move(p,e)
  })
  el.addEventListener('pointerup',e=>release(e.pointerId))
  for(const type of ['lostpointercapture','pointercancel'])el.addEventListener(type,e=>{
   if(pads.get(e.pointerId)?.el===el)release(e.pointerId,true)
  })
  // Keyboard and accessibility activations can generate a click alone.
  if(el.dataset.key)el.addEventListener('click',e=>{
   if(active&&!page&&e.detail===0)pending|=bits[el.dataset.key]
  })
 }
 root.addEventListener('contextmenu',e=>e.preventDefault())
 function tools(){
  const show=opened||!!choice
  more.setAttribute('aria-expanded',String(show))
  more.textContent=opened?'Close':choice?'More':'Systems'
  extra.hidden=!show;aux.hidden=!opened
  flight.classList.toggle('open',show)
  $('[data-key=x] span').textContent=choice==='decide'?'Fire':choice==='drain'?'Fire':'Yes'
  $('[data-key=b] span').textContent=prompt.includes('Reconsider')?'Reconsider':'Wait'
  $('[data-key=y]').hidden=!opened&&choice!=='decide'
  $('[data-key=guard]').hidden=!opened&&choice==='drain'
  $('[data-key=x]').hidden=$('[data-key=b]').hidden=!opened&&choice==='guard'
 }
 more.addEventListener('click',()=>{
  opened=!opened
  if(!opened)for(const [id,p] of pads)if(extra.contains(p.el)||aux.contains(p.el))release(id,true)
  tools()
 })
 function menuView(){
  if(!screen||!page||menu.length<5)return
  const guide=guides[method]
  panel.dataset.page=String(page)
  choose.textContent=method
  choose.hidden=page!==1&&page!==2&&page!==4&&page!==5
  $('#touchSub').textContent=page===4?(active?'Tap a setting to change it':'Use left or right to adjust'):page===5?(active?'Tap a control for help':'Select a control for help'):menu[1]
  $('#touchTitle').textContent=page===5?method+' controls':menu[0]
  select.hidden=page!==5
  select.textContent=index===count-1?'Back':'Next'
  const selected=menu[4+index]
  $('#touchHint').textContent=selected==='Exit VR'?'Suspend flight and return to the launcher.':
   page===5&&guide[selected]?guide[selected][1]:selected==='Controls'?'Learn the '+method.toLowerCase()+' controls, view and flight systems.':menu[2]
  back.textContent=page===1?'Close':page===2?'Resume':'Back'
  const names=menu.slice(4),key=page+'\n'+(page===5?method:'')+'\n'+names.join('\n')
  if(key!==drawn){
   const at=rows.scrollTop,oldPage=drawn.split('\n')[0]
   rows.replaceChildren(...names.map((label,n)=>{
    const button=document.createElement('button')
    button.type='button';button.dataset.row=String(n)
    button.textContent=label==='Exit VR'?'Exit to browser':page===5&&guide[label]?guide[label][0]:
      page===4&&/^(Controllers|Haptics|Refresh rate)/.test(label)?'VR '+label:label
    return button
   }))
   rows.scrollTop=oldPage===String(page)?at:0
   drawn=key;lit=-1
  }
  if(index!==lit){
   rows.children[lit]?.removeAttribute('aria-current')
   const item=rows.children[index]
   if(item){
    item.setAttribute('aria-current','true')
    if(!nav||nav.row===index)item.scrollIntoView({block:'nearest'})
   }
   lit=index
  }
 }
 rows.addEventListener('click',e=>{
  const button=e.target.closest('[data-row]')
  if(!button||!screen||!page)return
  const row=Number(button.dataset.row)
  // Guide entries show the selected help text. A would advance again.
  nav={row,button:page===5&&row<count-1?0:bits.a}
 })
 select.addEventListener('click',()=>{if(screen&&page)nav={row:index,button:bits.a}})
 back.addEventListener('click',()=>{
  if(!screen||!page)return
  if(page===1)leave()
  else nav={row:index,button:bits.b}
 })
 function draw(){
  root.hidden=!screen||!(active||page)
  document.body.classList.toggle('touch-live',active)
  if(root.hidden)return
  panel.hidden=!page;flight.hidden=!!page
  if(page)menuView()
  else tools()
 }
 function notice(type,value){
  dirty=true
  if(type==='menu')menu=value?value.split('\n'):[]
  else if(type==='section')section=value
  else if(type==='prompt')prompt=value
 }
 // The selected row is acknowledged by the simulation before the next
 // pulse. Respect its short menu lock, chapter skips and input suppression.
 function menuInput(base){
  if(!nav||locked>0)return base
  if(gap){gap=false;return base}
  if(nav.row===index||nav.row>=count){
   const bit=nav.row===index?nav.button:0
   nav=null;gap=true
   return bit?[bit,0,0,0,0]:idle
  }
  let d=nav.row-index
  if(Math.abs(d)>count*.5)d-=Math.sign(d)*count
  gap=true
  return page===3&&Math.abs(d)>=6?[0,Math.sign(d),0,0,0]:[0,0,-Math.sign(d),0,0]
 }
 function update(state){
  const F=screenFields
  const next=state[F.MENU]
  const changed=next!==page
  if(changed){
   clear();opened=false;page=next;locked=page===7?35:page?7:0
  }else if(locked>0)locked--
  const rowChanged=index!==state[F.SELECT]
  index=state[F.SELECT];count=state[F.TOTAL];one=!!state[F.ONE_HAND]
  const now=page?'':state[F.ACTIVE]&&section==='decide'?'decide':
      state[F.ACTIVE]&&section==='threshold'?'drain':
      /(?:Safety|safety|Right grip|Engines only|to cancel)/.test(prompt)?'guard':''
  if(now!==choice){
   dirty=true
   // A consequential choice requires a fresh press. Its buttons may
   // also disappear while held, so disarm them on exit.
   clear()
   choice=now;opened=false
  }
  if(screen&&(active||page||changed)&&(changed||rowChanged||dirty))draw()
  dirty=false
 }
 function read(base){
  if(!screen)return base
  if(page)return menuInput(base)
  // An explicit Right Touch preference is shared with immersive mode.
  // Keep a keyboard or a standard pad playable after changing modes.
  if(!one&&(!active||!pending&&!pads.size))return base
  let buttons=pending|base[0],lx=base[1],ly=base[2],rx=base[3],ry=base[4]
  let rolling=Math.abs(rx)>.12||Math.abs(ry)>.12||!!(buttons&bits.drift)
  pending=0
  for(const p of pads.values()){
   if(p.el===steer){lx=p.x;ly=p.y}
   else if(p.el===roll){rx=p.x;ry=p.y;rolling=true}
   else if(!p.seen||p.bit!==bits.center)buttons|=p.bit
   p.seen=true
  }
  if(one){
   // Preserve a user's forced right-Touch preference. With Auto and
   // Two Touch these remain independent axes, just like a standard pad.
   if(rolling&&!choice){
    buttons|=bits.guard
    if(buttons&bits.drift)buttons|=bits.b
   }else{
    rx=choice?0:lx;ry=choice?0:ly
   }
   if(buttons&bits.level)buttons|=bits.b
  }
  return [buttons,lx,ly,rx,ry]
 }
 function setMethod(name){
  if(!screen||method===name||pads.size)return
  method=name;active=name==='Touch';opened=false
  clear();draw()
 }
 function reveal(){setMethod('Touch')}
 choose.addEventListener('click',()=>{
  setMethod(method==='Keyboard'?'Touch':method==='Touch'?'Gamepad':'Keyboard')
 })
 root.addEventListener('pointerdown',e=>{
  if(page&&e.target!==choose&&(e.pointerType==='touch'||e.pointerType==='pen'))reveal()
 },true)
 return {
  start(touched){
   screen=true
   active=!!(touched||matchMedia('(pointer:coarse)').matches||(navigator.maxTouchPoints>0&&matchMedia('(hover:none)').matches))
   method=active?'Touch':'Keyboard';draw()
  },
  stop(){screen=false;clear();active=false;opened=false;draw()},
  physical(kind='Keyboard'){setMethod(kind)},
  get method(){return method},
  notice,reveal,clear,update,read,
  get active(){return active}
 }
}
