// All distances here are in the stage's Y-up space (two units across the
// longest dimension). The orbit transform never participates in the IK.
import {Vector3,Matrix4,Quaternion} from '../three.module.min.js'

const vec=()=>new Vector3()
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const frac=t=>t-Math.floor(t)
const TAU=Math.PI*2
const smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t)}
const travelGait=m=>['stride','sidestep'].includes(m.animation.mode)
const lowerMedian=xs=>xs.slice().sort((a,b)=>a-b)[Math.floor((xs.length-1)/2)]

// Use the actual distal skin, including digits, for the sole offset. This
// avoids treating the joint centre as the bottom of a thick foot.
function soles(root,g,candidates){
 const tips=new Set(candidates.map(c=>c.es.at(-1)))
 const points=new Map()
 for(const o of root.children){
  if(!o.bindings||o.material.uniforms.sheet.value)continue
  const p=o.geometry.attributes.restPos
  let i=0
  for(const [e,adj,weight,n] of o.bindings){
   if((tips.has(e)||tips.has(e.c.h))&&(weight<.49||adj===e)){
    if(!points.has(e))points.set(e,[])
    const row=points.get(e)
    for(let j=0;j<n;j++)row.push(vec().fromBufferAttribute(p,i+j))
   }
   i+=n
  }
 }
 return (tip,shoe)=>{
  const foot=(points.get(tip)||[]).filter(p=>shoe||p.clone().sub(tip.p).dot(tip.x)>.78*tip.L)
  if(shoe)for(const c of g.chains)if(c.h===tip)for(const e of c.es)foot.push(...(points.get(e)||[]))
  return foot.length?foot:[tip.end]
 }
}

function supports(model,g,ids){
 const root=model.pivot.children[0],scale=model.pivot.scale.x
 const rest=p=>p.clone().add(root.position).multiplyScalar(scale)
 const candidates=ids.map(id=>g.chains[id]).filter(c=>c?.depth)
 if(!candidates.length)return []
 const surface=soles(root,g,candidates)
 const legs=candidates.map(c=>{
  const tip=c.es.at(-1),len=c.es.reduce((l,e)=>l+e.L,0)
  const shoe=c.es.length>=3 && tip.L<.38*len
  const bones=shoe?c.es.slice(0,-1):c.es
  const sole=surface(tip,shoe)
  const home=rest(shoe?tip.p:tip.end),hip=rest(c.es[0].p)
  const bottom=Math.min(...sole.map(p=>p.y))
  const pad=home.y-(bottom+root.position.y)*scale
  const reach=bones.reduce((l,b)=>l+b.L*scale,0)
  const joints=bones.map(()=>vec()).concat(vec())
  const axis=home.clone().sub(hip).normalize()
  const pole=rest(bones[0].end).sub(hip)
  pole.addScaledVector(axis,-pole.dot(axis))
  if(pole.length()<reach*.035)pole.set(home.x<hip.x?1:-1,.1,0)
  pole.normalize()
  // Short toes beyond a two-link leg are effectively a separate foot.
  const digits=!shoe?g.chains.filter(b=>b.h===tip&&b.es[0].p.distanceTo(tip.end)<.32*tip.L):[]
  let toePad=-Infinity
  for(const b of digits)for(const e of b.es)for(const q of surface(e,false))
   toePad=Math.max(toePad,(tip.end.y-q.y)*scale)
  return {c,tip,bones,sole,shoe,home,hip,pad,reach,joints,axis,pole,digits,toePad,
   lengths:bones.map(e=>e.L*scale),goal:vec(),contact:vec(),lift:0,
   low:home.y-Math.max(toePad,pad),stance:true}
 })
 // Some potential contacts are actually high limbs, jaws, or a trailing
 // midline branch. Prefer the lower paired set when one exists.
 const paired=legs.filter(l=>l.c.sign)
 const baseline=lowerMedian((paired.length>=2?paired:legs).map(l=>l.low))
 const pool=legs.filter(l=>l.c.sign||paired.length<2||
   (Math.abs(l.low-baseline)<.27*l.reach&&l.c.es.length<=4&&l.c.es.length>1))
 const eligible=pool.filter(l=>l.low<=baseline+.65*(l.reach+l.pad))
 return eligible.length>=2?eligible:pool
}

