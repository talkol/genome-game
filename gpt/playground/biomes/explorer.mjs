import {regions,clamp,rng} from './regions.mjs'
import {view,project,span,S} from './render.mjs'
import {navigation} from './nav.mjs'

const $=s=>document.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d',{alpha:false})
const map=document.createElement('canvas'),sprite=document.createElement('canvas')
const floor=document.createElement('canvas'),opening=document.createElement('canvas')
opening.width=opening.height=192
const cut=opening.getContext('2d'),mask=cut.createRadialGradient(96,96,28,96,96,96)
mask.addColorStop(0,'rgba(0,0,0,.86)');mask.addColorStop(1,'transparent')
const params=new URLSearchParams(location.search),select=$('select'),status=$('#status')
const tau=Math.PI*2,hex=n=>'#'+n.toString(16).padStart(6,'0')
const keys=new Set(),pointers=new Map(),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
let region,library,active,terrain,nav,pieces,turn=0,loading=true,broken=false
let position=[0,0],path=[],yaw=-.55,phase=0,walking=false,follow=true,camera=[0,0]
let width,height,dpr,scale,zoom=1,actor,frame,requested=false,previous,lastFrame=-1000
const here=([x,z])=>project(x,nav.height(x,z),z,turn)
function fail(error){
 console.error(error)
 broken=true
 status.hidden=false
 status.classList.add('error')
 status.textContent='Could not load the explorer. Reload to retry.'
}
function address(){
 const id=library[active].id
 params.set('biome',region.id)
 params.set('specimen',id)
 history.replaceState(null,'','?'+params)
 $('#back').href='../?specimen='+encodeURIComponent(id)
}
function choose(i){
 active=i
 select.value=String(i)
 $('strong').textContent=library[i].name
 $('label i').style.backgroundPosition=i%8*100/7+'% '+Math.floor(i/8)*100/7+'%'
 $('label i').hidden=library[i].id==='custom'
 frame=null
 lastFrame=-1000
 if(region)address()
}
function animate(now){
 if(requested||now-lastFrame<(walking?40:110))return
 lastFrame=now
 requested=true
 actor.postMessage({source:previous===active?null:library[active].text,index:active,
  phase,walking,angle:yaw-turn*Math.PI/2,n:Math.round(clamp(scale*3*dpr,135,290))})
 previous=active
}
function receive({data}){
 requested=false
 if(data.index!==active)return
 const {pixels,n,lift,framing}=data
 if(sprite.width!==n)sprite.width=sprite.height=n
 sprite.getContext('2d').putImageData(new ImageData(pixels,n,n),0,0)
 frame={lift,framing}
}
function drawer(open){
 document.body.classList.toggle('open',open)
 $('#menu').setAttribute('aria-expanded',String(open))
 if(open)$('nav [aria-current]').scrollIntoView({block:'nearest'})
}
function track(on){
 follow=on
 $('#follow').setAttribute('aria-pressed',String(on))
}
function load(i,rotate=false){
 if(broken)return
 drawer(false)
 if(!rotate&&region?.i===i)return
 if(loading||!rotate){
  terrain?.terminate()
  terrain=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'})
  terrain.onerror=fail
 }
 loading=true
 region=regions[i]
 status.hidden=false
 status.textContent=rotate?'Rotating view…':'Growing terrain…'
 $('h1').textContent=region.name
 $('p').textContent=region.detail
 document.title=region.name+' · Genome Land'
 $('nav [aria-current]')?.removeAttribute('aria-current')
 const chosen=$('nav').children[i]
 chosen.setAttribute('aria-current','true')
 chosen.scrollIntoView({block:'nearest'})
 address()
 const angle=rotate?(turn+1)%4:0,n=matchMedia('(pointer:coarse)').matches?1792:2240
 terrain.onmessage=({data})=>{
  try{
   if(!rotate){
    nav=navigation(i,data.obstacles)
    position=[0,0];path=[];yaw=-.55;phase=0
   }
   turn=angle
   pieces={lights:data.lights,ripples:data.ripples}
   map.width=map.height=n
   map.getContext('2d').putImageData(new ImageData(data.rgba,n,n),0,0)
   floor.width=floor.height=data.floor?1024:1
   if(data.floor)floor.getContext('2d').putImageData(new ImageData(data.floor,1024,1024),0,0)
   camera=here(position);track(true)
   loading=false
   lastFrame=-1000
   status.hidden=true
   draw(performance.now()/1000)
  }catch(e){fail(e)}
 }
 terrain.postMessage({id:i,turn:angle,n})
}
function resize(){
 width=canvas.clientWidth;height=canvas.clientHeight
 dpr=Math.min(2,devicePixelRatio)
 canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr)
 setZoom(zoom)
}
function setZoom(value){
 zoom=clamp(value,.48,2.1)
 scale=Math.max(Math.min(width,height)/12.6,Math.max(width,height)/23)*zoom
 $('#closer').disabled=zoom>=2.1
 $('#farther').disabled=zoom<=.48
}
function move(dt){
 const down=(a,b)=>Number(keys.has(a)||keys.has(b))
 const [dx,dz]=view(down('d','arrowright')-down('a','arrowleft'),down('s','arrowdown')-down('w','arrowup'),-turn)
 const [x,z]=position,step=dt*3.65
 if(dx||dz){
  path=[];track(true)
  const d=step/Math.hypot(dx,dz)
  for(const next of [[x+dx*d,z+dz*d],[x+dx*d,z],[x,z+dz*d]]){
   if((next[0]!==x||next[1]!==z)&&nav.clear(position,next)){position=next;break}
  }
 }else if(path.length){
  const [a,b]=path[0],d=Math.hypot(a-x,b-z)
  position=d<=step?path.shift():[x+step*(a-x)/d,z+step*(b-z)/d]
 }
 walking=x!==position[0]||z!==position[1]
 if(walking){
  const target=Math.atan2(position[1]-z,x-position[0])
  yaw+=Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw))*(1-Math.exp(-dt*18))
 }
 phase+=dt*(walking?5.6:reduce?0:1.15)
 if(follow){
  const dest=here(position),smooth=1-Math.exp(-dt*7)
  for(let i=0;i<2;i++)camera[i]+=(dest[i]-camera[i])*smooth
 }
}
function ellipse(x,y,r,c,stroke=0){
 ctx.beginPath();ctx.ellipse(x,y,r,r*S,0,0,tau)
 if(stroke){ctx.lineWidth=stroke;ctx.strokeStyle=c;ctx.stroke()}
 else{ctx.fillStyle=c;ctx.fill()}
}
function trail(){
 if(!path.length)return
 // Interpolate on the ground, then project each point through the current camera.
 let [x,y]=position
 ctx.beginPath();ctx.moveTo(...here(position))
 for(const end of path){
  const [a,b]=end,n=Math.ceil(Math.hypot(a-x,b-y)*5)
  for(let i=1;i<=n;i++)ctx.lineTo(...here([x+(a-x)*i/n,y+(b-y)*i/n]))
  x=a;y=b
 }
 ctx.lineCap='round';ctx.setLineDash([.02,.23])
 ctx.strokeStyle='#34252091';ctx.lineWidth=.125;ctx.stroke()
 ctx.strokeStyle='#fff7dc';ctx.lineWidth=.074;ctx.stroke()
 ctx.setLineDash([])
 const [a,b]=here(path.at(-1))
 ellipse(a,b,.23,'#31251d82',.1);ellipse(a,b,.23,'#fff5d4',.047)
}
const random=rng(759)
const flecks=Array.from({length:115},()=>[random(),random(),random()])
function atmosphere(t){
 ctx.save()
 ctx.globalCompositeOperation='lighter'
 for(const [i,[x,z]] of pieces.ripples.entries()){
  const k=(t*.42+i*.738)%1
  ctx.globalAlpha=.43*Math.sin(k*Math.PI)
  ellipse(...project(x,.02,z,turn),.05+k*.21,'#ffe5b3',.021)
 }
 for(const [i,[x,y,z,r,c]] of pieces.lights.entries()){
  const [a,b]=project(x,y,z,turn),v=.55+.45*Math.sin(t*(region.i===10?2.5:1.5)+i*.35)
  ctx.globalAlpha=.26*v
  ellipse(a,b,r*(.12+.08*v),hex(c))
 }
 ctx.restore()
}
function draw(t){
 const [u,v]=camera,colors=region.colors
 if(reduce)t=0
 ctx.setTransform(dpr,0,0,dpr,0,0)
 ctx.fillStyle=hex(colors[5]);ctx.fillRect(0,0,width,height)
 if(region.i===7){
  for(const [a,b,c] of flecks.slice(0,22)){
   ctx.fillStyle='#ffffff3d'
   ctx.beginPath();ctx.ellipse((a*(width+360)+t*6)%(width+360)-180,b*height,40+c*110,12+c*23,0,0,tau);ctx.fill()
  }
 }
 ctx.save()
 ctx.translate(width/2-u*scale,height/2-v*scale);ctx.scale(scale,scale)
 const w=width/scale,h=height/scale,k=map.width/span
 ctx.drawImage(map,(u-w/2+span/2)*k,(v-h/2+span/2)*k,w*k,h*k,u-w/2,v-h/2,w,h)
 const [x,y]=here(position)
 if(floor.width>1){
  const k=floor.width/span
  cut.clearRect(0,0,192,192)
  cut.globalCompositeOperation='source-over'
  cut.drawImage(floor,(x+span/2-1.72)*k,(y+span/2-1.72)*k,3.44*k,3.44*k,0,0,192,192)
  cut.globalCompositeOperation='destination-in'
  cut.fillStyle=mask;cut.fillRect(0,0,192,192)
  ctx.drawImage(opening,x-1.72,y-1.72,3.44,3.44)
 }
 atmosphere(t)
 trail()
 ellipse(x+.08,y+.04,.76,'#25182633')
 ellipse(x+.05,y,.55,'#2013223d')
 ellipse(x,y,1.08,'#37271766',.065)
 ellipse(x,y,1.08,'#fff5cfd6',.029)
 if(frame){
  const size=2.26/frame.framing
  ctx.drawImage(sprite,x-size/2,y-size/2-frame.lift*1.13,size,size)
 }
 ctx.restore()
 ctx.fillStyle=hex(colors[6])
 for(const [a,b,c] of flecks){
  const h=(b+t*(region.i===4?.035:-.021)*(.6+c)+1000)%1
  ctx.globalAlpha=.75*Math.sin(h*Math.PI)
  ctx.beginPath();ctx.arc(a*width+Math.sin(t+c*50)*11,h*height,.55+1.4*c,0,tau);ctx.fill()
 }
 ctx.globalAlpha=1
}
let last=0
function tick(now){
 let dt=clamp((now-last)/1000,0,.25)
 last=now
 if(!loading&&!broken){
  // Keep navigation steps shorter than a grid cell on slower displays.
  while(dt>.05){move(.05);dt-=.05}
  if(dt>1e-6)move(dt)
  animate(now);draw(now/1000)
 }
 if(!broken)requestAnimationFrame(tick)
}
function dismiss(){$('#hint').style.opacity=0}
let drag=false
const distance=()=>{
 const [a,b]=pointers.values()
 return Math.hypot(a.x-b.x,a.y-b.y)
}
canvas.onpointerdown=e=>{
 if(loading||e.button!==0)return
 canvas.setPointerCapture(e.pointerId)
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
 drag=pointers.size>1
}
canvas.onpointermove=e=>{
 const p=pointers.get(e.pointerId)
 if(!p)return
 const dx=e.clientX-p.x,dy=e.clientY-p.y
 if(!drag&&Math.hypot(dx,dy)<6)return
 drag=true;dismiss()
 const old=pointers.size===2?distance():0
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
 if(old>1)setZoom(zoom*distance()/old)
 else if(pointers.size===1){
  track(false);canvas.classList.add('drag')
  camera=[clamp(camera[0]-dx/scale,-15.6,15.6),clamp(camera[1]-dy/scale,-13.6,13.6)]
 }
}
canvas.onpointerup=e=>{
 if(!pointers.delete(e.pointerId))return
 canvas.classList.remove('drag')
 if(drag||loading)return
 const r=canvas.getBoundingClientRect()
 path=nav.route(position,camera[0]+(e.clientX-r.left-width/2)/scale,camera[1]+(e.clientY-r.top-height/2)/scale,turn)
 dismiss();track(true)
}
canvas.onlostpointercapture=e=>{pointers.delete(e.pointerId);canvas.classList.remove('drag')}
canvas.onwheel=e=>{e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*.0014))}
window.onkeydown=e=>{
 if(e.key==='Escape'){drawer(false);path=[];return}
 if(e.target===select||e.ctrlKey||e.metaKey||e.altKey)return
 const key=e.key.toLowerCase()
 if(['w','a','s','d','arrowleft','arrowright','arrowup','arrowdown'].includes(key)){
  e.preventDefault();keys.add(key);dismiss()
 }
}
window.onkeyup=e=>keys.delete(e.key.toLowerCase())
window.onblur=()=>keys.clear()
document.onvisibilitychange=()=>{last=performance.now()}

