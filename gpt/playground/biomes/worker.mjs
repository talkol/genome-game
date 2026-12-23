import {render} from './world.mjs'
self.onmessage=({data})=>{
 const result=render(data)
 self.postMessage(result,result.floor?[result.rgba.buffer,result.floor.buffer]:[result.rgba.buffer])
}
