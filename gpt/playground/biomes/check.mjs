// Run with node check.mjs from the biome directory. No browser required.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makeWorld} from './assets.mjs'
import {regions} from './regions.mjs'
import {navigation} from './nav.mjs'
import {specimen} from './specimen.mjs'

for(const {i,name} of regions){
 const world=makeWorld(i)
 assert.ok(world.vertices.length>0&&world.vertices.every(Number.isFinite),name)
 const nav=navigation(i,world.obstacles)
 let p=[0,0]
 const edges=[0,0,0,0]
 for(let j=0;j<24;j++){
  const t=j*Math.PI/12
  for(const next of nav.route(p,18*Math.sin(t),18*Math.cos(t),j%4)){
   assert.ok(nav.clear(p,next),name+' path crosses an obstacle')
   p=next
   ;[p[0],-p[0],p[1],-p[1]].forEach((d,k)=>edges[k]=Math.max(edges[k],d))
  }
 }
 assert.ok(edges.every(d=>d>14),name+' has an unreachable edge')
 console.log(name,nav.size,'reachable cells')
}
const library=JSON.parse(readFileSync(new URL('../library.json',import.meta.url)))
for(const {text,id} of library){
 const actor=specimen(text)
 const pixels=actor.frame(.3,true,.7,160)
 assert.ok(pixels.some((v,i)=>i%4===3&&v),id)
 actor.dispose()
}
console.log(library.length,'specimens rendered')
