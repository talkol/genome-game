// Orthographic software rasterizer for static scenery. The sun and camera use
// separate depth passes. The browser only reprojects on a quarter turn.
import {regions,clamp} from './regions.mjs'
export const C=.56,S=Math.sqrt(1-C*C),span=42
export function view(x,z,turn){
 switch(turn&3){case 1:return [-z,x];case 2:return [-x,-z];case 3:return [z,-x];default:return [x,z]}
}
export function project(x,y,z,turn){
 const [a,b]=view(x,z,turn)
 return [a,b*S-y*C]
}
function raster(v,n,turn,depth,rgba,sh,id){
 const sun=!rgba,k=n/(sun?48:span),origin=n/2,night=[1,2,5,8,9,10].includes(id)
 const u=turn===0?1:turn===2?-1:0,t=turn===1?1:turn===3?-1:0
 const lightX=-.63,lightZ=-.48
 const p=new Float32Array(9)
 for(let i=0;i<v.length;i+=11){
  let mode=v[i+10]
  if(sun&&mode===1)continue
  for(let j=0;j<9;j+=3){
   const x=v[i+j],y=v[i+j+1],z=v[i+j+2],a=u*x-t*z,b=u*z+t*x
   p[j]=origin+k*(sun?x-lightX*y:a)
   p[j+1]=origin+k*(sun?z-lightZ*y:b*S-y*C)
   p[j+2]=sun?y:y*S+b*C
  }
  const ax=p[0],ay=p[1],az=p[2],bx=p[3],by=p[4],cx=p[6],cy=p[7]
  const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(n-1,Math.floor(Math.max(ax,bx,cx)))
  const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(n-1,Math.floor(Math.max(ay,by,cy)))
  if(x0>x1||y0>y1)continue
  const det=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay)
  if(Math.abs(det)<1e-7)continue
  const dx=(cy-ay)/det,dy=(ax-cx)/det,ex=(ay-by)/det,ey=(bx-ax)/det
  let R,G,B,H,J,L
  if(!sun){
   const a=v[i+3]-v[i],b=v[i+4]-v[i+1],c=v[i+5]-v[i+2],d=v[i+6]-v[i],e=v[i+7]-v[i+1],f=v[i+8]-v[i+2]
   const nx=b*f-c*e,ny=c*d-a*f,nz=a*e-b*d,inv=(det>0?-1:1)/Math.sqrt(nx*nx+ny*ny+nz*nz+1e-14)
   const lit=clamp((nx*lightX+ny+nz*lightZ)*inv*.787)
   let value=mode===2?1.14:mode===1?1.02:.68+.45*lit+.05*ny*inv
   if(mode===3)value=.66+.46*lit
   const color=v[i+9],rim=mode===0?Math.max(0,lit-.86)*75:0
   R=(color>>16)*value+rim;G=((color>>8)&255)*value+rim*.86;B=(color&255)*(.22+.8*value)+6*(1-lit)
   if(night&&mode===0){B+=8;G+=3}
   H=R*.6+5;J=G*.66+6;L=B*.77+11
  }
  for(let y=y0;y<=y1;y++){
   let a=dx*(x0-ax)+dy*(y-ay),b=ex*(x0-ax)+ey*(y-ay)
   for(let x=x0;x<=x1;x++,a+=dx,b+=ex){
    if(a<-.00001||b<-.00001||a+b>1.00001)continue
    const j=y*n+x,z=az+a*(p[5]-az)+b*(p[8]-az)
    if(depth[j]>=z)continue
    depth[j]=z
    if(sun)continue
    const height=v[i+1]+a*(v[i+4]-v[i+1])+b*(v[i+7]-v[i+1])
    const X=v[i]+a*(v[i+3]-v[i])+b*(v[i+6]-v[i]),Z=v[i+2]+a*(v[i+5]-v[i+2])+b*(v[i+8]-v[i+2])
    const s=sh.n/48,hx=Math.round(sh.n/2+(X-lightX*height)*s),hy=Math.round(sh.n/2+(Z-lightZ*height)*s)
    const shade=mode===2?0:clamp((sh.depth[hy*sh.n+hx]-height-.045)*7)
    const l=4*j
    rgba[l]=R+(H-R)*shade;rgba[l+1]=G+(J-G)*shade;rgba[l+2]=B+(L-B)*shade;rgba[l+3]=255
   }
  }
 }
}
export function sunlight(vertices,n=1344){
 const depth=new Float32Array(n*n).fill(-100)
 raster(vertices,n,0,depth)
 return {depth,n}
}
export function paint(world,id,turn,n,sh=sunlight(world.vertices)){
 const rgba=new Uint8ClampedArray(n*n*4),depth=new Float32Array(n*n).fill(-100)
 raster(world.vertices,n,turn,depth,rgba,sh,id)
 const k=n/span,rad=Math.round(k*.11),step=Math.max(1,Math.round(k*.021)),sky=regions[id].colors[5]
 const off=[-1,1,n,-n]
 for(let i=0;i<n*n;i++){
  const d=depth[i],j=4*i
  if(d===-100)continue
  const x=(i%n-n/2)/k,z=(Math.floor(i/n)-n/2)/k
  const fade=clamp((Math.max(Math.abs(x)-15,Math.abs(z)-11.7))*.23)
  let ao=0,edge=0
  for(let a=0;a<4;a++){
   const near=depth[i+off[a]*step]-d,gap=depth[i+off[a]*rad]-d
   if(near<-.17)edge+=.48
   if(gap>.19&&gap<2.25)ao+=.068
  }
  const gain=(1-ao-.39*clamp(edge))*(1-fade)
  const noise=(((Math.imul(i,2654435761)>>>17)%13)-6)*.58
  rgba[j]=rgba[j]*gain+noise+fade*(sky>>16)
  rgba[j+1]=rgba[j+1]*gain+noise+fade*((sky>>8)&255)
  rgba[j+2]=rgba[j+2]*gain+noise+fade*(sky&255)
  if(fade)rgba[j+3]=255*(1-fade*fade)
 }
 for(const [x,y,z,r,col] of world.lights){
  const [a,b]=project(x,y,z,turn),cx=n/2+a*k,cy=n/2+b*k,radius=r*k
  for(let j=Math.max(0,Math.floor(cy-radius));j<Math.min(n,cy+radius);j++)
   for(let i=Math.max(0,Math.floor(cx-radius));i<Math.min(n,cx+radius);i++){
    const q=(i+j*n)*4,f=.46*Math.max(0,1-((i-cx)**2+(j-cy)**2)/(radius*radius))**3
    rgba[q]+=(col>>16)*f;rgba[q+1]+=((col>>8)&255)*f;rgba[q+2]+=(col&255)*f
   }
 }
 return rgba
}
