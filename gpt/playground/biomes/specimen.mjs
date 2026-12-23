import {grow} from '../grow.mjs?v=58'
import {body} from '../mesh.mjs?v=59'
import {raster} from '../software.mjs?v=2'
import {S,C} from './render.mjs'

const effects={'Rim light':true,'Contact shading':true,'Ink outlines':true}
export const framing=.73
export function specimen(source){
 const model=body(grow(source,true))
 model.pivot.traverse(o=>{if(o.userData.internal)o.visible=false})
 return {
  lift:model.size.y*model.pivot.scale.x*C*.5,
  frame(phase,walking,angle,n){
   model.animate(phase,walking?.63:.19,walking?.92:.14)
   model.pivot.rotation.set(Math.asin(S),angle,0,'XYZ')
   return raster(model.pivot,framing,n,n,0,effects,1,true,1,true)
  },
  dispose(){
   model.pivot.traverse(o=>o.geometry?.dispose())
   model.cache.forEach(m=>m.dispose())
  }
 }
}
