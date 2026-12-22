// Adapt the v3 developer from claude/playground to the viewer's Y-up mesh and rig.
import {Vector3} from './three.module.min.js'
import Genome from './develop.mjs?v=58'

export const val=(o,k,d=0)=>o?.[k]?.[0]??d
const vec=([x,y,z])=>new Vector3(x,z,-y)
const fields=(obj,...keys)=>Object.fromEntries(keys.map(k=>[k,[obj[k]]]))
const sign=side=>side==='left'?-1:side==='right'?1:0

export function grow(src,pose=true){
 if(!/^genome\s+\S+\s+lang\s+3\s*(?:#.*)?$/m.test(src))throw Error('Expected genome name followed by lang 3')
 const G=Genome.parse(src)
 if(G.ins.length>256)throw Error('Too many instructions')
 const dev=Genome.develop(G,{curl:pose})
 if(!dev.els.length||dev.notes.some(n=>/not in the genome|256-segment/.test(n)))throw Error(dev.notes.join(' ')||'No segments grew')
 const D={name:G.name,size:G.size,mark:dev.marks.map(m=>({...m,formF:fields(m,'count','width','sharp','jitter'),inkF:fields(m,'hue','sat','lum','alpha')}))}
 const skins=new Map()
 function skin(id){
  if(!skins.has(id)){
   const s=dev.skins[id]||{}
   skins.set(id,{...s,toneF:fields(s,'hue','sat','lum','shade'),coatF:fields(s,'clear','gloss')})
  }
  return skins.get(id)
 }
 const chains=dev.chains.map(c=>({id:c.bud.id,row:c.bud.row,sign:sign(c.side),f:c.fan,angle:c.sk[1],along:c.bud.along,depth:c.depth-1,es:[]}))
 const elements=dev.els.map(e=>{
  const c=chains[e.ch.id],x=vec(e.F),y=vec(e.F.slice(6)),z=x.clone().cross(y).normalize()
  const seg={shapeF:fields(e.S,'sq'),jointF:{flex:[e.S.flex.join('..')],swing:[e.S.swing.join('..')]}}
  const part={...e,id:e.mod,j:e.i,seg,c,skin:skin(e.S.skin),p:vec(e.p),end:vec(e.q),x,y,z,height:e.h,W:Math.max(...e.w),H:Math.max(...e.h)}
  if(!(part.L>0&&part.W>0&&part.H>0&&Number.isFinite(part.end.length())))throw Error('Invalid dimensions on '+part.id)
  c.es.push(part)
  return part
 })
 for(const c of dev.chains)chains[c.id].h=c.host?elements[c.host.id]:{}
 const organs=dev.orgs.map(({o,e:host,side})=>{
  const e=elements[host.id],S=sign(side),A=o.around*Math.PI/180
  const dir=e.y.clone().multiplyScalar(Math.cos(A)).addScaledVector(vec(host.F.slice(3)),(S||1)*Math.sin(A))
  const R=1/Math.hypot(Math.cos(A)/Genome.stat(e.h,o.along),Math.sin(A)/Genome.stat(e.w,o.along))
  const pos=e.p.clone().addScaledVector(e.x,e.L*o.along).addScaledVector(dir,R*(1-o.depth))
  return {o:{...o,bodyF:fields(o,'vol'),siteF:fields(o,'depth','along')},e,S,dir,R,pos}
 })
 const panels=dev.panels.map(({a,b,w})=>({a:chains[a.id],b:b?chains[b.id]:null,mode:w.to,skin:skin(w.skin),w:{...w,spanF:fields(w,'from','upto','reach','around','slack')}}))
 return {D,chains,elements,organs,panels,pose}
}
