import {specimen,framing} from './specimen.mjs'
let model
self.onmessage=({data:{source,index,phase,walking,angle,n}})=>{
 if(source){
  model?.dispose()
  model=specimen(source)
 }
 const pixels=model.frame(phase,walking,angle,n)
 self.postMessage({pixels,n,framing,lift:model.lift,index},[pixels.buffer])
}
