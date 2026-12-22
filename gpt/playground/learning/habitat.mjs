// A second canvas under the transparent preview. Both renderers share the
// same projected ground, so terrain and feet use exactly the same camera.
import {Vector3} from '../three.module.min.js'

const TAU=Math.PI*2
const mod=(x,n)=>x-Math.floor(x/n)*n
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
function random(seed){
 return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
}
function canvas(w,h=w){
 const el=document.createElement('canvas')
 el.width=w;el.height=h
 return el
}
function oval(c,x,y,w,h,color,r=0){
 c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,r,0,TAU);c.fill()
}
function gradient(c,y,z,...stops){
 const g=c.createLinearGradient(0,y,0,z)
 stops.forEach(([t,col])=>g.addColorStop(t,col))
 return g
}

// Ink flecks, stones, dry seed heads and little colonies of plants give
// recognizable landmarks even when viewed at a shallow angle. Wrap each
// motif at the tile edges. The expensive painting runs once per palette.
function makeSoil(dark){
 const n=1024,el=canvas(n),c=el.getContext('2d'),rand=random(719)
 c.fillStyle=dark?'#14323e':'#e4ce9e';c.fillRect(0,0,n,n)
 function scatter(count,radius,paint){
  for(let i=0;i<count;i++){
   const x=rand()*n,y=rand()*n,seed=rand()*4294967296
   for(const xx of [x,x<n/2?x+n:x-n])for(const yy of [y,y<n/2?y+n:y-n]){
    if(xx<-radius||xx>n+radius||yy<-radius||yy>n+radius)continue
    c.save();c.translate(xx,yy);paint(random(seed));c.restore()
   }
  }
 }
 scatter(700,135,r=>{
  c.rotate(TAU*r())
  const cols=dark?['#17354650','#35737724','#09163145']:['#be895226','#8b945925','#ffefbf4a','#f7d99847']
  oval(c,0,0,10+r()*120,6+35*r(),cols[Math.floor(r()*cols.length)])
 })
 scatter(8200,9,r=>{
  oval(c,0,0,.6+r()**3*7,.55+r()*1.8,r()>.55?(dark?'#87cbcb46':'#79513553'):'#fff3d270',r()*TAU)
 })
 scatter(112,52,r=>{
  c.rotate(TAU*r())
  const w=5+23*r()**1.7,h=w*(.46+.31*r())
  oval(c,2,4,w*1.33,h*1.2,dark?'#06162380':'#86673b40')
  oval(c,1,1,w,h,dark?'#102933':'#937954')
  oval(c,0,-1,w*.97,h*.86,dark?'#39616b':r()<.5?'#c6a476':'#bda585')
  oval(c,-w*.1,-h*.39,w*.7,h*.32,dark?'#6c949988':'#f5dfb3bb',-.05)
  oval(c,w+5,h+1,3,2,dark?'#48757a':'#a17e56')
 })
 scatter(58,56,r=>{
  const hue=r()
  c.rotate(r()*TAU)
  const colors=dark?['#214c54','#3b7776','#73aba3']:hue>.7?['#aa6939','#c48d43','#f8d578']:['#797e43','#9a9e57','#d2c773']
  const size=.48+r()*.86
  c.scale(size,size)
  oval(c,2,4,21,13,dark?'#00112250':'#74563131')
  for(let i=0;i<6;i++){
   c.rotate(.85+r()*.55)
   const len=14+r()*23
   c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(len*.35,-10,len,0)
   c.quadraticCurveTo(len*.48,10,0,0);c.fillStyle=colors[i%2];c.fill()
   c.beginPath();c.moveTo(1,0);c.lineTo(len*.82,-.4);c.strokeStyle=colors[2];c.lineWidth=1.4;c.stroke()
  }
  oval(c,0,0,3,3,colors[2])
 })
 return el
}

// In an orthographic view the entire plane is one affine transformation.
// The last two entries project the ground point directly under the origin.
export function groundMatrix(stage,ground,w,h,zoom){
 const e=stage.matrixWorld.elements,k=h*.5*zoom
 return [k*e[0],-k*e[1],k*e[8],-k*e[9],w*.5+k*(e[12]+e[4]*ground),h*.5-k*(e[13]+e[5]*ground)]
}

