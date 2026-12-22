// Run with node gpt/tests/learning.mjs. Uses the actual library, shared
// developer, display mesh and rig. Does not need a DOM, network or GPU.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { learn, canUse } from '../playground/learning/engine.mjs'
import { createPlayer, previewMotion } from '../playground/learning/player.mjs'
import { grow } from '../playground/grow.mjs'
import { body } from '../playground/mesh.mjs'
import { groundMatrix } from '../playground/learning/habitat.mjs'
import { Group, Box3, Vector3, Matrix4 } from '../playground/three.module.min.js'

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
  const motion=previewMotion(model,specimen,m,{moves:catalogue.moves})
  const zoom=motion.fit(stage,1.4)
  assert(zoom>0 && Number.isFinite(zoom))
  const pose=motion.pose(m.animation.loop?.37:m.animation.impactS/m.animation.durationS)
  assert(m.environment[motion.scene.medium])
  assert(Number.isFinite(motion.scene.shift.length()+motion.scene.ground))
  if(m.medium==='air')assert(motion.scene.clearance>0)
  if(motion.scene.medium!=='land')assert.equal(motion.scene.legs.length,0)
  if(m.animation.mode==='stride')assert(motion.scene.legs.length>=2)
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
// Use the real skinned feet. Test the whole transform from the planted
// vertex to a world landmark in two camera orientations, including a wrap.
function preview(source,id,medium){
 const grown=grow(source),model=body(grown),stage=new Group()
 stage.add(model.pivot)
 const {moves}=learn(source,{seed:41})
 const m=moves.find(m=>m.id===id)
 const clip=previewMotion(model,grown,m,{moves,medium})
 const {scene}=clip
 function frame(t){
  clip.pose(t)
  stage.updateMatrixWorld(true)
  const pivot=model.pivot,root=pivot.children[0]
  const raw=new Matrix4().multiplyMatrices(pivot.matrix,root.matrix)
  const feet=scene.legs.map(l=>{
   const pose=new Matrix4().multiplyMatrices(raw,l.tip.bone)
   const min=Math.min(...l.sole.map(p=>p.clone().applyMatrix4(pose).y))
   assert(Math.abs(Math.min(min,l.goal.y-l.toePad)-scene.ground-l.lift)<.004,id+' sole')
   const toe=l.tip.end.clone().applyMatrix4(pose)
   return {planted:l.stance,anchor:toe.sub(scene.shift)}
  })
  return {feet,offset:scene.shift.clone(),pivot:pivot.position.clone()}
 }
 return {clip,scene,frame,stage,impact:m.animation.impactS/m.animation.durationS}
}
for(const id of ['walk','sprint','creep','bite','slam','brace']){
 const {clip,scene,frame,stage}=preview(reed,id)
 assert.equal(scene.legs.length,6)
 for(const angle of [.25,2.3]){
  stage.rotation.set(.34,angle,0)
  const zoom=clip.fit(stage,1.1)
  let prev
  for(let j=0;j<=40;j++){
   const now=frame(j/40)
   assert(now.feet.some(f=>f.planted))
   const [a,b,d,e,x,y]=groundMatrix(stage,scene.ground,660,600,zoom)
   const p=scene.legs[0].contact.clone()
   p.y=scene.ground
   const point=p.clone().applyMatrix4(stage.matrixWorld)
   assert(Math.abs(330+300*zoom*point.x-(a*p.x+d*p.z+x))<1e-6)
   assert(Math.abs(300-300*zoom*point.y-(b*p.x+e*p.z+y))<1e-6)
   if(prev)now.feet.forEach((foot,i)=>{
    if(foot.planted&&prev.feet[i].planted)
     assert(foot.anchor.distanceTo(prev.feet[i].anchor)<.002,id+' drift')
   })
   prev=now
  }
 }
}
const walking=preview(reed,'walk')
const x=t=>walking.frame(t).offset.x
assert(x(1.01)>x(.99))
assert(Math.abs((x(1.01)-x(.99))-(x(.41)-x(.39)))<1e-8)
const dodge=preview(reed,'dodge')
const jump=dodge.frame(dodge.impact*.595)
assert(jump.feet.every(f=>!f.planted)&&jump.pivot.y>.1)
const land=dodge.frame(dodge.impact)
assert(land.offset.x<0&&land.pivot.x>0&&land.feet.every(f=>f.planted))
assert(dodge.frame(1).offset.length()<1e-6)
assert.deepEqual(jump,dodge.frame(dodge.impact*.595))
const side=preview(byId('c-lockjaw'),'sidestep')
assert(side.frame(.5).offset.z<0)
const flying=preview(veil,'glide')
for(let j=0;j<=20;j++){
 flying.frame(j/20)
 assert(flying.scene.clearance>.26)
}
for(const medium of ['land','air','water']){
 const shot=preview(veil,'bite',medium)
 shot.frame(.55)
 assert.equal(shot.scene.medium,medium)
}
assert.equal(preview(byId('c-reedwalker-veil'),'paddle').scene.medium,'water')
console.log('Verified',library.length,'specimens,',count,'moves and',trials,'trials')
