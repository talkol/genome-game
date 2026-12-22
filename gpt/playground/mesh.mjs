import {rig} from './motion.mjs?v=58'
import * as T from './three.module.min.js'
import {val} from './grow.mjs?v=58'
const vec=(...v)=>new T.Vector3(...v),pi=Math.PI,at=(p,d,l)=>p.clone().addScaledVector(d,l),hsl=(h,s,l)=>new T.Color().setHSL(h/360,s,l),lerp=T.MathUtils.lerp
export function body(g,smooth=true,blend=.55){
 smooth=smooth&&blend>0;let anchor=null
 const root=new T.Group(),cache=new Map(),unit=g.D.size
 function material(s={},special=0,color=null,target='',web=false){
 let t=s.toneF,mark=g.D.mark.find(m=>m.args[0]===target||m.args[0]===s.id),m=mark?.inkF
 let base=color||hsl(val(t,'hue',160),val(t,'sat',.32),val(t,'lum',.6)),ink=hsl(val(m,'hue',20),val(m,'sat',.56),val(m,'lum',.28))
 let pat=(!special&&mark)?['','spot','blotch','stripe','ring','gradient','edge','eyespot'].indexOf(mark.form):0
 let key=[s.id,special,base.getHex(),pat,target,web].join('/')
 if(cache.has(key))return cache.get(key)
 let mat=new T.ShaderMaterial({uniforms:{base:{value:base},ink:{value:ink},kind:{value:special},pat:{value:pat},freq:{value:val(mark?.formF,'count',4)},width:{value:val(mark?.formF,'width',.25)},alpha:{value:val(m,'alpha',1)},style:{value:0},clear:{value:val(s.coatF,'clear')},detail:{value:1},sheet:{value:+web},gloss:{value:val(s.coatF,'gloss',.1)},unit:{value:unit},rim:{value:1}},
 vertexShader:vert,fragmentShader:frag,side:web?T.DoubleSide:T.FrontSide})
 cache.set(key,mat);return mat
 }
 function add(geo,mat){let obj=new T.Mesh(geo,mat);obj.anchor=anchor;obj.geometry.setAttribute("restPos",geo.attributes.position);root.add(obj);return obj}
 function ball(p,r,mat,s=1){let o=add(new T.SphereGeometry(1,24,16),mat);o.scale.set(r*s,r,r);o.position.copy(p);return o}
 function thread(points,r,mat){return add(new T.TubeGeometry(new T.CatmullRomCurve3(points),12,r,7,false),mat)}
 function grid(n,m,point,mat,closed=false){
 let pos=[],uv=[],idx=[],geo=new T.BufferGeometry()
 for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
 let id=j*(n+1)+i;pos.push(...point(i/n,j/m,j).toArray());uv.push(i/n,j/m)
 if(i*j)idx.push(id-n-2,id-n-1,id,id-n-2,id,id-1)
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals()
 let norm=geo.attributes.normal
 if(closed)for(let j=0;j<=m;j++){
 let a=j*(n+1),b=a+n,v=vec().fromBufferAttribute(norm,a).add(vec().fromBufferAttribute(norm,b)).normalize()
 for(let i of [a,b])norm.setXYZ(i,...v.toArray())
 }
 return add(geo,mat)
 }
 function tube(es,c){
 let first=es[0],last=es.at(-1),rings=[],head=first.id==='skull',tail=c.id==='tip',shell=first.skin.cover==='plate',N=c.depth?18:36
 function sample(e,t,k){let v=e[k],a=t*(v.length-1),i=Math.floor(a);return lerp(v[i],v[i+1]??v[i],a-i)}
 function ring(e,t,r=1,off=0){
 let p=at(e.p,e.x,t*e.L+off)
 if(g.pose&&e.id==='jawrod')p.addScaledVector(e.y,e.L*.27*Math.sin(pi*t))
 if(g.pose&&e.id==='platesrod')p.addScaledVector(e.y,-e.L*.27*t*t)
 rings.push({e,t,p,y:e.y,z:e.z,w:sample(e,t,'w')*r,h:sample(e,t,'height')*r,sq:2/val(e.seg.shapeF,'sq',2)})
 }
 for(let j=0;j<5;j++){let a=(j+.02)*pi/10;ring(first,0,Math.sin(a),-Math.cos(a)*Math.min(first.W,first.L)*.42)}
 for(let [i,e] of es.entries()){
 for(let j=0;j<8;j++){
 let t=j/8,r=1
 if(shell)r*=1-.09*Math.pow(Math.cos(t*pi),8)
 if(head&&i===0)r*=1+.28*Math.sin(t*pi)
 if(head&&i>0&&e.id!=='caudal')r*=1+.1*Math.sin(pi*i/es.length)
 if(g.pose&&e.id==='jawrod'){r*=1+.5*Math.sin(t*pi)}
 if(!c.depth&&i===es.length-1&&g.chains.some(q=>q.h===e&&q.id==='tip'))r*=1-.31*t*t
 if(c.depth&&!tail&&es.length>1)r*=1-.08*Math.sin(t*pi)
 ring(e,t,r)
 }}
 for(let j=0;j<=5;j++){let a=j*pi/10;ring(last,1,Math.max(.003,Math.cos(a)),Math.sin(a)*Math.min(last.W,last.L)*.52)}
 if(smooth)for(let pass=0;pass<Math.ceil(17*blend**1.65);pass++)rings=rings.map((r,i)=>{
 if(i<2||i>=rings.length-2)return r
 let a=rings[i-1],b=rings[i+1],q={...r}
 for(let k of ['w','h'])q[k]=lerp(r[k],(a[k]+b[k])*.5,Math.min(.49,blend*3))
 for(let k of ['p','y','z'])q[k]=r[k].clone().multiplyScalar(.5).addScaledVector(a[k],.25).addScaledVector(b[k],.25)
 return q})
 let surface=grid(N,rings.length-1,(u,v,j)=>{
 let r=rings[j],a=u*2*pi+pi,sp=x=>Math.sign(x)*Math.abs(x)**r.sq
 return at(at(r.p,r.y,r.h*sp(Math.cos(a))),r.z,r.w*sp(Math.sin(a)))
 },material(first.skin),true)
 surface.bindings=rings.map(({e,t})=>{
  let i=es.indexOf(e),adj=es[i+(t<.5?-1:1)]||e
  let f=smooth?.5*Math.max(0,1-Math.min(t,1-t)/(.12+.36*blend)):0
  return [e,adj,f,N+1]
 })
 }
 let merge=g.chains.find(c=>smooth&&c.id==='tip'&&c.h===g.chains[0].es.at(-1)&&c.along==='P'&&c.es[0].x.dot(c.h.x)>.99&&c.es[0].skin===c.h.skin)
 for(let c of g.chains){
 let batch=[]
 for(let e of c===merge?[]:merge&&!c.depth?[...c.es,...merge.es]:c.es){if(batch.length&&(!smooth||e.skin!==batch[0].skin)){tube(batch,c);batch=[]}batch.push(e)}if(batch.length)tube(batch,c)
 c.line=new T.CatmullRomCurve3([c.es[0].p,...c.es.map(e=>e.end)])
 }
 for(let {w,mode,a,b,skin} of g.panels){
 let from=val(w.spanF,'from'),end=val(w.spanF,'upto',1),reach=val(w.spanF,'reach',.5)*a.line.getLength(),sag=val(w.spanF,'slack',.3)
 let webMesh=grid(24,28,(u,v)=>{
 let t=T.MathUtils.clamp(lerp(from,end,v),0,1),p=a.line.getPointAt(t),q=b?b.line.getPointAt(t):mode==='host'?at(a.es[0].p,a.h.x,reach*t):at(p,a.es[Math.min(a.es.length-1,Math.floor(t*a.es.length))].y,reach*Math.cos(val(w.spanF,'around')*pi/180)).addScaledVector(a.es[Math.min(a.es.length-1,Math.floor(t*a.es.length))].z,-reach*Math.sin(val(w.spanF,'around')*pi/180))
 return p.lerp(q,u).addScaledVector(a.h.y,-sag*.32*Math.sin(pi*u)*Math.sin(pi*v)*a.line.getLength())
 },material(skin,0,null,w.id,true))
 const rail=(c,t)=>c.es[Math.min(c.es.length-1,Math.floor(c.line.getUtoTmapping(t)*c.es.length))]
 webMesh.bindings=[]
 for(let j=0;j<=28;j++){
  let t=T.MathUtils.clamp(lerp(from,end,j/28),0,1),A=rail(a,t),B=b?rail(b,t):mode==='host'?a.h:A
  for(let i=0;i<=24;i++)webMesh.bindings.push([A,B,i/24,1])
 }
 }
 const color=(hex,kind=1)=>material({},kind,new T.Color(hex).convertLinearToSRGB())
 for(let {o,e,pos,R,dir,S} of g.organs){
 anchor=e;let type=o.args[0]
 if(['gut','gill','heart','brain','lung','sac','zap','store','ganglion','float','gland'].includes(type)){
 let r=Math.min(e.W,e.H,e.L)*Math.cbrt(val(o.bodyF,'vol',.05))*.81
 let mesh=ball(pos,r,color(({brain:0xffc582,gut:0xff8659,heart:0xff3645,lung:0x64ffd8,gill:0x68ead3,zap:0xeacaff})[type]||0xfab8ed,3))
 mesh.scale.x=type==='gut'?e.L*.55:r*1.12
 mesh.quaternion.setFromUnitVectors(vec(1,0,0),e.x);mesh.userData.internal=true;mesh.visible=false;mesh.renderOrder=4
 }
 if(type==='eye'){
 let r=Math.min(e.W,e.H,e.L)*.32
 let p=at(at(e.p,e.x,e.L*val(o.siteF,'along',.35)),dir,R*(1-.4*val(o.siteF,'depth')))
 ball(p,r*1.12,color(0x673834))
 ball(at(p,dir,r*.18),r,color(0xef9944,2))
 ball(at(p,dir,r*.39),r*.83,color(0x241b2b,2))
 ball(at(at(at(p,dir,r*1.11),e.y,r*.24),e.x,-r*.2),r*.16,color(0xfff9dd,3))
 }else if(type==='lamp'){ball(pos,R*.89,color(0x96fff2,3))}
 else if(type==='mouth'){
 let w=e.w[0],h=e.height[0],P=[]
 for(let i=-10;i<=10;i++){let t=i/10;P.push(at(at(at(e.p,e.z,w*t*.91),e.y,h*(.14*t*t-.22)),e.x,-.43*Math.min(e.W,e.L)*Math.sqrt(1-.83*t*t-.04)))}
 thread(P,Math.min(w,h)*.05,color(0x653337))
 }
 }
 // Fine secondary filaments are drawn on the exposed gill branches.
 for(let c of g.chains.filter(c=>c.id==='plume')){
 let e=c.es[0]
 for(let side of [-1,1])for(let j=0;j<23;j++){
 let t=.13+j*.037,p=c.line.getPointAt(t),dir=c.line.getTangentAt(t),len=e.L*(.34+.24*Math.sin(t*3.14)+.05*Math.cos(j*12.3))*(1-t*.38)
 let fin=e.y.clone().addScaledVector(e.z,.62*c.sign).normalize();let q=at(at(p,fin,len*side),dir,len*.82),mid=at(at(p,fin,len*.7*side),dir,len*.2)
 let geo=new T.TubeGeometry(new T.CatmullRomCurve3([p,mid,q]),5,e.W*(.25-.1*t),5,false)
 anchor=c.es[Math.min(c.es.length-1,Math.floor(t*c.es.length))];add(geo,material(e.skin))
 }}
 let box=new T.Box3().setFromObject(root,true),size=box.getSize(vec()),center=box.getCenter(vec())
 root.position.copy(center).negate();let pivot=new T.Group();pivot.add(root);pivot.scale.setScalar(2/Math.max(...size.toArray()))
 return {pivot,cache,size,animate:rig(g,root)}
}
const vert=`
attribute vec3 restPos;
varying vec3 N,P; varying vec2 U;
void main(){
 N=normalMatrix*normal; P=restPos; U=uv;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const frag=`