function drawShadow(c,mask,soft,m,state,model,g,dark){
 const [a,b,d,e,x,y]=m,ctx=mask.getContext('2d')
 const z=mask.height/c.canvas.height,s=model.pivot.scale.x
 const root=model.pivot.children[0],v=new Vector3()
 const pos=(element,p)=>{
  v.copy(p).applyMatrix4(element.bone).applyMatrix4(root.matrix).applyMatrix4(model.pivot.matrix)
  return [v.x,v.z]
 }
 ctx.clearRect(0,0,mask.width,mask.height)
 ctx.save();ctx.setTransform(a*z,b*z,d*z,e*z,x*z,y*z)
 ctx.strokeStyle=ctx.fillStyle=dark?'#010911':'#502c24'
 ctx.lineCap='round';ctx.lineJoin='round'
 // A small silhouette projected onto the floor. Include membranes so
 // broad wings and narrow walking limbs cast different shapes.
 for(const l of g.elements){
  ctx.lineWidth=Math.max(.018,1.9*l.W*s)
  ctx.beginPath();ctx.moveTo(...pos(l,l.p));ctx.lineTo(...pos(l,l.end));ctx.stroke()
 }
 for(const o of root.children)if(o.bindings&&o.material.uniforms.sheet.value){
  const points=o.geometry.attributes.position
  ctx.beginPath()
  function line(i){
   v.fromBufferAttribute(points,i).applyMatrix4(root.matrix).applyMatrix4(model.pivot.matrix)
   ctx.lineTo(v.x,v.z)
  }
  // Trace the two rails of the membrane grid.
  for(let i=0;i<points.count;i+=25)line(i)
  for(let i=points.count-1;i>=0;i-=25)line(i)
  ctx.closePath();ctx.fill()
 }
 ctx.restore()
 c.save()
 const lift=Math.max(0,state.clearance),k=Math.hypot(a,d)
 c.globalAlpha=(dark?.68:.42)/(1+lift*.46)
 const blur=soft.getContext('2d')
 blur.clearRect(0,0,soft.width,soft.height)
 if('filter' in blur)blur.filter='blur('+clamp(z*k*(.011+.021*lift),.75,10)+'px)'
 blur.drawImage(mask,0,0)
 c.drawImage(soft,0,0,c.canvas.width,c.canvas.height)
 c.restore()
 // Tight penumbra at each foot is independent of the diffuse body shadow.
 c.save();c.setTransform(a,b,d,e,x,y)
 for(const l of state.legs){
  const r=clamp(l.tip.W*s*2.8,.048,.18)
  const f=l.contact
  const shade=c.createRadialGradient(f.x,f.z,0,f.x,f.z,r)
  shade.addColorStop(0,dark?'#010a13ec':'#4e281fc9');shade.addColorStop(1,'#26151200')
  c.globalAlpha=1/(1+l.lift*35)
  c.fillStyle=shade;c.fillRect(f.x-r,f.z-r,r*2,r*2)
 }
 c.restore()
}

