// Run with node gpt/tests/learning.mjs. Uses the actual library, shared
// developer, display mesh and rig. Does not need a DOM, network or GPU.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { learn, canUse } from '../playground/learning/engine.mjs'
import { createPlayer, previewMotion } from '../playground/learning/player.mjs'
import { grow } from '../playground/grow.mjs'
import { body } from '../playground/mesh.mjs'
import { Group, Box3 } from '../playground/three.module.min.js'

const library=JSON.parse(readFileSync(new URL('../playground/library.json',import.meta.url),'utf8'))
const byId=id=>library.find(s=>s.id===id).text
let count=0,trials=0
for(const {text,name} of library){
 const catalogue=learn(text)
 const specimen=grow(text),model=body(specimen),stage=new Group()
 assert.equal(catalogue.stats.inherited,0)
 assert.equal(catalogue.anatomy.segments,specimen.elements.length)
 assert.equal(catalogue.moves.length,new Set(catalogue.moves.map(m=>m.id)).size)
 assert(catalogue.moves.length>0,name)
 trials+=catalogue.stats.trials
 stage.add(model.pivot)
 stage.rotation.set(.4,.65,0)
 for(const m of catalogue.moves){
  count++
  assert(m.energy>0 && Object.values(m.environment).some(Boolean),name)
  assert.equal(m.animation.control.length,4)
  const motion=previewMotion(model,specimen,m)
  const zoom=motion.fit(stage,1.4)
  assert(zoom>0 && Number.isFinite(zoom))
  const pose=motion.pose(m.animation.loop?.37:m.animation.impactS/m.animation.durationS)
  assert.equal(pose.swing.length,specimen.elements.length)
  assert([...pose.swing,...pose.flex].every(Number.isFinite))
  const box=new Box3().setFromObject(stage,true)
  assert(!box.isEmpty() && Number.isFinite(box.max.y+box.min.x),name+' '+m.name)
  const sample=createPlayer(specimen,m)
  const start=JSON.stringify(sample(0))
  assert.notEqual(start,JSON.stringify(sample(.38*m.animation.durationS)))
  assert.equal(start,JSON.stringify(sample(m.animation.durationS)))
 }
 model.animate(0,0,0)
 model.pivot.traverse(o=>o.geometry?.dispose())
 model.cache.forEach(m=>m.dispose())
}
const reed=byId('c-reedwalker')
const first=learn(reed)
assert.deepEqual(first,learn(reed))
assert.notDeepEqual(first.moves,learn(reed,{seed:42}).moves)
const get=(catalogue,id)=>catalogue.moves.find(m=>m.id===id)
assert(get(first,'walk').speedMps < get(first,'sprint').speedMps)
assert(get(first,'walk').energyPerM < get(first,'sprint').energyPerM)
assert(!canUse(get(first,'sprint'),{medium:'water'}))
const hybrid=learn(byId('c-reedwalker-veil'))
assert(get(hybrid,'paddle') && !get(hybrid,'glide'))
const veil=byId('c-veil')
assert(get(learn(veil),'glide'))
assert(!get(learn(veil.replace(/^web fold lat/m,'web fold off lat')),'glide'))
const lockjaw=learn(byId('c-lockjaw'))
assert(get(lockjaw,'crush') && get(lockjaw,'clamp') && get(lockjaw,'guard'))
assert.throws(()=>learn('bad input'))
console.log('Verified',library.length,'specimens,',count,'moves and',trials,'trials')
