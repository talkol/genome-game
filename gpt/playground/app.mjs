import {learningPanel} from './learning/panel.mjs?v=2'
import {previewMotion,paintEffect} from './learning/player.mjs?v=2'
import {raster} from './software.mjs?v=2'
import {habitat,waterOverlay} from './learning/habitat.mjs?v=1'
import * as T from './three.module.min.js'
import {grow} from './grow.mjs?v=58'
import {body} from './mesh.mjs?v=59'
const $=s=>document.querySelector(s),view=$('#view'),main=$('main'),panel=$('#panel'),editor=$('dialog'),dna=$('#dna'),warning=$('#warning')
const lib=await (await fetch('library.json?v=claude57')).json(),options={'Smooth joints':true,'Illustrative pose':true,'Ink outlines':true,'Surface texture':true,'Rim light':true,'Contact shading':true,'Soft bloom':true,'Paper grain':true,'Ground shadow':true}
const requested=new URLSearchParams(location.search).get('specimen')
let custom
if(requested==='custom')try{custom=sessionStorage.getItem('genome.custom')}catch{}
const initialIndex=lib.findIndex(d=>d.id===requested)
let index=custom?-1:initialIndex>=0?initialIndex:lib.findIndex(d=>d.id==='c-reedwalker'),text=custom||lib[index].text,style=0,filter='',model,g,renderer,scale=1,angle=.7,tilt=.39,spin=false,base=1,dirty=true
const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,20),screen=new T.Scene(),flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
// Keep the camera transform separate from the learned root motion.
const stage=new T.Group(),fx=$('#moveFx')
const backdrop=$('#habitat'),environment=habitat(backdrop)
scene.add(stage)
cam.position.z=5
const target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),samples:0})
let playing=false,clock=0,frame=0,blendFrame=0
const param=id=>+$('#'+id).value
let U={outside:0,lineRadius:1,coverage:1,imageTex:target.texture,dep:target.depthTexture,px:new T.Vector2(),dark:0,ink:1,grain:1,bloom:1,ao:1,expVal:1,ground:1,foot:new T.Vector2(),aspect:1}
let uniforms=Object.fromEntries(Object.entries(U).map(([k,value])=>[k,{value}]))
screen.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,vertexShader:`
varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:`
varying vec2 v;uniform sampler2D imageTex,dep;
uniform vec2 px,foot;uniform float outside,lineRadius,coverage,dark,ink,grain,bloom,ao,expVal,ground,aspect;
float random(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
void main(){
 vec2 p=v-.5;p.x*=aspect;
 float dist=dot(p,p);
 vec3 paper=mix(vec3(1.,.973,.9),vec3(.904,.829,.713),min(1.,dist*.91));
 vec3 bg=mix(paper,mix(vec3(.095,.21,.26),vec3(.023,.041,.088),min(1.,dist*2.55)),dark);
 vec2 q=(v-vec2(.5,foot.y))/vec2(max(.01,foot.x),.035);
 bg*=1.-ground*.185*exp(-dot(q,q)*1.4);
 vec4 o=texture2D(imageTex,v);float z=texture2D(dep,v).r;
 float edge=0.,occ=0.;vec3 glow=vec3(0.);
 for(int j=0;j<8;j++){
 float a=float(j)*.785398;vec2 delta=vec2(cos(a),sin(a))*px;
 float d=texture2D(dep,v+delta*lineRadius).r;
 edge+=smoothstep(.0012,.005,abs(d-z));
 float s=z-texture2D(dep,v+delta*5.).r;
 occ+=smoothstep(.0005,.006,s)*(1.-smoothstep(.016,.05,s));
 if(bloom>.0){
 vec3 l=texture2D(imageTex,v+delta*8.).rgb;
 glow+=max(l-.59,0.)+max(texture2D(imageTex,v+delta*19.).rgb-.7,0.);
 }}
 vec3 col=o.rgb*expVal+bg*(1.-o.a)*(1.-outside);
 col*=1.-occ*ao*.047;
 col=mix(col,mix(vec3(.215,.105,.107),vec3(.32,.82,.91),dark),min(1.,edge*.31)*ink*coverage);
 col+=glow*bloom*mix(.026,.102,dark);
 float opacity=mix(1.,mix(o.a,1.,min(1.,edge*.31)*ink*coverage),outside);
 col+=grain*(random(gl_FragCoord.xy)-.5)*.041*opacity;
 gl_FragColor=vec4(col,opacity);
}`})))
let cpu,settle
if(view.getContext('webgl2',{alpha:true,preserveDrawingBuffer:true}))renderer=new T.WebGLRenderer({canvas:view,alpha:true,preserveDrawingBuffer:true})
else cpu=view.getContext('2d')
function resize(){
 if(!view.clientHeight||!view.clientWidth)return
 if(!fx.hidden){fx.width=view.clientWidth;fx.height=view.clientHeight}
 if(cpu){fit();return}
 let w=view.clientWidth,h=view.clientHeight,d=Math.min(2.4,Math.max(1.55,devicePixelRatio),Math.sqrt(4700000/(w*h)))
 renderer.setSize(Math.round(w*d),Math.round(h*d),false);target.setSize(view.width,view.height)
 uniforms.px.value.set(1/w,1/h);uniforms.aspect.value=w/h
 fit()
}
function cameraTilt(){
 // The ground plane becomes edge-on at zero elevation.
 return clip&&clip.scene.medium!=='water'?T.MathUtils.clamp(tilt,.255,1.43):tilt
}
function fit(){
 if(!model)return
 let a=view.clientWidth/view.clientHeight,small=innerWidth<=900,short=innerHeight<625
 stage.rotation.set(cameraTilt(),angle,0,'XYZ')
 stage.position.set(0,0,0)
 const heightFraction=T.MathUtils.clamp(1-(small||short?123:190)/view.clientHeight,.44,.785)
 if(clip){
  base=clip.fit(stage,a,heightFraction)
  renderProgress(progress)
  return
 }
 let box=new T.Box3().setFromObject(stage,true),s=box.getSize(new T.Vector3)
 stage.position.copy(box.getCenter(new T.Vector3)).negate()
 base=lesson.open?Math.min(1.66*a/s.x,2*heightFraction/s.y,2.55):Math.min((small?.91:.78)*2*a/s.x,(short?.64:small?.46:.61)*2/s.y,2.25)
 dirty=true
}
function draw(quality=false){
 if(!model)return
 let a=view.clientWidth/view.clientHeight
 cam.left=-a;cam.right=a;cam.zoom=base*scale;cam.updateProjectionMatrix()
 stage.rotation.set(cameraTilt(),angle,0,'XYZ')
 uniforms.outside.value=clip?1:0
 if(clip){
  stage.updateMatrixWorld(true)
  environment.render(stage,clip.scene,model,g,cam.zoom,style>=3,options['Ground shadow'])
  if(!fx.hidden){
   paintEffect(fx,g,model,lesson.move,pulse,cam.zoom)
   if(clip.scene.medium==='water')waterOverlay(fx,stage,clip.scene,cam.zoom)
  }
 }
 const width=param('widthPx')*Math.pow(Math.min(scale,2.5),param('follow'))
 uniforms.lineRadius.value=Math.max(view.clientWidth/view.width*.6,width*.55)
 uniforms.coverage.value=Math.min(1,width*view.width/view.clientWidth*.85)
 if(cpu){
 let active=playing||lesson.playing,fast=!quality&&(spin||active||pointers.size>0),d=Math.min(fast?(active?1.1:.77):2,Math.sqrt((fast?(active?780000:440000):3600000)/(view.clientWidth*view.clientHeight)))
 let w=Math.round(view.clientWidth*d),h=Math.round(view.clientHeight*d)
 if(w!==view.width||h!==view.height){view.width=w;view.height=h}
 let pix=raster(stage,cam.zoom,w,h,style,options,+$('#exposure').value,fast,width*d,!!clip)
 cpu.putImageData(new ImageData(pix,w,h),0,0)
 if(options['Soft bloom']&&!fast){cpu.save();cpu.globalCompositeOperation='screen';cpu.globalAlpha=style>=3?.37:.055;cpu.filter='blur(13px)';cpu.drawImage(view,0,0);cpu.restore()}
 dirty=false;clearTimeout(settle);if(fast&&!spin&&!active)settle=setTimeout(()=>{dirty=true},140)
 return
 }
 let box=new T.Box3().setFromObject(stage),size=box.getSize(new T.Vector3)
 uniforms.foot.value.set(Math.min(.44,size.x*cam.zoom*.24/a),.495+box.min.y*.49*cam.zoom)
 renderer.setRenderTarget(target);renderer.render(scene,cam)
 renderer.setRenderTarget(null);renderer.render(screen,flat);dirty=false
}
function update(){
 model.pivot.traverse(o=>{if(o.userData.internal)o.visible=style===4})
 for(let m of model.cache.values()){
 let u=m.uniforms
 u.style.value=style;u.rim.value=+options['Rim light'];u.detail.value=+options['Surface texture']
 m.transparent=style===4||u.clear.value>0||!!u.sheet.value
 m.depthTest=style!==4||u.kind.value!==3;m.depthWrite=style!==4;m.needsUpdate=true
 }
 for(let [k,n] of Object.entries({ink:'Ink outlines',ao:'Contact shading',grain:'Paper grain',ground:'Ground shadow',bloom:'Soft bloom'}))uniforms[k].value=+options[n]
 uniforms.ink.value*=[.93,.15,.08,.09,.38][style]
 uniforms.expVal.value=+$('#exposure').value
 uniforms.dark.value=+(style>=3);main.classList.toggle('dark',style>=3);dirty=true
}
function reset(){
 angle=g.chains.some(c=>c.f>=4&&c.depth===1)?1.07:.66;tilt=.42
 if(g.panels.length>0&&!g.chains.some(c=>c.f>=4)){tilt=.82;angle=.42}
 if(lib[index]?.view){angle=-lib[index].view[0];tilt=lib[index].view[1]}
 if(clip?.scene.medium==='air')tilt=Math.min(.58,tilt)
 scale=1;spin=false;$('#orbit').classList.remove('active');stage.rotation.set(tilt,angle,0);fit()
}
function rebuild(src,idx,initial=true){
 let next=grow(src,options['Illustrative pose']),obj=body(next,options['Smooth joints'],param('blend'))
 if(!isFinite(obj.size.length()))throw Error('Invalid body dimensions')
 if(model){stage.remove(model.pivot);model.pivot.traverse(o=>o.geometry?.dispose());model.cache.forEach(m=>m.dispose())}
 const changed=src!==text||idx!==index
 model=obj;stage.add(obj.pivot);g=next;text=src;index=idx
 for(const link of document.querySelectorAll('.explore')){
  link.href='biomes/?specimen='+encodeURIComponent(lib[idx]?.id||'custom')
  link.onclick=event=>{
   if(idx<0)try{sessionStorage.setItem('genome.custom',src)}catch{
    event.preventDefault()
    alert('Allow session storage to take a custom genome into a biome.')
   }
  }
 }
 clip=null
 $('#tag').textContent=idx<0?'Custom genome':lib[idx].group+'  /  Specimen '+String(idx+1).padStart(2,'0')
 $('h1').textContent=idx<0?g.D.name.replaceAll('-',' '):lib[idx].name
 $('#description').textContent=lib[idx]?.blurb||''
 $('#meta').innerHTML=g.elements.length+' segments<i></i>'+g.organs.length+' organs<i></i>'+g.panels.length+' membranes'
 if(changed)lesson.changed()
 else if(lesson.move)clip=previewMotion(model,g,lesson.move,previewOptions)
 if(initial){clock=0;reset();if(lesson.open)wasSpinning=false}
 else {stage.rotation.set(tilt,angle,0);fit()}
 if(!lesson.open&&(playing||clock))pose()
 update();dirty=true
 document.querySelectorAll('#list button').forEach(b=>b.classList.toggle('active',+b.dataset.i===index))
}
function showList(){
 let list=$('#list');list.replaceChildren()
 let previous=null,visible=0
 const query=$('#query').value.trim().toLowerCase()
 lib.forEach(({name,group,blurb,text:source},i)=>{
  if((filter&&group!==filter)||![name,group,blurb].join(' ').toLowerCase().includes(query))return
  if(group!==previous){
   const heading=document.createElement('h2')
   heading.textContent=group;list.append(heading);previous=group
  }
  const b=document.createElement('button'),thumb=document.createElement('span'),label=document.createElement('span'),num=document.createElement('small')
  b.dataset.i=i;b.title=blurb;b.classList.toggle('active',index===i)
  thumb.className='preview';thumb.style.backgroundPosition=(i%8)*100/7+'% '+Math.floor(i/8)*100/7+'%'
  label.textContent=name;num.textContent=String(i+1).padStart(2,'0')
  b.append(thumb,label,num)
  b.onclick=()=>{rebuild(source,i);closeLib()}
  list.append(b);visible++
 })
 $('#count').textContent=visible
 if(!visible)list.textContent='No matching specimens'
}
function closeLib(){document.body.classList.remove('open')}
$('#menu').onclick=()=>{document.body.classList.add('open');panel.hidden=true}
$('#shut').onclick=$('#shade').onclick=closeLib
$('#query').oninput=showList
for(const group of new Set(lib.map(x=>x.group)))$('#filters').add(new Option(group,group))
$('#filters').onchange=e=>{filter=e.target.value;showList()}
$('#paste').onclick=()=>{closeLib();panel.hidden=true;dna.value=text;$('#error').textContent='';editor.showModal();dna.focus();dna.select()}
$('#clear').onclick=()=>{dna.value='';dna.focus()}
$('#copy').onclick=async()=>{dna.select();try{await navigator.clipboard.writeText(dna.value)}catch{if(!document.execCommand('copy'))return}$('#copy').textContent='Copied';setTimeout(()=>$('#copy').textContent='Copy',1400)}
$('dialog .close').onclick=()=>editor.close()
$('#apply').onclick=()=>{try{rebuild(dna.value,-1);editor.close()}catch(e){$('#error').textContent=e.message}}
for(let [i,label] of ['Illustrated','Natural','Clay','Biolume','X-Ray'].entries()){
 let b=document.createElement('button');b.innerHTML='<b></b>'+label;b.classList.toggle('active',i===style)
 b.onclick=()=>{$('#styles .active').classList.remove('active');b.classList.add('active');style=i;update()}
 $('#styles').append(b)
}
for(let k of Object.keys(options)){
 let l=document.createElement('label');l.textContent=k;let el=document.createElement('input');el.type='checkbox';el.checked=true
 el.onchange=()=>{options[k]=el.checked;if(['Illustrative pose','Smooth joints'].includes(k))rebuild(text,index,false);else update()};l.append(el);$(['Illustrative pose','Smooth joints','Ink outlines'].includes(k)?'#shapeOptions':'#options').append(l)
}
let previewOptions,clip=null,progress=0,pulse=0,wasPlaying=false,wasSpinning=false
function renderProgress(t){
 progress=t
 if(clip)pulse=clip.pose(t).pulse
 dirty=true
}
const lesson=learningPanel({
 specimen:()=>({source:text,name:$('h1').textContent,segments:g.elements.length,organs:g.organs.length}),
 opened(on){
  panel.hidden=true
  main.classList.toggle('learning',on)
  if(on){
   wasPlaying=playing;wasSpinning=spin;playback(false);spin=false;scale=1
   model.animate(0,0,0)
  }else{
   spin=wasSpinning;$('#orbit').classList.toggle('active',spin)
   if(clock||wasPlaying)pose()
   playback(wasPlaying)
  }
  resize()
 },
 select(move,options){
  previewOptions=options
  const previous=clip?.scene.medium
  clip=move?previewMotion(model,g,move,options):null
  const water=clip?.scene.medium==='water'
  main.classList.toggle('underwater',water)
  if(clip?.scene.medium==='air'&&previous!=='air')tilt=Math.min(.58,tilt)
  backdrop.hidden=!clip
  fx.hidden=!(water||move?.effect)
  if(!clip){
   model.pivot.position.set(0,0,0)
   model.pivot.rotation.set(0,0,0)
   model.animate(0,0,0)
  }
  progress=0
  resize()
 },
 renderProgress,home:reset
})
$('#settings').onclick=()=>panel.hidden=!panel.hidden
$('#panel .close').onclick=()=>panel.hidden=true
const ranges=[...panel.querySelectorAll('input[type=range]')]
function pose(){model.animate(clock,param('bodyAmp'),param('limbAmp'));dirty=true}
function displayRange(el){
 const n=+el.value
 $('#'+el.id+'Value').textContent=el.id==='widthPx'?n.toFixed(2)+' px':['exposure','speed'].includes(el.id)?n.toFixed(2)+'×':Math.round(n*100)+'%'
 el.style.setProperty('--fill',((n-el.min)/(el.max-el.min))*100+'%')
}
for(let el of ranges){
 displayRange(el)
 el.oninput=()=>{
  displayRange(el)
  if(el.id==='blend'){
   options['Smooth joints']=+el.value>0
   $('#shapeOptions input').checked=options['Smooth joints']
   if(!blendFrame)blendFrame=requestAnimationFrame(()=>{blendFrame=0;rebuild(text,index,false)})
  }else if(el.id==='exposure')uniforms.expVal.value=+el.value
  else if(['bodyAmp','limbAmp'].includes(el.id)&&(clock||playing))pose()
  dirty=true
 }
}
$('#shapeOptions input').addEventListener('change',e=>{
 if(e.target.checked&&!param('blend')){$('#blend').value=.55;$('#blend').oninput()}
})
function playback(on){
 playing=on;$('#moving').checked=on
 let btn=$('#play');btn.classList.toggle('active',on)
 btn.title=on?'Pause motion':'Play motion';btn.setAttribute('aria-label',btn.title)
 btn.querySelector('path').setAttribute('d',on?'M8 5v14M16 5v14':'M6 4 20 12 6 20Z')
 dirty=true
}
$('#play').onclick=()=>playback(!playing)
$('#moving').onchange=e=>playback(e.target.checked)
$('#rest').onclick=()=>{playback(false);clock=0;model.animate(0,0,0)}
document.querySelectorAll('#tabs button').forEach((b,i)=>b.onclick=()=>{
 $('#tabs .active').classList.remove('active');b.classList.add('active')
 panel.querySelectorAll('.page').forEach((p,j)=>p.hidden=i!==j)
})
$('#defaults').onclick=()=>{
 for(let k in options)options[k]=true
 panel.querySelectorAll('input[type=checkbox]').forEach(i=>i.checked=true)
 ranges.forEach(el=>{el.value=el.defaultValue;displayRange(el)})
 playback(false);clock=0;rebuild(text,index,false)
}
$('#focus').onclick=()=>{panel.hidden=true;document.body.classList.toggle('focus')}
$('#photo').onclick=()=>{draw(true);let a=document.createElement('a');a.download=g.D.name+'-'+$('#styles .active').textContent+'.png';a.href=view.toDataURL();a.click()}
function zoom(n){scale=T.MathUtils.clamp(scale*n,.25,8);dirty=true}
$('#plusBtn').onclick=()=>zoom(1.23);$('#minusBtn').onclick=()=>zoom(1/1.23)
$('#resetBtn').onclick=reset
$('#orbit').onclick=()=>{$('#orbit').classList.toggle('active',spin=!spin);dirty=true}
view.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0013))}
let pointers=new Map(),dist=()=>{let [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)}
view.onpointerdown=e=>{panel.hidden=true;view.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e)}
view.onpointermove=e=>{
 let p=pointers.get(e.pointerId);if(!p)return
 let d=pointers.size===2?dist():0;pointers.set(e.pointerId,e)
 if(d)zoom(dist()/d)
 else{angle+=(e.x-p.x)*.009;tilt=cameraTilt()+(e.y-p.y)*.009;tilt=cameraTilt();dirty=true}
}
view.onlostpointercapture=view.onpointerup=view.onpointercancel=e=>{
 if(pointers.delete(e.pointerId)&&!pointers.size&&clip)fit()
}
view.ondblclick=reset
window.onkeydown=e=>{if(editor.open)return
 if(e.key==='Escape'&&lesson.open&&!document.body.classList.contains('open')){lesson.close();return}
 if(e.key!=='Escape'&&['INPUT','SELECT'].includes(e.target.tagName))return
 if(e.key==='Escape'){panel.hidden=true;closeLib();document.body.classList.remove('focus')}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){const buttons=[...document.querySelectorAll('#list button')]
 const j=buttons.findIndex(b=>+b.dataset.i===index),dir=e.key==='ArrowRight'?1:-1
 if(!buttons.length)return
 const next=buttons[j<0?(dir>0?0:buttons.length-1):(j+dir+buttons.length)%buttons.length]
 next.click();next.scrollIntoView({block:'nearest'})}}
if(matchMedia("(pointer:coarse)").matches||innerWidth<=900)$("#hint").innerHTML="Drag to rotate <i></i> Pinch to zoom";showList();rebuild(text,index);resize();new ResizeObserver(resize).observe(view)
$('#list .active').scrollIntoView({block:'center'})
let last=0
function loop(now){
 if(lesson.open){
  if(lesson.playing&&!editor.open&&!document.hidden&&!document.body.classList.contains('open')){
   if(now-frame>=(cpu?50:16)){lesson.tick(Math.min(100,now-frame)/1000);frame=now}
  }else frame=now
 }else if(playing&&!editor.open&&!document.hidden&&now-frame>=(cpu?50:16)){
  clock+=Math.min(100,now-frame)*.0023*param('speed')
  frame=now;pose()
 }else if(!playing||editor.open)frame=now
 if(spin){angle+=Math.min(60,now-last)*.00045;dirty=true}last=now;if(dirty)draw();requestAnimationFrame(loop)}
requestAnimationFrame(loop)