// Deterministic FABRIK. Start from the anatomical rest bend on every sample,
// so seeking directly to a frame gives the same knee as playing through it.
function makeSolver(scale){
 const v=vec(),source=vec(),dest=vec(),offset=vec(),q=new Quaternion(),m=new Matrix4()
 function bind(e,a,b,inv){
  source.subVectors(e.end,e.p).normalize()
  dest.subVectors(b,a)
  const ratio=dest.length()/e.L
  q.setFromUnitVectors(source,dest.normalize())
  m.makeRotationFromQuaternion(q)
  // Scale only along the bone for a slightly unreachable target.
  const k=ratio/scale-1, r=m.elements
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)
   r[4*j+i]=scale*(r[4*j+i]+k*dest.getComponent(i)*source.getComponent(j))
  m.setPosition(offset.copy(e.p).applyMatrix4(m).negate().add(a))
  e.bone.multiplyMatrices(inv,m)
 }
 return function solve(l,world,inv){
  const J=l.joints,n=l.bones.length,L=l.lengths
  const host=l.c.h.bone
  for(let i=0;i<n;i++)J[i].copy(l.bones[i].p).applyMatrix4(host).applyMatrix4(world)
  // Bias nearly straight chains to bend in a consistent direction.
  if(n>2&&l.hip.distanceTo(l.home)>.967*l.reach){
   const bend=l.home.x<l.hip.x?1:-1
   for(let i=1;i<n;i++)J[i].x+=bend*.075*l.reach*Math.sin(Math.PI*i/n)
  }
  const gap=J[0].distanceTo(l.goal)
  if(gap>=l.reach*.999 || n===1){
   let distance=0
   for(let i=1;i<=n;i++){
    distance+=L[i-1]
    J[i].copy(J[0]).lerp(l.goal,distance/l.reach)
   }
  }else if(n===2 && gap>Math.abs(L[0]-L[1])){
   // Closed-form two-link IK. Transport the rest bend with the target
   // direction instead of letting the knee flip as the foot passes the hip.
   const along=(gap*gap+L[0]*L[0]-L[1]*L[1])/(2*gap)
   v.subVectors(l.goal,J[0]).normalize()
   q.setFromUnitVectors(l.axis,v)
   offset.copy(l.pole).applyQuaternion(q)
   J[1].copy(J[0]).addScaledVector(v,along).addScaledVector(offset,Math.sqrt(Math.max(0,L[0]**2-along**2)))
   J[2].copy(l.goal)
  }else{
   for(let pass=0;pass<10;pass++){
    J[n].copy(l.goal)
    for(let i=n-1;i>0;i--)J[i].sub(J[i+1]).setLength(L[i]).add(J[i+1])
    for(let i=1;i<=n;i++)J[i].sub(J[i-1]).setLength(L[i-1]).add(J[i-1])
    if(J[n].distanceToSquared(l.goal)<1e-8)break
   }
   // Distribute the small residual across the whole chain near extension.
   v.subVectors(l.goal,J[n])
   for(let i=1;i<=n;i++)J[i].addScaledVector(v,i/n)
  }
  for(let i=0;i<n;i++)bind(l.bones[i],J[i],J[i+1],inv)
  if(l.shoe||l.digits.length){
   m.makeScale(scale,scale,scale)
   m.setPosition(offset.copy(l.shoe?l.tip.p:l.tip.end).multiplyScalar(-scale).add(l.goal))
   if(l.shoe)l.tip.bone.multiplyMatrices(inv,m)
   else for(const c of l.digits)for(const e of c.es)e.bone.multiplyMatrices(inv,m)
  }
 }
}

