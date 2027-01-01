// Anonymous totals: flights started, chapters reached, flights finished, kind of device. No name, no number for a person, no cookie.
// Nothing is sent when the browser asks not to be tracked, in practice flights, on a home network or in tests. ?count=off turns it off for good on this device.
const place='https://abacus.jasoncameron.dev/hit/k5ee916aa803cd156a7e9a3ef/'
export const countFields={TIME:0,CHAPTER:43,PRACTICE:46,PHASE:106,TITLE:114}
const F=countFields,note='afterburn.v2.count'
const recall=k=>{try{return localStorage.getItem(k)}catch{return null}},keep=(k,v)=>{try{localStorage.setItem(k,v)}catch{}}
export function createCount(query,diag){
 const want=query.get('count'),test=want==='test'
 if(want==='off')keep(note+'.off','1')
 if(want==='on')try{localStorage.removeItem(note+'.off')}catch{}
 const quiet=recall(note+'.off')||query.has('at')||navigator.globalPrivacyControl||navigator.doNotTrack==='1'||navigator.webdriver||!/\.github\.io$/.test(location.hostname)
 const sent=diag.counted=[]
 const hit=key=>{
  if(!test&&quiet)return
  sent.push(key)
  if(!test)fetch(place+key,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',keepalive:true}).catch(()=>{})
 }
 const device=vr=>vr?'vr':!matchMedia('(pointer:coarse)').matches?'computer':Math.min(screen.width,screen.height)<600?'phone':'tablet'
 let title=true,far=-1,done=false
 const save=()=>keep(note,far+(done?' done':''))
 return {
  opened(){hit('opened')},
  // Once per step of the game. Only looks at five numbers.
  step(s,vr){
   if(s[F.TITLE]>0){title=true;return}
   if(s[F.PRACTICE])return
   const chapter=s[F.CHAPTER]
   if(title){
    title=false
    if(chapter===0&&s[F.TIME]<.5){far=0;done=false;save();hit('start');hit('start-'+device(vr))}
    else{const [a,b]=(recall(note)||'').split(' ');far=a?+a:chapter;done=b==='done'}
   }
   if(chapter>far){far=chapter;save();hit('reach-'+String(chapter).padStart(2,'0'))}
   if(s[F.PHASE]===2&&!done){done=true;save();hit('finish')}
  }
 }
}
