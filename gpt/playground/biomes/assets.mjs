// Procedural triangle assets, Y up. All sizes below are in terrain units.
import {Vector3 as V, IcosahedronGeometry,Quaternion} from '../three.module.min.js'
import {landscape,regions,mix,rng,clamp} from './regions.mjs'
const {PI,sin,cos,abs,hypot}=Math,TAU=PI*2
const sphere=[0,1].map(d=>new IcosahedronGeometry(1,d).attributes.position)
export function makeWorld(id){
 const land=landscape(id),{field,height,bridge}=land,colors=regions[id].colors
 const random=rng((id+11)*7263),between=(a,b)=>a+random()*(b-a),pick=a=>a[Math.floor(random()*a.length)]
 const vertices=[],obstacles=[],lights=[],ripples=[]
 let ax=0,az=0,ay=0,cs=1,sn=0,size=1
 function at(x,z,s=1,a=random()*TAU,y=height(x,z)){
  ax=x;az=z;ay=y;cs=cos(a)*s;sn=sin(a)*s;size=s
 }
 const p=(x,y,z)=>new V(ax+x*cs-z*sn,ay+y*size,az+x*sn+z*cs)
 function tri(a,b,c,color,mode=0){vertices.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z,color,mode)}
 function quad(a,b,c,d,color,mode){tri(a,b,c,color,mode);tri(a,c,d,color,mode)}
 function lump(x,y,z,w,h,d,col,detail=0,tilt=0,mode=0){
  const g=sphere[detail],origin=p(x,y,z),co=cos(tilt),si=sin(tilt)
  const v=i=>{const u=g.getX(i)*w,v=g.getY(i)*h,k=g.getZ(i)*d,l=u*co-v*si;return new V(l*cs-k*sn,(v*co+u*si)*size,l*sn+k*cs).add(origin)}
  for(let i=0;i<g.count;i+=3)tri(v(i),v(i+1),v(i+2),col,mode)
 }
 // Sweep irregular tapered profiles along an arbitrary 3D branch.
 function branch(sequence,col,n=7,mode=0){
  let last,prev
  for(let i=0;i<sequence.length;i++){
   const [x,y,z,r]=sequence[i],center=p(x,y,z)
   const dir=p(...sequence[Math.min(i+1,sequence.length-1)]).sub(p(...sequence[Math.max(i-1,0)])).normalize()
   const side=prev||new V(1,0,0).applyQuaternion(new Quaternion().setFromUnitVectors(new V(0,1,0),dir))
   const other=dir.clone().cross(side).normalize()
   prev=other.clone().cross(dir).normalize()
   const ring=[]
   for(let j=0;j<n;j++){
    const a=j*TAU/n
    ring.push(center.clone().addScaledVector(prev,r*size*cos(a)).addScaledVector(other,r*size*sin(a)))
   }
   if(last)for(let j=0;j<n;j++){
    const k=(j+1)%n
    quad(last[j],last[k],ring[k],ring[j],Array.isArray(col)?col[i-1]:col,mode)
   }
   if((i===0||i===sequence.length-1)&&r)for(let j=0;j<n;j++)tri(center,ring[j],ring[(j+1)%n],Array.isArray(col)?col[i?i-1:0]:col,mode)
   last=ring
  }
 }
 function flare(x,y,z,r,color){
  const a=p(x,y,z);lights.push([a.x,a.y,a.z,r*size,color])
 }
 function leaves(x,y,z,count,w,h,c){
  for(let i=0;i<count;i++){
   const a=i*TAU/count,l=between(.66,1.22),u=w*cos(a)*l,v=w*sin(a)*l
   const b=p(x,y,z),t=p(x+u,y+h*l,z+v),m=p(x+.43*u,y+h*l*.8,z+.43*v)
   const left=p(x+.48*u-.19*v,y+h*l*.56,z+.48*v+.19*u),right=p(x+.48*u+.19*v,y+h*l*.56,z+.48*v-.19*u)
   quad(b,left,t,m,c);quad(b,m,t,right,mix(c,0xffffb0,.22))
  }
 }
 function canopy(giant=false){
  const bark=giant?0x784431:0x632939
  branch([[0,-.22,0,.55],[-.15,.45,0,.31],[.17,1.68,-.1,.245],[0,2.45,0,.18],[.17,3,0,.08]],bark,9)
  for(let i=0;i<6;i++){
   const a=TAU*i/6,x=cos(a),z=sin(a),y=between(1.94,2.65)
   branch([[0,.64,0,.2],[x*.44,.12,z*.4,.16],[x,-.14,z,.035]],bark,5)
   branch([[.08,1.2,0,.16],[.6*x,y-.47,z*.6,.11],[x*1.04,y,z,.07]],bark,6)
   const red=pick(giant?[0x448244,0x96a636,0xe4a632]:[0xcd3530,0xc21d31,0xe75127,0xeb6840])
   lump(x,y,z,1.04,.39,.96,red,1)
   lump(x*.82,y+.21,z*.82,.67,.34,.71,mix(red,0xffbe4e,.21))
   if(i%2===0)branch([[1.42*x,y,1.42*z,.023],[1.47*x,y-.87,1.42*z,.016],[1.42*x,y-1,1.36*z,0]],0xa88633,4)
  }
  lump(.1,2.95,0,1.4,.55,1.36,giant?0xd1bd39:0xfa5430,1)
  lump(.19,3.29,.06,.84,.23,.92,giant?0xffce40:0xff873c)
 }
 function mushroom(){
  const cap=pick([0xdb459e,0xad65f7,0xe074ca,0x6750c3])
  branch([[0,-.12,0,.48],[-.18,.53,0,.26],[.05,1.31,.05,.19],[.1,1.58,0,.52]],0xffcaab)
  branch([[.1,1.49,0,.34],[.1,1.63,0,1.22],[.1,1.76,0,1.28],[.06,2.13,0,.8],[-.05,2.31,0,.44],[0,2.36,0,.06]],[0xffbb98,0xffeda6,cap,cap,mix(cap,0xffffff,.23)],13)
  for(let j=0;j<9;j++){
   let a=j*TAU/9
   lump(.08+.89*cos(a),2.07,.89*sin(a),.112,.085,.105,0xffeca1,0,0,2)
  }
  flare(0,1.74,0,1.52,0xff93df)
 }
 function coral(){
  const c=pick([0xff8666,0xff6684,0xffb04d,0xc484f3])
  for(let j=-2;j<=2;j++){
   const a=j*.32,y=1.87-.23*abs(j)
   branch([[0,-.1,0,.17],[a,.65,0,.134],[a*1.6,y-.44,.2*a,.085],[a*1.9,y,.1,.035]],c,6)
   for(let k of [-1,1]){
    const end=a*1.91+k*.22
    branch([[a*1.54,y-.5,.22*a,.06],[end,y-.26,.23*k,.055],[end,y+.06,.25*k,.03]],c,5)
    lump(end,y+.065,.25*k,.067,.115,.072,0xffe6a7,0,0,2)
   }
  }
  for(let j=0;j<3;j++)lump(.27*j,.39,.41,.15,.54,.15,0xffb449,0,between(-.5,.5))
 }
 function mesa(){
  let h=between(.8,1.45)
  branch([[0,-.42,0,1.58],[0,.35,0,1.18],[0,.65,0,1.1],[.04,1*h,0,.85],[.2,1.46*h,0,.7],[.21,1.63*h,0,.97],[.21,1.74*h,0,.85]],[0xb25831,0xe48a42,0xbe522d,0xae4829,0xda6e39,0xfbb85c],9)
  lump(.1,1.77*h,.16,.52,.13,.36,0xffcd83)
 }
 function bloom(){
  branch([[0,-.16,0,.22],[.15,.85,0,.095],[0,1.56,0,.09]],0x477e93)
  leaves(0,0,0,9,.83,.75,0x48b3ba)
  const c=pick([0xff6792,0xe94782,0xff8068,0xdf67c6])
  leaves(0,1.46,0,9,1.29,.31,c);leaves(0,1.5,0,7,.84,.64,mix(c,0xffefa6,.34))
  lump(0,1.81,0,.35,.31,.35,0xffbd31,1,0,2);flare(0,1.9,0,.67,0xffec85)
 }
 function column(){
  for(let i=0;i<8;i++){
   const x=i?cos(i*TAU/7)*.71:0,z=i?sin(i*TAU/7)*.71:0,y=i?between(.41,1.83):2.54
   branch([[x,-.17,z,.47],[x,y-.19,z,.425],[x,y,z,.36]],[0x333044,0x675568],6)
   if(i%3===0)branch([[x,y,z,.23],[x,y+.022,z,.17]],0xff792e,6,2)
  }
 }
 function bones(){
  const c=0xffe5ae
  for(let i=-3;i<=3;i++){
   const z=i*.48,f=1-.042*i*i
   lump(0,.22,z,.31,.32,.33,c)
   for(const k of [-1,1])branch([[0,.21,z,.17],[k*.88*f,.27,z,.15],[k*1.45*f,.92*f,z,.136],[k*1.36*f,1.64*f,z,.11],[k*.87*f,2*f,z,.067],[k*.66*f,2.12*f,z,.008]],c)
  }
  lump(0,.55,-2.2,.82,.72,.86,0xf8dfae,1)
  lump(0,.28,-2.9,.49,.42,.53,0xffedb6)
  for(let k of [-1,1]){
   lump(.47*k,.94,-2.57,.22,.17,.27,0x60352b,1)
   branch([[.4*k,.74,-2,.27],[.94*k,1.08,-1.75,.17],[1.12*k,1.5,-1.2,0]],c)
  }
 }
 function wind(){
  branch([[0,-.2,0,.31],[-.16,.97,0,.12],[0,1.89,0,.055]],0x815432)
  for(let i=0;i<5;i++){
   const a=i*TAU/5
   lump(.51*cos(a),1.84,.51*sin(a),.76,.48,.66,i%2?0xf79356:0xffbf62,1)
  }
  lump(0,2.24,0,.59,.42,.64,0xffdf93,1)
  leaves(0,.1,0,8,.85,.42,0x62a74a)
 }
 function pitcher(){
  leaves(0,.03,0,11,1.22,.59,0x95bd29)
  for(let i=-1;i<=1;i++){
   const x=.58*i,y=i?1.17:1.88
   branch([[x*.58,.01,0,.15],[x,.56,0,.33],[x,y-.24,.1,.228],[x,y,.1,.42],[x,y+.07,.1,.38]],[0x749627,0x96aa22,0xda4d37,0xffb146],9)
   lump(x,y+.076,.1,.29,.03,.29,0x501a32,1)
   lump(x,y+.26,.38,.36,.12,.32,0xfa6338,1)
  }
 }
 function crystal(){
  for(let j=0;j<7;j++){
   const a=j*TAU/6,x=j?cos(a)*.56:0,z=j?sin(a)*.56:0,y=j?between(.7,2.21):3.1
   const col=pick([0x8065fe,0x47cfee,0xb168ff,0xff87dd])
   branch([[x,-.14,z,.35],[x*1.65,y*.72,z*1.65,.36],[x*1.93,y,z*1.93,0]],[col,mix(col,0xf1ffff,.54)],5)
   if(j%3===0)flare(x*1.9,y,z*1.9,.69,col)
  }
 }
 function pore(){
  for(let i=0;i<4;i++){
   const x=i?cos(i*TAU/3)*.77:0,z=i?sin(i*TAU/3)*.77:0,y=i?.78:1.55,r=i?.45:.71
   branch([[x,-.18,z,r*1.3],[x,y*.62,z,r*.67],[x,y*.91,z,r],[x,y,z,r*.77],[x,y*.57,z,r*.41]],[0xa63560,0xf66d66,0xffbb88,0x771d4f],12)
   lump(x,y*.61,z,r*.47,.05,r*.47,0x420d3a);flare(x,y,z,.55,0xff5a61)
  }
 }
 const props=[canopy,mushroom,coral,mesa,bloom,column,bones,wind,pitcher,crystal,pore,()=>canopy(true)]
 // Tessellate continuous terrain. Mode 1 is open water, mode 2 self-lit rock.
 const res=136,extent=22,step=2*extent/res
 let last=[]
 for(let i=0;i<=res;i++){
  const row=[]
  for(let j=0;j<=res;j++){
   const x=j*step-extent+between(-.09,.09),z=i*step-extent+between(-.09,.09)
   const [y,e]=field(x,z)
   const a=new V(x,y+(e>0?between(-.039,.039):0),z)
   row.push(a)
   if(i&&j){
    for(const [b,c] of [[last[j],last[j-1]],[last[j-1],row[j-1]]]){
     const X=(x+b.x+c.x)/3,Z=(z+b.z+c.z)/3
     const [,dist]=field(X,Z),sea=dist<0
     if(id===7&&sea&&Math.max(y,b.y,c.y)<0)continue
     let col=land.color(X,Z,dist),mode=sea?1:3
     if(id===7&&Math.min(y,b.y,c.y)<0){col=pick([0x936044,0xb77e4a,0x855545,0xd69758]);mode=0}
     if(sea&&id===5)mode=2
     tri(a,b,c,mix(col,random()>.52?0xffffff:0x000000,random()*(sea?.062:.046)),mode)
    }
   }
  }
  last=row
 }
 if(id===7){
  // Two orthogonal sets of bridges between the nine islands.
  for(const k of [-10.6,0,10.6])for(let a of [0,PI/2]){
   at(a?k:0,a?0:k,1,a,1.12)
   for(let t=-10;t<=10;t+=.29){
    const mid=p(t,0,0)
    if(field(mid.x,mid.z)[1]>1.35)continue
    const w=between(1.05,1.16)
    quad(p(t,0,-w),p(t+.27,0,-w),p(t+.27,0,w),p(t,0,w),pick([0xd38b42,0xe7aa55,0xffce83]))
    for(let side of [-1,1]){
     if(Math.round(t/.29)%4===0)branch([[t,-.18,side,.068],[t,.49,side,.066]],0x835433,5)
     branch([[t,.34,side,.028],[t+.3,.34,side,.028]],0xffefb3,4)
    }
   }
  }
 }
 const groundEnd=vertices.length
 // A signature root network and branching circulatory channels.
 if(id===10||id===11){
  for(let i=0;i<19;i++){
   const angle=i*TAU/19,pts=[],x0=id===11?-8:0,z0=id===11?-7:0
   const thick=id===11?.41:.109
   for(let j=0;j<42;j++){
    const a=angle+.085*sin(j*.47+i),r=(id===11?.9:3)+j*.46
    const x=x0+r*cos(a),z=z0+r*sin(a)
    const w=thick*(1-j/43)
    pts.push([x,height(x,z)-.026,z,w])
    if(id===11&&w>.16&&j%2===0&&hypot(x,z)>2.6)obstacles.push([x,z,w])
    if(j%7===0&&id===10)lump(x,height(x,z),z,w*1.9,w*1.3,w*2.1,0xff9884)
   }
   branch(pts,id===11?0x8b5125:pick([0xff807c,0xffb698,0x882047]),6)
  }
 }
 // First reserve prominent landmarks. Then scatter outcrops around the
 // open spawn and sightlines, with collision envelopes in ground space.
 const placements=[[-5,-4,1.16],[4.7,-3.5,.94],[-5.1,3.8,.88],[5,4.8,.82],[.3,-7,.79]]
 if(id===11)placements.unshift([-8,-7,2.18])
 if(id===7)placements.unshift([-2,-2.8,.86],[2.4,-2.36,.68])
 const footprint=[.73,.55,.68,1.28,.45,.99,1.64,.52,.82,.87,.97,.98][id]
 for(let i=0;i<900;i++){
  const [x,z,s]=placements[i]||[between(-20,20),between(-20,20),between(.52,1.23)]
  const r=s*footprint,[y,edge]=field(x,z)
  if(hypot(x,z)<((id===0||id===11)?3.7:2.33)+r||edge<.31||bridge(x,z)||abs(x)<.87||abs(z)<.91)continue
  if(i>=placements.length&&obstacles.some(([u,v,b])=>hypot(u-x,v-z)<b+r+(id===6?3.5:id===0||id===11?2.1:1.83)))continue
  if(i>=placements.length&&id===6&&random()>.16)continue
  if(id===11&&hypot(x+8,z+7)<3&&i>0)continue
  at(x,z,s);props[id]();obstacles.push([x,z,r])
  if([1,2,4,8].includes(id)){
   at(x+s*.51,z+s*.53,s*.48,random()*TAU,y-.041)
   props[id]()
  }
 }
 const rock=[0x648875,0x735187,0x637cb4,0xc4773c,0x78bce3,0x4a3448,0x9a6043,0x7e885c,0x536744,0x674491,0xcd4058,0x745432][id]
 for(let i=0;i<3100;i++){
  const x=between(-19.5,19.5),z=between(-19.5,19.5),[y,d]=field(x,z)
  if(bridge(x,z))continue
  at(x,z,between(.43,1.12))
  if(d<0){
   if(id===7)continue
   if(random()<.13)ripples.push([x,z])
   if(random()<.28)lump(0,.02,0,between(.05,.36),.014,.032,mix(colors[4],0xffffff,.46),0,0,2)
   if(id===8&&random()<.35)lump(0,.06,0,.19,.11,.19,0xfaff76)
   continue
  }
  if(d<.48||random()<.17){
   for(let i=0;i<3;i++){
    let a=between(.07,.28)
    lump(.19*i,0,.12*i,a*1.4,a,a,random()<.5?rock:mix(rock,colors[2],.33))
   }
  }else if(random()<.5&&![3,5,6,9,10].includes(id)){
   leaves(0,-.07,0,5,.25,.39,mix(colors[1],colors[0],random()))
   if(random()<.28)lump(0,.235,0,.083,.097,.089,colors[6],0,0,2)
  }else if(id===10&&random()<.31)lump(0,0,0,.27,.17,.29,0xfa8378)
  else if(id===3&&random()<.095){
   branch([[0,0,0,.12],[0,.67,0,.105],[0,.79,0,0]],0x427555)
   leaves(.05,.05,0,5,.46,.43,0x63a359)
  }else if(id===9&&random()<.29)branch([[0,0,0,.12],[0,.29,0,.13],[.06,.61,.04,0]],0xb898f9,4)
 }
 return {groundEnd,vertices:new Float32Array(vertices),obstacles,lights,ripples}
}