async function start(){
 library=await (await fetch('../library.json?v=claude57')).json()
 if(params.get('specimen')==='custom'){
  const text=sessionStorage.getItem('genome.custom')
  if(text)library.push({name:'Custom genome',group:'Editor',text,id:'custom'})
 }
 const groups=new Map()
 library.forEach(({group,name},i)=>{
  if(!groups.has(group)){
   const g=document.createElement('optgroup')
   g.label=group;groups.set(group,g);select.append(g)
  }
  groups.get(group).append(new Option(name,i))
 })
 actor=new Worker(new URL('./actor.mjs',import.meta.url),{type:'module'})
 actor.onmessage=receive;actor.onerror=fail
 const i=library.findIndex(d=>d.id===params.get('specimen'))
 choose(i<0?library.findIndex(d=>d.id==='c-reedwalker'):i)
 select.onchange=()=>{choose(+select.value);canvas.focus()}
 $('#count').textContent=regions.length
 for(const {i,name} of regions){
  const button=document.createElement('button')
  button.innerHTML='<i></i><span><small>'+String(i+1).padStart(2,'0')+'</small>'+name+'</span>'
  button.firstChild.style.backgroundPosition=i%3*50+'% '+Math.floor(i/3)*100/3+'%'
  button.onclick=()=>load(i)
  $('nav').append(button)
 }
 $('#menu').onclick=()=>drawer(true)
 $('#shut').onclick=$('#shade').onclick=()=>drawer(false)
 $('#previous').onclick=()=>load((region.i+regions.length-1)%regions.length)
 $('#following').onclick=()=>load((region.i+1)%regions.length)
 $('#rotateBtn').onclick=()=>{if(!loading)load(region.i,true)}
 $('#closer').onclick=()=>setZoom(zoom*1.23)
 $('#farther').onclick=()=>setZoom(zoom/1.23)
 $('#follow').onclick=()=>{track(true);setZoom(1)}
 if(matchMedia('(pointer:fine)').matches)$('#hint').textContent='Click to move · WASD or arrows · Drag to pan'
 resize();new ResizeObserver(resize).observe(canvas)
 load(regions.find(r=>r.id===params.get('biome'))?.i??0)
 requestAnimationFrame(tick)
}
start().catch(fail)
