// What a flat screen gets: how many pixels, how much distant detail, the whole display if wanted, and no sleep while flying.
// Nothing here runs in a headset, which has its own rules in flight.mjs.

// From weak to strong: pixels for each CSS pixel, distant detail. The first number never exceeds what the display has.
const steps=[[.55,.54],[.7,.6],[.85,.66],[1,.72],[1,.84],[1.25,.84],[1.5,.84],[1.75,.84],[2,.84],[2,.94],[2.5,.94],[3,.94]]
export function createScreen(canvas,{small,handheld}){
 const dpr=Math.max(.5,devicePixelRatio||1),rows=steps.filter(([scale])=>scale<=dpr+.01)
 if(rows.at(-1)[1]<.94)rows.push([rows.at(-1)[0],.94])
 // A handheld starts in the middle and climbs. A computer with a card of its own starts with every pixel.
 const middle=rows.findLastIndex(([scale,detail])=>scale<=(handheld?1.5:1)&&detail<=.84)
 let at=small||handheld?middle:rows.length-1,failed=rows.length,patience=30,since=0
 let good=0,slow=0,seen=0,rest=40
 const screen={
  get scale(){return rows[at][0]},get detail(){return rows[at][1]},get level(){return at+1+'/'+rows.length},
  // Call before drawing. Returns the size of the picture in real pixels.
  size(){
   const width=canvas.clientWidth||innerWidth,height=canvas.clientHeight||innerHeight
   // 4K at four samples a pixel is where a picture stops looking better.
   const scale=Math.min(screen.scale,Math.sqrt(8.3e6/(width*height)))
   const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale))
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;rest=Math.max(rest,8)}
   return [w,h]
  },
  // Time from one picture to the next. The flight needs 60 a second, a faster display may keep its own pace.
  pace(ms){
   since+=ms
   if(rest>0){rest--;return}
   if(ms>400)return
   seen++;if(ms>25)slow++
   if(seen<60)return
   const share=slow/seen;seen=slow=0
   if(share>.12){
    good=0
    if(at>0){
     // What failed is not tried again for a while, each time longer.
     if(since<20000)patience=Math.min(600,patience*2)
     failed=at;since=0;at=Math.max(0,at-(share>.5?2:1));rest=20
    }
   }else if(share<.02){
    if(since>patience*1000)failed=rows.length
    if(++good>=5&&at+1<Math.min(rows.length,failed)){at++;good=0;since=0;rest=20}
   }else good=0
  },
  settle(){rest=40;seen=slow=0},
  // Android hides its bars for a game. Elsewhere the button on the first page does it, because a downward drag on an iPad would end it.
  whole(on=true){
   const root=document.documentElement
   if(on===!!document.fullscreenElement)return Promise.resolve()
   return Promise.resolve(on?root.requestFullscreen?.({navigationUI:'hide'}):document.exitFullscreen?.()).catch(()=>{})
  },
  get canFill(){return !!document.fullscreenEnabled&&!matchMedia('(display-mode: fullscreen)').matches}
 }
 let lock
 screen.awake=async on=>{
  try{if(on)lock??=await navigator.wakeLock?.request('screen');else{await lock?.release();lock=null}}catch{lock=null}
 }
 return screen
}
