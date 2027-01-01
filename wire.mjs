// Byte-plane transform for transfer only. No quantisation or dependency on
// renderer layouts. The stride is a compression hint, never a schema.
export function expand(target,buffer,lanes=0){
  const data=new Uint8Array(buffer)
  if(target.length!==data.length)throw Error('Wrong asset size')
  if(!lanes){target.set(data);return}
  if(!Number.isInteger(lanes)||lanes<1||lanes>256)throw Error('Unknown asset encoding')
  const n=data.length-data.length%lanes
  let k=0
  for(let lane=0;lane<lanes;lane++){
    let x=0
    for(let i=lane;i<n;i+=lanes){
      x=(x+data[k++])&255
      target[i]=x
    }
  }
  if(n<data.length)target.set(data.subarray(n),n)
}
