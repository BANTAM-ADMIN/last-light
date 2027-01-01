// Brings the baked files of tools/web-pack.mjs into the engine and onto the graphics card.
import {expand} from './wire.mjs?v=fcce6a89a2fcb463'

// A phone changes cells and a Wi-Fi link drops. Ask again before giving up.
export async function fetched(path,options={}){
 for(let wait=400;;wait*=2.5){
  try{
   const answer=await fetch(path,{cache:path.startsWith('data/')?'force-cache':'no-cache',...options})
   if(answer.ok)return answer
   if(answer.status<500)throw Object.assign(Error(path+' HTTP '+answer.status),{final:true})
   throw Error(path+' HTTP '+answer.status)
  }catch(e){
   if(e.final||wait>16000)throw e
   await new Promise(done=>setTimeout(done,wait))
  }
 }
}
async function part({path,size,zip,lanes},options){
 const answer=await fetched(path,options)
 const data=new Uint8Array(await (zip?new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))):answer).arrayBuffer())
 if(data.length!==size)throw Error('Incomplete download '+path)
 if(!lanes)return data
 const out=new Uint8Array(size);expand(out,data,lanes);return out
}
async function each(list,workers,work){
 const queue=[...list]
 await Promise.all(Array.from({length:workers},async()=>{while(queue.length)await work(queue.shift())}))
}

// ASTC stays packed on the card. A chip without it gets WebP, unpacked by the browser, and a small chip gets that no larger than 1024.
export function pictures(gl,wanted){
 const astc=wanted!=='webp'&&gl.getExtension('WEBGL_compressed_texture_astc')
 let chip=String(gl.getParameter(gl.RENDERER)),info
 if(chip.startsWith('WebKit')&&(info=gl.getExtension('WEBGL_debug_renderer_info')))chip=String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
 const small=/Intel|Mali|Adreno|PowerVR|VideoCore|SwiftShader|llvmpipe|softpipe|Basic Render/i.test(chip)&&!/Arc/.test(chip)||navigator.deviceMemory<8
 return {kind:astc?'astc':'webp',chip,small,limit:small?1024:4096,
  async upload([name,w,h,levels,at,n],data){
   const texture=gl.createTexture()
   if(astc){
    const view=new DataView(data.buffer,data.byteOffset+at,n),first=view.getUint32(0,true)
    // As in the engine's own MapSet::load, the size of the first level tells the block.
    const edge=[4,5,6].find(b=>Math.ceil(w/b)*Math.ceil(h/b)*16===first)
    if(!edge)throw Error('Unknown block size in texture '+name)
    const format=astc[`COMPRESSED_RGBA_ASTC_${edge}x${edge}_KHR`]
    gl.bindTexture(gl.TEXTURE_2D,texture)
    gl.texStorage2D(gl.TEXTURE_2D,levels,format,w,h)
    for(let level=0,p=0;level<levels;level++){
     const size=view.getUint32(p,true);p+=4
     gl.compressedTexSubImage2D(gl.TEXTURE_2D,level,0,0,w,h,format,data.subarray(at+p,at+p+size))
     p+=size;w=Math.max(1,w>>1);h=Math.max(1,h>>1)
    }
   }else{
    const scale=Math.min(1,this.limit/Math.max(w,h))
    const size=scale<1?{resizeWidth:Math.round(w*scale),resizeHeight:Math.round(h*scale),resizeQuality:'high'}:{}
    const image=await createImageBitmap(new Blob([data.subarray(at,at+n)],{type:'image/webp'}),{premultiplyAlpha:'none',colorSpaceConversion:'none',...size})
    gl.bindTexture(gl.TEXTURE_2D,texture)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB8,image.width,image.height,0,gl.RGB,gl.UNSIGNED_BYTE,image)
    gl.generateMipmap(gl.TEXTURE_2D);image.close()
   }
   return texture
  }}
}

// Resolves when the first picture can be drawn: the world, all pictures and the sounds of the first minutes. Returns the rest as
// a function, to be called once the engine has given back what it only needs at the start.
export async function load({M,gl,manifest,maps,progress}){
 const add=(name,p,n)=>M.ccall('asset',null,['string','number','number'],[name,p,n])
 const take=n=>{const p=M._malloc(n);if(!p)throw Error('This device has too little memory for the flight');return p}
 const rows=manifest.maps[maps.kind],textures=rows.flatMap(p=>p.rows),placed=new Map()
 const first=manifest.sounds.filter(p=>p.from<7200),later=manifest.sounds.filter(p=>p.from>=7200)
 const sum=parts=>parts.reduce((n,p)=>n+p.bytes,0)
 const world=manifest.files.flatMap(f=>f.parts),total=sum(world)+sum(rows)+sum(first)
 // Grow once. Some phones copy the whole memory each time it grows.
 M._free(take(manifest.files.reduce((n,f)=>n+f.size,0)+first.reduce((n,p)=>n+p.size,0)+(24<<20)))
 let done=0
 const ready=p=>{done+=p.bytes;progress(done,total)}
 const sound=async(p,options)=>{
  const data=await part(p,options),at=take(p.size)
  M.HEAPU8.set(data,at)
  for(const [name,from,n] of p.rows)add(name,at+from,n)
 }
 const jobs=[]
 for(const f of manifest.files){
  let at=take(f.size);add(f.name,at,f.size)
  for(const p of f.parts){
   const to=at;at+=p.size
   jobs.push([p,async()=>M.HEAPU8.set(await part(p),to)])
  }
 }
 for(const p of rows)jobs.push([p,async()=>{
  const data=await part(p)
  await Promise.all(p.rows.map(async row=>placed.set(row[0],await maps.upload(row,data))))
 }])
 for(const p of first)jobs.push([p,()=>sound(p)])
 await each(jobs,5,async([p,work])=>{await work();ready(p)})
 // The engine only gets a list of what is on the card, in the form of its own picture file.
 const list=take(4+52*textures.length),view=new DataView(M.HEAPU8.buffer,list,4+52*textures.length)
 M.HEAPU8.fill(0,list,list+4+52*textures.length)
 view.setUint32(0,textures.length,true)
 textures.forEach(([name,w,h,levels],i)=>{
  const at=4+52*i,id=M.GL.getNewId(M.GL.textures),texture=placed.get(name)
  for(let k=0;k<name.length;k++)view.setUint8(at+k,name.charCodeAt(k))
  texture.name=id;M.GL.textures[id]=texture;
  [w,h,levels,0,id].forEach((n,k)=>view.setUint32(at+32+4*k,n,true))
 })
 add('maps.bin',list,4+52*textures.length)
 return {before:total,after:sum(later),rest:arrived=>each(later,2,async p=>{await sound(p,{priority:'low'});arrived?.(p.bytes)})}
}
