import {makeWorld} from './assets.mjs'
import {paint,sunlight} from './render.mjs'
let previous,world,shadow
export function render({id,turn,n}){
 if(id!==previous){
  world=makeWorld(id)
  shadow=sunlight(world.vertices)
  previous=id
 }
 const {obstacles,ripples,lights}=world
 // A second ground pass gives an unobstructed view beneath tree crowns.
 const floor=[0,1,11].includes(id)?paint({vertices:world.vertices.subarray(0,world.groundEnd),lights:[]},id,turn,1024,shadow):null
 return {floor,rgba:paint(world,id,turn,n,shadow),obstacles,ripples,lights}
}
