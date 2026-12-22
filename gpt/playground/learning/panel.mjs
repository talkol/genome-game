const descriptions={
 walk:'Alternating steps conserve energy on a long route.',
 sprint:'A faster stride trades energy for speed.',
 creep:'Short, quiet steps reduce the chance of detection.',
 sidestep:'Pushes across the body to travel sideways.',
 undulate:'A travelling wave bends the body from head to tail to push water back.',
 slither:'A lateral wave pushes against the ground along the body.',
 paddle:'Sweeps the limbs back, then folds them in on the return stroke.',
 glide:'Spreads its lifting surfaces to turn height into distance.',
 'slow-fall':'Spreads its lifting surfaces to slow a descent.',
 'burst-flight':'Fast wingbeats generate lift for a short burst.',
 fly:'Repeated wingbeats hold the body aloft under gusts.',
 bite:'Draws back, then snaps at a close target.',slam:'Drives body weight into the target with a forward surge.',
 crush:'Closes opposing digits sharply to crush the target.',clamp:'Closes the pincer and holds on to restrict movement.',
 bind:'Curls flexible limbs around the target to restrain it.',gore:'Thrusts a hard, tapered tip into the target.',
 lash:'Winds the torso and whips the tail sideways.',shock:'Contracts the body and discharges an electrical pulse.',
 venom:'Delivers venom through a connected gland and port.',ink:'Ejects a cloud of ink to conceal movement.',
 glue:'Releases adhesive to slow the target.',silk:'Releases silk to restrict the target.',
 acid:'Sprays a corrosive secretion from a connected reservoir.',
 brace:'Drops its weight and stiffens the body to absorb a hit.',
 guard:'Turns reinforced surfaces toward the incoming blow.',
 coil:'Curls the body around vulnerable tissue.',dodge:'Shifts sideways and away from an incoming attack.'
};

const byId=id=>document.getElementById(id)
const number=n=>Number(n.toPrecision(3)).toString()
const pct=n=>Math.round(n*100)+'%'
const title=s=>s[0].toUpperCase()+s.slice(1)
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>'
const kinds=['traversal','attack','defense']
const node=(tag,text,cls)=>{
 const el=document.createElement(tag)
 if(cls)el.className=cls
 if(text!=null)el.textContent=text
 return el
}

function describe(move,current,switchMedium){
 const card=byId('moveCard')
 const heading=node('div',null,'moveHeading')
 heading.append(node('h2',move.name))
 const media=node('div',null,'media')
 const available=Object.keys(move.environment).filter(k=>move.environment[k])
 const multiple=available.length>1
 for(const medium of available){
  const label=node(multiple?'button':'span')
  if(multiple){
   label.setAttribute('aria-pressed',String(medium===current))
   label.title='Preview in '+medium
   label.onclick=()=>switchMedium(medium)
  }
  label.innerHTML=icon(medium+'Icon')
  label.append(title(medium))
  media.append(label)
 }
 heading.append(media)
 let copy=descriptions[move.id]||''
 if(move.surfaceOnly)copy+=' Surface only.'
 if(move.maxDurationS)copy+=' Up to '+number(move.maxDurationS)+' s.'
 if(move.id==='venom'&&move.kind==='defense')copy='Exposes a toxic secretion to deter contact.'
 if(move.cooldownTurns)copy+=' Recharges in '+move.cooldownTurns+' turns.'
 const values=node('dl',null,'values')
 function metric(label,value,unit='',gauge=false){
  const cell=node('div'),dd=node('dd',gauge?pct(value):number(value))
  dd.append(node('small',unit))
  cell.append(node('dt',label),dd)
  if(gauge){
   const bar=node('div',null,'meter')
   bar.style.setProperty('--value',pct(value))
   cell.append(bar)
  }
  values.append(cell)
 }
 const gauge=(k,v)=>metric(k,v,'',true)
 if(move.kind==='traversal'){
  metric('Speed',move.speedMps,'m/s')
  metric('Energy',move.energy,'units/s')
  gauge('Stability',move.stability)
  gauge('Noise',move.noise)
  metric('Cost per metre',move.energyPerM,'units')
  metric('Cycle',move.animation.durationS,'s')
  if(move.needsHeight){
   metric('Glide ratio',move.glideRatio,'to 1')
   metric('Descent',move.sinkMps,'m/s')
  }
 }else{
  if(move.kind==='attack'){
   metric('Damage',move.damage,'HP')
   metric('Reach',move.reachM,'m')
   gauge('Accuracy',move.accuracy)
   gauge('Penetration',move.penetration)
   metric('Strike speed',move.speedMps,'m/s')
   if(move.restraint>0)gauge('Restraint',move.restraint)
  }else{
   gauge('Damage blocked',move.damageReduction)
   gauge('Evasion',move.evasion)
   metric('Duration',move.durationTurns,move.durationTurns===1?'turn':'turns')
  }
  metric('Energy',move.energy,'units/use')
  metric('Wind-up',move.windupS,'s')
  metric('Recovery',move.recoveryS,'s')
  if(move.effect)gauge(title(move.effect.type)+' potency',move.effect.potency)
 }
 card.replaceChildren(heading,node('p',copy),values)
 byId('moveJSON').textContent=JSON.stringify(move,null,2)
}