varying vec3 N,P; varying vec2 U;
uniform vec3 base,ink;
uniform float pat,style,kind,clear,gloss,alpha,width,detail,sheet,freq,unit,rim;
float hash(vec3 v){v=fract(v*vec3(.1031,.11369,.13787));v+=dot(v,v.yzx+19.19);return fract((v.x+v.y)*v.z);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+1.),f.x),f.y),f.z);}
void main(){
 vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.),p=P/unit,c=base;
 float a=noise(p*4.),b=noise(p*21.),d=noise(p*53.),mark=0.;
 float y=U.y,x=U.x;
 if(pat==1.)mark=smoothstep(.745,.795,noise(p*freq*1.53))*.68+smoothstep(.81,.86,b)*.5;
 if(pat==2.)mark=smoothstep(.58,.63,noise(p*freq*.43)+b*.09);
 if(pat==3.)mark=1.-smoothstep(width*.43,width*.53,abs(fract((x+.03*a)*freq)-.5));
 if(pat==4.)mark=1.-smoothstep(width*.43,width*.53,abs(fract(y*freq)-.5));
 if(pat==5.)mark=smoothstep(.33,1.,y);
 if(pat==6.)mark=smoothstep(.68,.73,y+.09*a);
 if(pat==7.){float r=length(vec2(x-.5,y-.65)*vec2(1.,1.5));mark=1.-smoothstep(.20,.22,r);if(r<.104)c=vec3(.19,.15,.23),mark=0.;}
 c=mix(c,ink,clamp(mark,0.,1.)*alpha);
 if(sheet>.5){float vein=abs(fract(x*6.+.26*sin(y*4.+x*7.))-.5);c*=.94+.06*cos(x*38.)-.18*(1.-smoothstep(.0,.018,vein));}
 if(kind<.5)c+=detail*(.09*(a-.5)+.064*(b-.5)+.052*(d-.5));
 float l=dot(n,normalize(vec3(-.48,.75,.54))),edge=pow(1.-abs(n.z),2.),shine=max(0.,dot(n,normalize(vec3(-.38,.55,1.))));
 float light=.48+.52*l;
 vec3 shadow=c*vec3(.58,.48,.57)+vec3(.06,.034,.075);
 vec3 col=mix(shadow,c*1.03+vec3(.05,.034,.014),light);
 if(style==0.){
 float band=.38*smoothstep(-.19,-.16,l)+.32*smoothstep(.34,.375,l)+.13*smoothstep(.79,.81,l)+light*.17;
 col=mix(shadow,c*1.04+vec3(.055,.037,.02),band);
 col+=vec3(1.,.88,.69)*smoothstep(.958,.963,shine)*(.08+.24*clear);

 }else if(style==1.){
 col+=pow(shine,26.)*(.17+.4*gloss)+pow(shine,120.)*.23;
 col+=vec3(.23,.08,.04)*pow(1.-max(l,0.),2.)*max(0.,n.z);
 }else if(style==2.){
 col=mix(vec3(.42,.28,.23),vec3(1.,.94,.83),light)+pow(shine,16.)*.1;
 }else if(style==3.){
 col=vec3(.035,.065,.15)+c*.21*light+vec3(.12,.98,.84)*(mark*.78+edge*.79)+vec3(.22,.32,.55)*pow(shine,6.);
 }else{
 col=vec3(.02,.12,.18)+vec3(.28,.79,.94)*(.19+edge+mark*.4);
 }
 col+=rim*edge*vec3(.18,.17,.105);
 if(kind==2.&&style!=2.)col+=pow(shine,55.)*.7;
 if(kind==3.&&style!=2.)col=base;
 float opacity=style==4.?(kind==3.?1.:.37):(1.-clear*.37-sheet*.14);
 gl_FragColor=vec4(col,opacity);
}`

