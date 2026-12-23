import {landscape} from './regions.mjs'
import {project} from './render.mjs'

// Flood the walkable component from the clearing. The parent field gives a
// shortest route back to the start cell for any tap, even on a blocked shore.
export function navigation(id,obstacles){
 const {field,height,bridge}=landscape(id),step=.3,half=52,N=half*2+1,count=N*N
 const free=new Uint8Array(count),parent=new Int32Array(count),queue=new Int32Array(count)
 const point=i=>[(i%N-half)*step,(Math.floor(i/N)-half)*step]
 function cell(x,z){
  const a=Math.round(x/step),b=Math.round(z/step)
  return Math.max(Math.abs(a),Math.abs(b))>half?-1:(b+half)*N+a+half
 }
 for(let i=0;i<count;i++){
  const [x,z]=point(i)
  free[i]=id===2||field(x,z)[1]>.19||bridge(x,z)
 }
 for(const [a,b,r] of obstacles){
  const d=r+.36
  for(let j=Math.max(-half,Math.floor((b-d)/step));j<=Math.min(half,(b+d)/step);j++)
   for(let k=Math.max(-half,Math.floor((a-d)/step));k<=Math.min(half,(a+d)/step);k++)
    if((k*step-a)**2+(j*step-b)**2<d*d)free[(j+half)*N+k+half]=0
 }
 function flood(start){
  parent.fill(-1)
  parent[start]=start;queue[0]=start
  let end=1
  for(let q=0;q<end;q++){
   const i=queue[q],col=i%N
   for(const dx of [0,1,-1]){
    if(col+dx<0||col+dx>=N)continue
    for(const dz of [0,N,-N]){
     const j=i+dx+dz
     if(free[j]&&parent[j]===-1&&free[i+dx]&&free[i+dz]){
      parent[j]=i;queue[end++]=j
     }
    }
   }
  }
  return end
 }
 const size=flood(cell(0,0)),reachable=Int32Array.from(queue.subarray(0,size))
 for(let i=0;i<count;i++)free[i]=+(parent[i]>=0)
 const spots=Array.from(reachable,i=>{
  const [x,z]=point(i)
  return [x,height(x,z),z,i]
 })
 function clear([x,z],[a,b]){
  let prev=cell(x,z)
  const n=Math.ceil(Math.hypot(x-a,z-b)/(.4*step))
  for(let j=1;j<=n;j++){
   const next=cell(x+(a-x)*j/n,z+(b-z)*j/n)
   if(!free[next]||(!free[prev-prev%N+next%N]||!free[next-next%N+prev%N]))return false
   prev=next
  }
  return true
 }
 function route(from,u,v,turn){
  const start=cell(...from)
  let goal=start,best=Infinity
  for(const [x,y,z,i] of spots){
   const [a,b]=project(x,y,z,turn),d=(a-u)**2+(b-v)**2
   if(d<best){goal=i;best=d}
  }
  if(clear(from,point(goal)))return [point(goal)]
  flood(start)
  const reverse=[]
  for(let i=goal;i!==start;i=parent[i])reverse.push(point(i))
  const path=[]
  let p=from
  while(reverse.length){
   let i=0
   while(i<reverse.length&&!clear(p,reverse[i]))i++
   p=reverse[i]||point(start)
   path.push(p);reverse.length=i
  }
  return path
 }
 return {route,height,clear,size}
}