function report(result){
 const {stats,anatomy:a}=result
 const content=byId('trialData')
 const rows=node('dl',null,'measurements')
 for(const [label,value] of [
  ['Seed',result.seed],['Candidates',stats.candidates.toLocaleString()],
  ['Improved families',stats.refined],['Mass',number(a.massKg)+' kg'],
  ['Axial length',number(a.lengthM)+' m'],['Potential contacts',a.contacts],
  ['Lifting area',number(a.liftAreaM2)+' m²'],['Brain protection',pct(a.brainProtection)]
 ])rows.append(node('dt',label),node('dd',value))
 content.replaceChildren(rows)
 if(result.report.length){
  content.append(node('strong','Candidates passing all three trials'))
  for(const t of result.report){
   const item=node('div',null,'passCount')
   const count=node('span',String(t.accepted))
   const bar=node('div',null,'meter')
   bar.style.setProperty('--value',pct(t.accepted/(stats.candidates/result.report.length)))
   item.append(node('span',title(t.mode)),bar,count)
   content.append(item)
  }
 }
 if(result.rejected.length){
  content.append(node('strong','Unavailable moves'))
  for(const r of result.rejected)content.append(node('p',title(r.mode)+' — '+r.reason))
 }
 content.append(node('p','Stats are gameplay estimates. Fast cycles and long strides are scaled for visibility. Foot placement is approximate.'))
}

