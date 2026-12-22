import {Matrix4,Vector3} from './three.module.min.js'
// Accumulate rotations around each joint in the original model coordinate system.
// The same transforms drive both renderers and the organs inside the skin.
const mix=(a,b,x)=>a+(b-a)*x
function limits(e,axis){
 const [lo,hi]=(e.seg.jointF?.[axis]?.[0]??'-20..20').toString().split('..').map(Number)
 return hi-lo>=5?[lo,hi]:[0,0]
}
export function rig(g,root){
 const bones=[],rest=new Matrix4(),rot=new Matrix4(),m=new Matrix4(),point=new Vector3()
 for(const c of g.chains){
  let parent=c.depth?c.h.bone:rest
  c.es.forEach((e,i)=>{
   e.bone=new Matrix4()
   const axis=!c.depth||c.id==='tip',wing=/wing|wrist|paddle|flipper/.test(c.id)
   const phase=axis?i*.73:(c.h.j*1.47+i*.65+c.f*.72+(c.sign<0&&!wing?Math.PI:0))
   const strength=axis?(!c.depth?(i===0?0:c.es.length>7?3.8:1.65):4.7):wing?12:c.depth>1?3:7
   bones.push({e,parent,axis,phase,strength,wing,flex:limits(e,'flex'),swing:limits(e,'swing')})
   parent=e.bone
  })
 }
 const rigid=[],skins=[]
 for(const o of root.children){
  o.frustumCulled=false
  if(o.anchor){
   o.updateMatrix();o.matrixAutoUpdate=false
   rigid.push([o,o.matrix.clone(),o.anchor.bone])
  }else if(o.bindings){
   let {position:p,normal:n}=o.geometry.attributes
   o.geometry.setAttribute('restPos',p.clone())
   skins.push({p,n,P:p.array.slice(),N:n.array.slice(),rows:o.bindings})
  }
 }
 function rotate(e,axis,deg,range){
  const theta=Math.max(range[0],Math.min(range[1],deg))*Math.PI/180
  if(!theta)return
  rot.makeRotationAxis(axis,theta)
  point.copy(e.p).applyMatrix4(rot).negate().add(e.p)
  e.bone.multiply(rot.setPosition(point))
 }
 // Learned moves supply two reusable angle buffers. Framing needs only the bones.
 return function animate(t,body,limbs,bonesOnly=false,place=null){
  const pose=typeof t==='object'?t:null
  let i=0
  for(const {e,parent,axis,phase,strength,wing,flex,swing} of bones){
   e.bone.copy(parent)
   if(pose){
    rotate(e,e.z,pose.flex[i],flex)
    rotate(e,e.y,pose.swing[i],swing)
    i++
    continue
   }
   let a=strength*(axis?body:limbs),q=t*(axis?1:wing?2.6:1.65)-phase
   rotate(e,e.z,a*(axis?.44:wing?.32:1)*Math.sin(q),flex)
   rotate(e,e.y,a*(wing||axis?1:.67)*Math.cos(q),swing)
  }
  if(place)place()
  if(bonesOnly)return
  for(let [o,base,bone] of rigid)o.matrix.multiplyMatrices(bone,base)
  for(let {p,n,P,N,rows} of skins){
   let k=0
   for(let [a,b,w,count] of rows){
    let A=a.bone.elements,B=b.bone.elements,T=m.elements
    for(let j=0;j<12;j++){
     let i=j+Math.floor(j/3)
     T[i]=mix(A[i],B[i],w)
    }
    for(let last=k+count*3;k<last;k+=3){
     let x=P[k],y=P[k+1],z=P[k+2]
     p.array[k]=x*T[0]+y*T[4]+z*T[8]+T[12]
     p.array[k+1]=x*T[1]+y*T[5]+z*T[9]+T[13]
     p.array[k+2]=x*T[2]+y*T[6]+z*T[10]+T[14]
     x=N[k];y=N[k+1];z=N[k+2]
     n.array[k]=x*T[0]+y*T[4]+z*T[8]
     n.array[k+1]=x*T[1]+y*T[5]+z*T[9]
     n.array[k+2]=x*T[2]+y*T[6]+z*T[10]
    }
   }
   p.needsUpdate=n.needsUpdate=true
  }
 }
}
