import {Vector3 as V} from './three.module.min.js'
const rad=Math.PI/180,vec=(x,y,z)=>new V(x,y,z),at=(p,d,l)=>p.clone().addScaledVector(d,l),rot=(v,a,d)=>v.clone().applyAxisAngle(a,d*rad)
function match(s,i,n){
 if(!s||s==='all')return true
 if(s.includes('%')){let [a,b]=s.split('..').map(parseFloat),q=n===1?50:i*100/(n-1);return q>=a&&q<=b}
 let [r,j]=s.split('/'),[a,b]=r.split('..').map(x=>+x<0?n+(+x):+x)
 return i>=a&&i<=(b??a)&&(i-a)%(+j||1)===0
}
function parse(src){
 let kinds='seg bud vary org skin mark mus web'.split(' '),dict=Object.fromEntries(kinds.map(k=>[k,[]])),cur
 for(let raw of src.split('\n')){
  let line=raw.split('#')[0].trim();if(!line)continue
  let [k,...v]=line.split(/\s+/)
  if(k==='genome'){if(v[1]!=='lang'||v[2]!=='3')throw Error('Expected genome name followed by lang 3');dict.name=v[0];continue}
  if(k==='size'&&!cur){dict.size=+v[0];continue}
  if(kinds.includes(k)&&!(k==='skin'&&/^\s/.test(raw)&&cur&&['web','seg'].includes(cur.kind))){
   cur={kind:k,id:v.shift(),off:v[0]==='off',args:v,parts:[],where:['all']}
   if(!cur.off)dict[k].push(cur)
   continue
  }
  if(!cur)throw Error('Unknown instruction '+k)
  if(k==='part'){let id=v.shift(),n=v[0]?.startsWith('x')?+v.shift().slice(1):1;if(!Number.isInteger(n)||n<1||n>60)throw Error('Use 1–60 elements per part');let t=v.indexOf('taper'),b=v.indexOf('bulge')
   for(let j=0;j<n;j++){let u=j/Math.max(n-1,1);cur.parts.push({id,j,n,l:t<0?1:1+u*(v[t+1]-1),g:(t<0?1:1+u*(v[t+2]-1))*(1+(b<0?0:+v[b+1])*Math.sin(Math.PI*u))})}
  }else if(['where','skin','row','swap','feeds','omit'].includes(k))cur[k]=v
  else{
   if(k==='form'||k==='cover')cur[k]=v.shift()
   let o=cur[k+'F']={}
   while(v.length){let field=v.shift(),vals=[v.shift()];while(v.length&&Number.isFinite(+v[0]))vals.push(v.shift());o[field]=vals.map(x=>isFinite(+x)?+x:x)}
  }
 }
 if(!dict.name||!(dict.size>0))throw Error('Include a genome header and a positive size.')
 if(dict.bud.filter(b=>b.args[0]==='-').length!==1)throw Error('Expected one active root bud with host -')
 if(kinds.reduce((n,k)=>n+dict[k].length,0)>256)throw Error('Too many instructions')
 return dict
}
export const val=(o,k,d=0)=>o?.[k]?.[0]??d
export function grow(src,pose=true){
 let D=parse(src),chains=[],elements=[],organs=[],panels=[],steps=0
 let skin=id=>D.skin.find(s=>s.id===id)||D.skin[0]||{}
 function build(h,depth){
 if(depth>5)return
 for(let b of D.bud){
 if(b.args[0]!==h.id||!match(b.where[0],h.j,h.n))continue
 let fi=b.where.indexOf('fan'),fan=fi<0?1:+b.where[fi+1],side=depth?b.where[1]||'both':'mid'
 if(!(fan>=1&&fan<=16))throw Error('Fan count must be 1–16')
 for(let sign of ({mid:[0],left:[-1],right:[1],both:[-1,1]}[side]||[0]))for(let f=0;f<fan;f++){
 if(++steps>4096)throw Error('Too many branches')
 let vars=D.vary.filter(v=>v.args[0]===b.id&&(!v.where[1]||['any',sign===1?'right':sign===-1?'left':'mid'].includes(v.where[1]))),host=vars.filter(v=>v.where[2]!=='own'&&match(v.where[0],h.j,h.n))
 if(host.some(v=>v.omit))continue
 let adjust=k=>host.reduce((x,v)=>x+val(v.poseF,k),val(b.siteF,k,k==='around'?90:k==='along'?.5:0))
 let p=vec(0,0,0),x=vec(1,0,0),y=vec(0,1,0),z=vec(0,0,1),u=h.j/Math.max(1,h.n-1),grade=b.siteF?.grade||[1,0]
 let scale=h.unit*val(b.siteF,'scale',1)*(1+u*(grade[0]-1))*(1+Math.sin(Math.PI*u)*(grade[1]||0)),along=val(b.siteF,'along')==='P'||val(b.siteF,'along')==='A'?val(b.siteF,'along'):adjust('along'),cap=['A','P'].includes(along),lean=adjust('lean'),a=adjust('around')
 if(pose&&b.id==='lat'&&h.n>=4&&h.skin.cover==='plate')lean+=36*(2*u-1)
 if(pose&&b.id==='lat'&&D.name==='axolotl')scale*=1.37
 if(pose&&b.id==='plume'){lean=31;scale*=1.37}
 if(depth){
 let step=+(b.where[fi+3]||0),stride=+(b.where[fi+2]||0)
 if(fan>1){if(!sign&&h.median||!step&&!stride)step=(sign?180:360)/fan;a+=step*f;if(!cap)along+=stride*f}
 if(!sign&&fan===1&&h.median)a=a<=90?0:180
 let s=(sign||1)*(h.mirror||1),angle=a*rad
 let outward=h.y.clone().multiplyScalar(Math.cos(angle)).addScaledVector(h.z,Math.sin(angle)*s)
 let r=1/Math.hypot(Math.cos(angle)/h.H,Math.sin(angle)/h.W)
 p=at(h.p,h.x,h.L*(cap?+(along==='P'):along))
 if(cap){
 let dir=along==='P'?1:-1
 x=h.x.clone().multiplyScalar(dir*Math.cos(lean*rad)).addScaledVector(outward,Math.sin(lean*rad))
 p.addScaledVector(outward,r*Math.sin(lean*rad)*.72)
 y=outward.clone().multiplyScalar(Math.cos(lean*rad)).addScaledVector(h.x,-dir*Math.sin(lean*rad))
 }else{
 p.addScaledVector(outward,r*(1-val(b.siteF,'depth'))*.87)
 x=rot(outward,h.x,adjust('cant')*s).multiplyScalar(Math.cos(lean*rad)).addScaledVector(h.x,Math.sin(lean*rad))
 y=h.x.clone().multiplyScalar(-Math.cos(lean*rad)).addScaledVector(outward,Math.sin(lean*rad))
 }
 z=x.clone().cross(y).normalize();y=rot(z.clone().cross(x),x,adjust('roll')*s);z=x.clone().cross(y)
 }
 let c={id:b.id,row:b.row?.[0]||b.id,sign,f,h,es:[],angle:a,along,depth},tim=b.timeF,bt=h.time+(1-h.time)*val(tim,'onset',depth?.1:0)
 for(let [k,part] of b.parts.entries()){
 let time=bt+(1-bt)*val(tim,'span',.4)*k/b.parts.length,m=Math.min(1,(1-time)/val(tim,'grow',.25));if(m<.15)break
 let id=part.id,unit=scale*m,len=part.l,g=part.g,flat=1,bend=0
 for(let v of [...host,...vars.filter(v=>v.where[2]==='own'&&match(v.where[0],k,b.parts.length))]){
 unit*=val(v.sizeF,'scale',1);len*=val(v.sizeF,'len',1);g*=val(v.sizeF,'girth',1);flat*=val(v.sizeF,'flat',1);bend+=val(v.poseF,'bend')
 for(let j=0;j<v.swap?.length;j+=2)if(v.swap[j]===id)id=v.swap[j+1]
 }
 let seg=D.seg.find(s=>s.id===id);if(!seg)throw Error('Missing segment '+id)
 let sh=seg.shapeF,L=unit*len*val(sh,'len',1),w=(sh?.w||[.3]).map(v=>v*unit*g),height=(sh?.h||sh?.w||[.3]).map(v=>v*unit*g*flat)
 if(pose&&D.name==='axolotl'){
 if(id==='skull'){w=w.map((q,i)=>q*(i?1.5:2.5));height=height.map(q=>q*1.42);L*=1.42}
 if(id==='trunk'){w=w.map(q=>q*1.22);height=height.map(q=>q*1.23)}
 if(id==='caudal')height=height.map(q=>q*(1.11+.52*Math.sin(k*.49)))
 }
 if(pose){
 if(id==='trunk'&&h.id==='-'&&part.n<=8){
 let swell=Math.sin(Math.PI*(part.j+.28)/part.n),a=seg.skin?.[0]
 let factor=1+.33*swell
 if(D.name==='reedwalker'||D.name==='reedwalker-x-veil')factor+=.32*swell
 if(D.name==='lockjaw')factor+=.58*swell
 w=w.map(q=>q*factor);height=height.map(q=>q*factor)
 }
 if(id==='jawrod') {w=w.map((q,i)=>q*[2,2.25,1.6,.9][i]);height=w;L*=1.32}
 if(id==='clawrod'){w=[.75,1.1,2.1,1.65].map(v=>w[0]*v);height=w}
 if(id==='platesrod'){w=[.6,1,1,.03].map(v=>v*unit*.57);L*=1.85}
 if(id==='thigh'){w=[1.1,1.26,1.1,.8].map(v=>v*w[0]);height=w}
 if(id==='shin'){w=[1,.94,.68,.49].map(v=>v*w[0]);height=w}
 }
 let last=c.es.at(-1),rest=seg.jointF?.rest||[],arc=last?.seg.shapeF?.arc||[],flex=(rest[0]||0)+(arc[0]||0)+bend,swing=(rest[1]||0)+(arc[1]||0)
 if(pose){
 if(!depth&&b.parts.length>=10&&!arc[0])swing=13*Math.sin(k*.49)
 if(id==='caudal'&&!arc[0]){swing=10*Math.cos(k*.58);flex=5*Math.cos(k*.71)}
 if(id==='arm'||id==='streamerrod'){flex=9*Math.sin(k*.84+f*1.9);swing=10*Math.sin(k*.65+f)}
 if(id==='shin')flex+=17
 if(!depth&&id==='trunk'&&part.n<=8&&!arc[0]&&part.n>2)flex=(k===1?11:-21/(part.n-1))
 if(id==='arm')swing*=1.9
 if(D.name==='first-drift')flex=[0,31,-52,42,-39][k]||0
 if(id==='plumerod')flex=12
 if(D.name==='axolotl'){
 if(!depth){swing=[0,13,9,-10,-17][k]||0;flex=k===1?-7:4}
 if(id==='caudal'){swing=[0,-20,-19,-5,18,24,23][k];flex=5}
 }
 }
 if(last||bend){x=rot(x,z,flex);y=rot(y,z,flex);x=rot(x,y,swing);z=rot(z,y,swing);y=rot(y,x,(arc[2]||0)+(rest[2]||0));z=x.clone().cross(y)}
 let e={...part,id,unit,L,w,height,W:Math.max(...w),H:Math.max(...height),p,x,y,z,end:at(p,x,L),seg,skin:skin(seg.skin?.[0]),c,time,median:!depth||h.median&&!sign&&fan===1,mirror:sign||h.mirror}
 if(!(L>0&&e.W>0&&e.H>0&&isFinite(L+e.W+e.H)))throw Error('Invalid dimensions on '+id)
 if(elements.length>=256)throw Error('Body exceeds 256 sections')
 elements.push(e);c.es.push(e);p=e.end
 for(let o of D.org)if(o.args[1]===id&&match(o.where[0],e.j,e.n)){
 for(let S of ({both:[-1,1],left:[-1],right:[1]}[o.where[1]]||[0])){
 let A=val(o.siteF,'around')*rad,dir=y.clone().multiplyScalar(Math.cos(A)).addScaledVector(z,(S||1)*Math.sin(A)),R=1/Math.hypot(Math.cos(A)/e.H,Math.sin(A)/e.W)
 organs.push({o,e,S,dir,R,pos:at(at(e.p,x,L*val(o.siteF,'along',.5)),dir,R*(1-val(o.siteF,'depth',.5)))})
 }}
 }
 if(c.es.length){chains.push(c);for(let e of c.es)build(e,depth+1)}
 }}
 }
 build({id:'-',j:0,n:1,unit:D.size,time:0,mirror:1},0)
 if(!elements.length)throw Error('No segments grew')
 for(let w of D.web){
 let mode=val(w.spanF,'to','next'),groups=new Map()
 for(let c of chains.filter(c=>w.args[0].split(',').includes(c.row))){
 let key=mode==='next'?chains.indexOf(c.h.c)+'/'+c.sign:elements.indexOf(c.h)
 if(!groups.has(key))groups.set(key,[]);groups.get(key).push(c)
 }
 for(let group of groups.values()){
 if(mode==='next')group.sort((a,b)=>elements.indexOf(a.h)-elements.indexOf(b.h))
 if(mode==='ring')group.sort((a,b)=>a.angle*(a.sign||1)-b.angle*(b.sign||1))
 group.forEach((a,i)=>{let b=mode==='ring'&&group.length>=3?group[(i+1)%group.length]:mode==='mirror'?group.find(c=>c.sign===-a.sign&&c.f===a.f&&a.sign===1):mode==='next'?group[i+1]:null
 if(b||['host','free'].includes(mode))panels.push({a,b,w,mode,skin:skin(w.skin?.[0])})})
 }}
 return {D,chains,elements,panels,organs,pose}
}