export function learningPanel(viewer){
 const pane=byId('lesson'),body=byId('lessonBody'),button=byId('learning')
 const nav=byId('moveTypes'),list=byId('moveList'),status=byId('lessonStatus')
 const intro=byId('lessonIntro'),results=byId('moveResults'),again=byId('trainAgain')
 const transport=byId('transport'),play=byId('movePlay'),slider=byId('moveTime')
 const run=byId('train'),error=byId('trainError')
 let result=null,active=null,savedId=null,seed=41,request=0,worker=null,timer=null
 let playing=false,progress=0,cycles=0,rate=1,ms=0,medium=null
 const calm=matchMedia('(prefers-reduced-motion: reduce)')

 function playback(on){
  playing=on
  play.innerHTML=icon(on?'learnPause':'learnPlay')
  play.setAttribute('aria-label',on?'Pause preview':'Play preview')
 }
 function showFrame(){
  const t=Math.min(progress,1)
  slider.value=Math.round(1000*t)
  viewer.renderProgress(cycles+t)
 }
 function tick(dt){
  if(!active||!playing)return
  const a=active.animation
  const duration=a.loop?Math.max(.32,a.durationS):a.durationS
  progress+=dt*rate/duration
  if(a.loop){cycles+=Math.floor(progress);progress%=1}
  else progress%=1.4
  showFrame()
 }
 play.onclick=()=>{if(!active?.animation.loop&&progress>=1)progress=0;playback(!playing)}
 slider.oninput=()=>{
  playback(false)
  progress=slider.valueAsNumber/1000
  showFrame()
 }
 byId('moveRate').onclick=e=>{
  rate=rate===1?.5:rate===.5?.25:1
  e.currentTarget.textContent=rate+'×'
 }
 byId('moveHome').onclick=viewer.home
 function clearPreview(){
  active=null
  playback(false)
  transport.hidden=true
  viewer.select(null)
 }
 function choose(m){
  active=m;savedId=m.id
  for(const b of list.children)b.setAttribute('aria-pressed',String(b.dataset.id===m.id))
  for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.kind===m.kind))
  medium=m.medium||(m.environment[medium]?medium:Object.keys(m.environment).find(k=>m.environment[k]))
  body.scrollTop=0
  byId('recordDetails').open=byId('trialDetails').open=false
  transport.hidden=false
  function showIn(next){
   medium=next
   describe(m,medium,showIn)
   viewer.select(m,{moves:result.moves,medium})
   showFrame()
  }
  cycles=0
  progress=calm.matches?(m.animation.loop?.28:m.animation.impactS/m.animation.durationS):0
  playback(!calm.matches)
  showIn(medium)
 }
 function group(kind,preferred){
  const options=result.moves.filter(m=>m.kind===kind)
  list.replaceChildren()
  for(const m of options){
   const row=node('button')
   row.innerHTML=icon((m.medium||kind)+'Icon')
   row.append(m.name)
   row.dataset.id=m.id;row.onclick=()=>choose(m)
   list.append(row)
  }
  const match=options.find(m=>m.id===preferred)
  choose(match||options[0])
 }
 function showResults(){
  results.hidden=false;intro.hidden=true;again.hidden=false
  status.textContent=result.moves.length+' moves · '+result.stats.trials.toLocaleString()+' trials · '+(ms<1?'<1':Math.round(ms))+' ms'
  nav.replaceChildren();nav.hidden=!result.moves.length
  report(result)
  byId('recordDetails').hidden=!result.moves.length
  if(!result.moves.length){
   list.replaceChildren()
   byId('moveCard').replaceChildren(node('p','No move passed all three tests. Open the training report to see why.'))
   byId('trialDetails').open=true
   return
  }
  for(const kind of kinds){
   const n=result.moves.filter(m=>m.kind===kind).length
   const tab=node('button',title(kind))
   tab.dataset.kind=kind
   tab.append(node('small',n));tab.disabled=!n
   tab.onclick=()=>group(kind)
   nav.append(tab)
  }
  const first=result.moves.find(m=>m.id===savedId)||result.moves.find(m=>m.id==='fly')||
   result.moves.find(m=>m.id==='glide')||result.moves[0]
  group(first.kind,first.id)
 }
 function startScreen(){
  const specimen=viewer.specimen()
  intro.hidden=false;nav.hidden=results.hidden=again.hidden=error.hidden=true
  body.scrollTop=0
  status.textContent=specimen.segments+' segments · '+specimen.organs+' organs'
  byId('learnCopy').textContent='Find out how '+specimen.name+' can move and fight. Each run tests the current genome with no inherited moves.'
  run.disabled=false
  run.innerHTML=icon('learnIcon')+'Train from scratch'
 }
 function cancel(){
  request++
  worker?.terminate()
  worker=null
  clearTimeout(timer)
 }
 function changed(){
  cancel()
  seed=41;result=null;savedId=null;medium=null
  if(!pane.hidden){clearPreview();startScreen()}
 }
 function close(){
  if(pane.hidden)return
  cancel()
  clearPreview()
  pane.hidden=true;button.setAttribute('aria-expanded','false')
  viewer.opened(false)
  button.focus({preventScroll:true})
 }
 function open(){
  pane.hidden=false;button.setAttribute('aria-expanded','true')
  viewer.opened(true)
  if(result)showResults()
  else startScreen()
 }
 function train(){
  cancel()
  const id=request,genome=viewer.specimen().source,options={seed:seed++}
  result=null
  clearPreview();startScreen()
  run.textContent='Training…';run.disabled=true
  status.textContent='Testing movement and combat…'
  const done=data=>{
   if(id!==request||pane.hidden||genome!==viewer.specimen().source)return
   cancel()
   if(data.error){
    startScreen();error.hidden=false;error.textContent=data.error
    return
   }
   result=data.result;ms=data.ms
   showResults()
  }
  async function fallback(){
   if(id!==request)return
   worker?.terminate();worker=null
   try{
    const {learn}=await import('./engine.mjs?v=1')
    if(id!==request)return
    const t=performance.now(),catalogue=learn(genome,options)
    done({result:catalogue,ms:performance.now()-t})
   }catch(e){done({error:e.message})}
  }
  timer=setTimeout(()=>done({error:'Training timed out. Try a smaller genome or retrain.'}),15000)
  try{
   worker=new Worker(new URL('./worker.mjs?v=1',import.meta.url),{type:'module'})
   worker.onmessage=e=>{if(e.data.requestId===id)done(e.data)}
   worker.onerror=e=>{e.preventDefault();fallback()}
   worker.postMessage({requestId:id,genome,options})
  }catch{fallback()}
 }
 button.onclick=open
 pane.querySelector('.close').onclick=close
 run.onclick=again.onclick=train
 byId('saveMoves').onclick=()=>{
  if(!result)return
  const file=new Blob([JSON.stringify(result,null,2)],{type:'application/json'})
  const link=document.createElement('a')
  link.href=URL.createObjectURL(file)
  link.download=result.genome.replace(/[^\w-]/g,'_')+'-moves.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 }
 return {changed,close,tick,get open(){return !pane.hidden},get playing(){return playing},get move(){return active}}
}