export function createSceneMotion(model,g,move,{moves=[move],medium}={}){
 const a=move.animation,mode=a.mode,walking=travelGait(move)
 medium=move.medium||(move.environment[medium]?medium:['land','water','air'].find(k=>move.environment[k]))
 const land=medium==='land',air=medium==='air'
 const gait=walking?move:moves.find(travelGait)
 const support=gait||(moves.some(m=>m.id==='slither')?null:moves.find(m=>m.id==='brace'))
 const legs=land?supports(model,g,support?.animation.chains||[]):[]
 const pivot=model.pivot,root=pivot.children[0],scale=pivot.scale.x
 const length=g.elements[0].ch.len*scale
 const state={medium,legs,ground:0,shift:vec(),time:0,clearance:0}
 const solve=makeSolver(scale),world=new Matrix4(),inv=new Matrix4(),tipWorld=new Matrix4(),point=vec()
 const rows=[...new Set(legs.map(l=>l.c.h))].sort((a,b)=>a.ch.id-b.ch.id||a.k-b.k)
 const [,amp,lag,duty]=a.control
 const first=Math.min(...legs.map(l=>l.c.h.k)),last=Math.max(...legs.map(l=>l.c.h.k))
 const stance=clamp(.33+.48*duty,.5,.71)
 const reach=legs.length?lowerMedian(legs.map(l=>l.reach)):length
 const side=mode==='sidestep'
 const stride=a.loop?Math.min(move.speedMps*scale*a.durationS,walking?reach*1.45:Math.max(.32,a.durationS)*(air?2.3:3.2)):0
 const center=legs.length?lowerMedian(legs.map(l=>l.low)):0
 // A low, splayed leg gains clearance by opening at the knee. Long
 // vertical legs instead need room to compress over a planted foot.
 const drop=legs.length?lowerMedian(legs.map(l=>l.hip.y-l.low)):0
 const floor=legs.length?Math.max(center+clamp(.32*drop-.17*reach,-.16,.115*reach),
  ...legs.map(l=>l.hip.y-l.reach*.97-Math.max(l.pad,l.toePad))):0
 state.ground=floor
 for(const l of legs){
  const sign=l.c.sign||Math.sign(l.hip.z)
  l.delay=(rows.indexOf(l.c.h)+l.c.f)*lag+(sign<0?.5:0)
  if(!l.c.sign)l.delay=legs.indexOf(l)/legs.length
  // Keep space for the step at both ends of stance.
  l.home.x+=(l.hip.x-l.home.x)*(side?.1:.43)
  l.home.z+=(l.hip.z-l.home.z)*(side?.32:.09)
 }
 const children=new Set(legs.map(l=>l.c))
 const digits=new Set(legs.flatMap(l=>l.digits))
 const attached=g.chains.filter(c=>{
  if(!c.depth||!children.has(c.h.c))return false
  children.add(c)
  return !digits.has(c)
 })
 root.updateMatrix()
 function updateWorld(){
  pivot.updateMatrix()
  world.multiplyMatrices(pivot.matrix,root.matrix)
  inv.copy(world).invert()
 }
 function bottom(){
  let min=Infinity
  for(const e of g.elements){
   tipWorld.multiplyMatrices(world,e.bone)
   const m=tipWorld.elements
   const y=d=>m[1]*d.x+m[5]*d.y+m[9]*d.z
   const radius=Math.hypot(y(e.z)*e.W,y(e.y)*e.H)
   min=Math.min(min,Math.min(y(e.p),y(e.end))+m[13]-radius)
  }
  return min
 }
 // Raise freely hanging branches as a unit when a tip would pass through
 // the floor. Preserve the claw or tail pose relative to its attachment.
 const branches=new Map()
 for(const c of g.chains)if(c.depth&&!children.has(c)){
  const branch=branches.get(c.h.c)||[]
  branch.push(...c.es)
  branches.set(c,branch)
 }
 const free=[...new Set(branches.values())].filter(es=>!es.some(e=>legs.some(l=>l.c.h===e)))
 const base=vec(),axis=vec(),delta=vec(),rotation=new Matrix4()
 function clearance(){
  for(const es of free){
   base.copy(es[0].p).applyMatrix4(es[0].bone).applyMatrix4(world)
   let angle=0
   for(const e of es){
    point.copy(e.end).applyMatrix4(e.bone).applyMatrix4(world)
    const target=floor+Math.min(e.W,e.H)*scale*.54
    if(point.y>=target)continue
    point.sub(base)
    const len=point.length()
    if(len<.001)continue
    const correction=Math.asin(clamp((target-base.y)/len,-1,1))-Math.asin(clamp(point.y/len,-1,1))
    if(correction>angle){
     angle=correction
     axis.set(-point.z,0,point.x).normalize()
    }
   }
   if(!angle||!axis.lengthSq())continue
   rotation.makeRotationAxis(axis,Math.min(.94,angle))
   rotation.setPosition(delta.copy(base).applyMatrix4(rotation).negate().add(base))
   rotation.premultiply(inv).multiply(world)
   for(const e of es)e.bone.premultiply(rotation)
  }
 }
 let u=0,hop=0
 function prepare(p,t){
  u=a.loop?frac(t):clamp(t,0,1)
  state.time=t*a.durationS
  let x=-p.forward*length,z=p.side*length,up=p.up*length
  hop=0
  if(mode==='dodge'){
   // Load, jump away, land, then rebound to the original stance.
   const hit=a.impactS/a.durationS
   const out=smooth((u-.19*hit)/(.81*hit))
   const back=smooth(((u-hit)/(1-hit)-.29)/.64)
   const away=out-back
   hop=4*away*(1-away)
   const distance=clamp(length*.38,.42,.85)*(.72+.28*amp)
   x=.82*distance*away;z=.65*distance*away
   up=hop*.22-.05*Math.sin(Math.PI*smooth(u/(hit*.34)))**2
   up-=.045*Math.sin(Math.PI*smooth((u-hit)/(1-hit)*3))**2
  }
  const travel=stride*t
  if(legs.length&&!walking&&mode!=='dodge'){
   // Limit reach before solving, so planted feet stay fixed through impact.
   const limit=Math.min(1,reach*.41/(Math.hypot(x,z)||1e-8))
   x*=limit;z*=limit
  }
  // With a following camera every metre of forward displacement moves the
  // world in the opposite direction. Keep a little body lead during combat.
  const follow=a.loop?0:.82
  state.shift.set((side?0:travel)-x*follow,0,(side?-travel:0)-z*follow)
  pivot.position.set(x*(1-follow),up,z*(1-follow))
  const flex=legs.length?clamp(reach/length*(walking?4:1.4),.14,1):1
  if(legs.length&&!walking){
   // Keep the weight-bearing spine over its supports. Let the free tail
   // and head complete the strike.
   for(const e of g.chains[0].es)if(e.k<=last){
    p.flex[e.k]*=flex*(e.k<=first?.33:.7)
    p.swing[e.k]*=flex*.36
   }
  }
  pivot.rotation.set(p.roll*flex,p.yaw*flex,-p.pitch*flex,'YXZ')
  if(air){
   if(!a.loop)pivot.position.y+=.06*Math.sin(TAU*u)
  }else if(legs.length){
   if(walking){
    pivot.position.y=Math.min(up,reach*.06)
    if(move.id==='creep')pivot.position.y=-.14*reach+.025*reach*(1-Math.cos(TAU*2*u))
   }else if(!hop)pivot.position.y=clamp(up,-reach*.23,.07*reach)
  }
 }
 // Called between the existing forward pose pass and mesh skinning.
 function place(){
  updateWorld()
  if(!land){
   if(air)state.clearance=bottom()-state.ground
   return
  }
  if(!legs.length){
   // Limb-free locomotion rides on the ventral surface.
   pivot.position.y+=floor-bottom()+hop*.19
   state.clearance=hop*.19
   updateWorld()
   return
  }
  let lower=0
  for(const l of legs){
   const goal=l.goal.copy(l.home)
   goal.y=floor+Math.max(l.pad,l.toePad)
   l.lift=0
   if(walking){
    const phase=frac(u-l.delay),s=clamp((phase-stance)/(1-stance),0,1)
    // The linear term matches the terrain velocity exactly in stance.
    const offset=stride*(phase-stance/2-smooth(s))
    if(side)goal.z-=offset
    else goal.x+=offset
    l.lift=Math.sin(Math.PI*s)**2*l.reach*(.14+.16*amp)*(move.id==='creep'?.5:1)
   }else if(mode==='dodge'){
    goal.x+=pivot.position.x;goal.z+=pivot.position.z
    l.lift=hop*(.23+.1*l.reach)
   }else{
    goal.add(state.shift)
   }
   l.stance=l.lift<1e-6
   goal.y+=l.lift
   // Share a small pelvis correction across all legs near full extension.
   const h=point.copy(l.bones[0].p).applyMatrix4(l.c.h.bone).applyMatrix4(world)
   const dy=Math.sqrt(Math.max(0,l.reach**2-(h.x-goal.x)**2-(h.z-goal.z)**2))
   lower=Math.max(lower,Math.min(.16*reach,h.y-goal.y-dy))
  }
  pivot.position.y-=lower
  updateWorld()
  state.clearance=hop*.23
  for(const l of legs){
   // A stance leg should not stretch arbitrarily to follow a new pose.
   // For extreme reaches, let that leg replant closer to its hip.
   const hip=point.copy(l.bones[0].p).applyMatrix4(l.c.h.bone).applyMatrix4(world)
   const maxSpan=Math.sqrt(Math.max(0,(l.reach*1.09)**2-(hip.y-l.goal.y)**2))
   const span=Math.hypot(l.goal.x-hip.x,l.goal.z-hip.z)
   if(span>maxSpan){
    l.goal.x=hip.x+(l.goal.x-hip.x)*maxSpan/span
    l.goal.z=hip.z+(l.goal.z-hip.z)*maxSpan/span
   }
   solve(l,world,inv)
   if(!l.shoe){
    // Round tips can roll. Refine support height against the rotated cap.
    for(let pass=0;pass<3;pass++){
     tipWorld.multiplyMatrices(world,l.tip.bone)
     let min=l.goal.y-l.toePad
     for(const p of l.sole)min=Math.min(min,point.copy(p).applyMatrix4(tipWorld).y)
     const adjust=floor+l.lift-min
     if(Math.abs(adjust)<.0008)break
     l.goal.y+=adjust
     solve(l,world,inv)
    }
   }
   l.contact.copy(l.goal)
   if(l.shoe)l.contact.addScaledVector(point.subVectors(l.tip.end,l.tip.p),scale*.63)
   l.contact.y=floor+l.lift
  }
  clearance()
  // Digits embedded in the pads and other secondary branches follow IK.
  for(const c of attached)for(const e of c.es)e.bone.copy(c.h.bone)
 }
 // For a limbless body, use the lowest point on the deformed skin.
 // Segment bounds in place() are sufficient for camera fitting, but can
 // leave a gap under a sharply tapered tail.
 function settle(){
  if(!land||legs.length)return
  const m=world.elements
  let low=Infinity
  for(const o of root.children)if(o.bindings){
   const p=o.geometry.attributes.position.array
   for(let i=0;i<p.length;i+=3)low=Math.min(low,m[1]*p[i]+m[5]*p[i+1]+m[9]*p[i+2]+m[13])
  }
  if(Number.isFinite(low))pivot.position.y+=floor+state.clearance-low
 }
 // A fixed flight height over the whole loop, even for long wing downstrokes.
 function measureAir(){
  updateWorld()
  state.ground=Math.min(state.ground,bottom()-.37)
 }
 return {state,prepare,place,settle,measureAir}
}
