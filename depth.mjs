// XRWebGLLayer owns its opaque 24-bit depth buffer. Use a private depth
// attachment and resolve only color. Never sample or copy cockpit depth.
// Reversed depth needs EXT_clip_control. Smooth edges do not, so a browser
// without it (Firefox) draws into the same kind of target.
export function precisionTarget(gl,M,samples){
 M.clip=gl.getExtension('EXT_clip_control')
 const deep=M.clip?gl.DEPTH_COMPONENT32F:gl.DEPTH_COMPONENT24
 const allowed=format=>Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES))
 const rgba=allowed(gl.RGBA8),depth=allowed(deep)
 const count=Math.max(0,...rgba.filter(n=>n<=samples&&depth.includes(n)))
 const fb=gl.createFramebuffer(),color=gl.createRenderbuffer(),z=gl.createRenderbuffer()
 let width=0,height=0,checked=false,bridge=null,bridgeColor=null
 function bind(w,h){
  if(w===width&&h===height)return fb
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
  for(const [buffer,format,attachment] of [[color,gl.RGBA8,gl.COLOR_ATTACHMENT0],[z,deep,gl.DEPTH_ATTACHMENT]]){
   gl.bindRenderbuffer(gl.RENDERBUFFER,buffer)
   gl.renderbufferStorageMultisample(gl.RENDERBUFFER,count,format,w,h)
   gl.framebufferRenderbuffer(gl.FRAMEBUFFER,attachment,gl.RENDERBUFFER,buffer)
  }
  gl.bindRenderbuffer(gl.RENDERBUFFER,null)
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete flight framebuffer')
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  if(bridge){
   gl.deleteRenderbuffer(bridgeColor);gl.deleteFramebuffer(bridge);bridge=null
  }
  checked=false;width=w;height=h
  return fb
 }
 function present(dest){
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
  gl.invalidateFramebuffer(gl.FRAMEBUFFER,[gl.DEPTH_ATTACHMENT])
  // Direct resolve when the XR layer has a compatible format. Some
  // browsers expose RGB instead of RGBA and require a same-format resolve
  // first. Detect this once per layer size, avoiding a per-frame readback.
  const copy=to=>{
   gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,to)
   gl.blitFramebuffer(0,0,width,height,0,0,width,height,gl.COLOR_BUFFER_BIT,gl.NEAREST)
  }
  if(!bridge)copy(dest)
  if(!checked){
   const err=gl.getError()
   if(count&&err===gl.INVALID_OPERATION){
    bridge=gl.createFramebuffer();bridgeColor=gl.createRenderbuffer()
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,bridge)
    gl.bindRenderbuffer(gl.RENDERBUFFER,bridgeColor)
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA8,width,height)
    gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,bridgeColor)
    gl.bindRenderbuffer(gl.RENDERBUFFER,null)
   }else if(err)throw Error('Eye resolve GL '+err)
   checked=true
  }
  if(bridge){
   copy(bridge)
   gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER,[gl.COLOR_ATTACHMENT0])
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,bridge)
   copy(dest)
  }
  gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER,[gl.COLOR_ATTACHMENT0])
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
 }
 return {bind,present,count}
}