function water(c,m,state,dark,front=false){
 const w=c.canvas.width,h=c.canvas.height,t=state.time
 const [a,b,d,e]=m
 const dx=a*state.shift.x+d*state.shift.z,dy=b*state.shift.x+e*state.shift.z
 const r=random(front?129:79)
 if(!front){
  c.fillStyle=dark?gradient(c,0,h,[0,'#174657'],[.36,'#0a3045'],[1,'#061528']):
   gradient(c,0,h,[0,'#e3f6e7'],[.25,'#9edbd4'],[.61,'#5caeb9'],[1,'#286487'])
  c.fillRect(0,0,w,h)
  // Light shafts and shifting, intersecting surface ripples overhead.
  for(let i=0;i<17;i++){
   const x=w*(r()*1.5-.16)+Math.sin(t*.94+i)*w*.026,beam=h*(.016+r()*.13)
   c.fillStyle=gradient(c,0,h,[0,'#f1fff82a'],[.78,'#daf8ff00'])
   c.beginPath();c.moveTo(x,0);c.lineTo(x+beam,0);c.lineTo(x+beam*2-.34*h,h);c.lineTo(x-.36*h,h);c.fill()
  }
  for(let i=0;i<105;i++){
   const x=mod(r()*w*1.6+dx*.16,w*1.6)-.3*w,y=h*(.15*r()**2+.008*Math.cos(i+t*2))
   const size=(.01+.17*r())*w
   c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+size*.5,y+h*.017*Math.sin(i+t),x+size,y)
   c.strokeStyle='#f4fffc80';c.lineWidth=.7+h*r()*.003;c.stroke()
  }
 }else{
  c.fillStyle=gradient(c,h*.25,h,[0,'#4bdabc00'],[1,'#00799840'])
  c.fillRect(0,0,w,h)
 }
 for(let i=0;i<(front?27:165);i++){
  const depth=(front?1:.16)+r()*.6
  const x=mod(w*r()+dx*depth+Math.sin(1.6*t+i)*h*.012,w+30)-15
  const y=mod(r()*h+dy*depth-t*h*(.018+.071*r()),h+30)-15
  const size=h*(.0008+.008*r()**4)*(front?1.18:.84)
  if(size<h*.003)oval(c,x,y,size,size,'#f6fffdb0')
  else{
   c.beginPath();c.arc(x,y,size,0,TAU)
   c.strokeStyle='#daffff88';c.lineWidth=clamp(h*.0011,.65,2.2);c.stroke()
   oval(c,x-size*.27,y-size*.52,size*.38,size*.17,'#ffffffba',-.54)
  }
 }
}

export function habitat(layer){
 const c=layer.getContext('2d'),tiles=new Map()
 const mask=canvas(1),soft=canvas(1)
 function render(stage,state,model,g,zoom,dark,shadows){
  const W=layer.clientWidth,H=layer.clientHeight
  if(!W||!H)return
  const ratio=Math.min(1.6,devicePixelRatio,Math.sqrt(1600000/(W*H)))
  const w=Math.round(W*ratio),h=Math.round(H*ratio)
  if(layer.width!==w||layer.height!==h||mask.width===1){
   layer.width=w;layer.height=h
   mask.width=soft.width=Math.ceil(w*.32);mask.height=soft.height=Math.ceil(h*.32)
  }
  const m=groundMatrix(stage,state.ground,w,h,zoom)
  if(state.medium==='water'){water(c,m,state,dark);return}
  const [a,b,d,e,x,y]=m
  if(!tiles.has(dark))tiles.set(dark,c.createPattern(makeSoil(dark),'repeat'))
  // Fill the plane through the inverse projection of the canvas corners.
  const size=state.medium==='air'?3.05:3.8,px=size/1024
  const tx=mod(state.shift.x,size),tz=mod(state.shift.z,size)
  const span=(w+h)/Math.max(.001,Math.hypot(b,e))+size*2
  c.save()
  c.setTransform(a*px,b*px,d*px,e*px,x+a*tx+d*tz,y+b*tx+e*tz)
  c.fillStyle=tiles.get(dark)
  c.fillRect(-span/px,-span/px,2*span/px,2*span/px)
  c.restore()
  const depth=Math.hypot(b,e)
  const far=dark?'#0b1c2d':'#f7edda'
  const top=Math.max(h*.08,y-depth*2.45)
  c.fillStyle=gradient(c,top,Math.max(top+1,y-depth*.18),
   [0,far],[.29,far+'e8'],[.72,far+'5b'],[1,far+'00'])
  c.fillRect(0,0,w,h)
  c.fillStyle=gradient(c,0,h,[0,dark?'#0711202a':'#fffef4bd'],[.52,'#fffef400'],[1,dark?'#02082166':'#946f4426'])
  c.fillRect(0,0,w,h)
  if(state.medium==='air'){
   c.fillStyle=dark?'#0f294055':'#f9edda66'
   c.fillRect(0,0,w,h)
  }
  if(shadows)drawShadow(c,mask,soft,m,state,model,g,dark)
 }
 return {render}
}
export function waterOverlay(canvas,stage,state,zoom){
 const m=groundMatrix(stage,0,canvas.width,canvas.height,zoom)
 water(canvas.getContext('2d'),m,state,false,true)
}
