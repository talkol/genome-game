import {Vector3,Matrix3} from './three.module.min.js'
const sat=x=>Math.max(0,Math.min(x,1)),mix=(a,b,f)=>a+(b-a)*f
function grain(x,y,z){let v=Math.imul(x,1234577)^Math.imul(y,92779)^Math.imul(z,32171);v=Math.imul(v^v>>>15,0x5bd1e995);return ((v^v>>>13)>>>0)/4294967296}
function noise(x,y,z){
 let i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),a=x-i,b=y-j,c=z-k
 a*=a*(3-2*a);b*=b*(3-2*b);c*=c*(3-2*c)
 return mix(mix(mix(grain(i,j,k),grain(i+1,j,k),a),mix(grain(i,j+1,k),grain(i+1,j+1,k),a),b),mix(mix(grain(i,j,k+1),grain(i+1,j,k+1),a),mix(grain(i,j+1,k+1),grain(i+1,j+1,k+1),a),b),c)
}
export function raster(root,zoom,w,h,style,opt,exposure,fast=false,width=1,transparent=false){
 let pixels=new Uint8ClampedArray(w*h*4),Z=new Float32Array(w*h).fill(-100),s=h*zoom*.5,point=new Vector3(),normal=new Vector3(),mat=new Matrix3(),bottom=0,lo=w,hi=0
 root.updateMatrixWorld(true)
 root.traverse(o=>{
 if(!o.isMesh||!o.visible)return
 let geo=o.geometry,A=geo.attributes,P=A.position,N=A.normal,uv=A.uv,I=geo.index.array,buf=geo.userData.buf??=new Float32Array(P.count*8)
 let U=o.material.uniforms,C=U.base.value,K=U.ink.value,pat=U.pat.value,unit=U.unit.value,freq=U.freq.value,kind=U.kind.value,web=U.sheet.value
 mat.getNormalMatrix(o.matrixWorld)
 for(let i=0;i<P.count;i++){
 point.fromBufferAttribute(P,i).applyMatrix4(o.matrixWorld);normal.fromBufferAttribute(N,i).applyMatrix3(mat).normalize()
 let k=i*8;buf[k]=point.x*s+w/2;buf[k+1]=h/2-point.y*s;buf[k+2]=point.z;buf[k+3]=normal.x;buf[k+4]=normal.y;buf[k+5]=normal.z;buf[k+6]=uv.getX(i);buf[k+7]=uv.getY(i)
 }
 for(let i=0;i<I.length;i+=3){
 let a=I[i]*8,b=I[i+1]*8,c=I[i+2]*8,ax=buf[a],ay=buf[a+1],bx=buf[b],by=buf[b+1],cx=buf[c],cy=buf[c+1],dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,den=dx*ey-dy*ex
 if(!den||den>0&&!web)continue
 let x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.max(ax,bx,cx)),y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(h-1,Math.max(ay,by,cy))
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
 let u=((x-ax)*ey-(y-ay)*ex)/den,v=((y-ay)*dx-(x-ax)*dy)/den,f=1-u-v;if(u<0||v<0||f<0)continue
 let k=y*w+x,z=f*buf[a+2]+u*buf[b+2]+v*buf[c+2];if(z<Z[k]&&!o.userData.internal)continue
 Z[k]=z;bottom=Math.max(bottom,y);lo=Math.min(lo,x);hi=Math.max(hi,x)
 let nx=f*buf[a+3]+u*buf[b+3]+v*buf[c+3],ny=f*buf[a+4]+u*buf[b+4]+v*buf[c+4],nz=f*buf[a+5]+u*buf[b+5]+v*buf[c+5]
 let r=(den>0?-1:1)/Math.sqrt(nx*nx+ny*ny+nz*nz+.00001);nx*=r;ny*=r;nz*=r
 let X=f*buf[a+6]+u*buf[b+6]+v*buf[c+6],Y=f*buf[a+7]+u*buf[b+7]+v*buf[c+7]
 let j=I[i]*3,l=I[i+1]*3,m=I[i+2]*3,p=A.restPos.array,px=(f*p[j]+u*p[l]+v*p[m])/unit,py=(f*p[j+1]+u*p[l+1]+v*p[m+1])/unit,pz=(f*p[j+2]+u*p[l+2]+v*p[m+2])/unit
 let n=noise(px*4,py*4,pz*4),d=fast?.5:noise(px*21,py*21,pz*21),t=0
 if(pat===1)t=sat((noise(px*freq*1.53,py*freq*1.53,pz*freq*1.53)-.745)*20)*.68+sat((d-.81)*20)*.5
 if(pat===2)t=sat((noise(px*freq*.43,py*freq*.43,pz*freq*.43)+d*.09-.58)*20)
 if(pat===3||pat===4)t=sat((U.width.value*.53-Math.abs(((pat===3?X+.03*n:Y)*freq)%1-.5))*40)
 if(pat===5)t=sat((Y-.33)*1.5)
 if(pat===6)t=sat((Y+.09*n-.68)*20)
 if(pat===7)t=sat((.22-Math.hypot(X-.5,(Y-.65)*1.5))*50)
 t=sat(t*U.alpha.value)
 let R=mix(C.r,K.r,t),G=mix(C.g,K.g,t),B=mix(C.b,K.b,t)
 if(pat===7&&Math.hypot(X-.5,(Y-.65)*1.5)<.104){R=.19;G=.15;B=.23}
 let light=-.47*nx+.73*ny+.5*nz,sh=sat(-.38*nx+.55*ny+.745*nz),edge=(1-Math.abs(nz))**2,L=.48+.52*light
 let add=kind||!opt['Surface texture']?0:.088*(n-.5)+.07*(d-.5)
 if(web)add+=.05*Math.cos(X*38)-.06-(Math.abs((X*6+.26*Math.sin(Y*4+X*7))%1-.5)<.018?.16:0)
 if(style===0){L=.38*sat((light+.19)*33)+.32*sat((light-.34)*28)+.13*sat((light-.79)*50)+.17*L;add+=sh>.958?.08+.24*U.clear.value:0}
 if(style===1)add+=sh**26*.22+sh**120*.23
 if(style<=1){R=mix(R*.58+.06,R*1.04+.055,L);G=mix(G*.48+.034,G*1.04+.037,L);B=mix(B*.57+.075,B*1.04+.02,L)}
 if(style===2){R=.42+.58*L;G=.28+.66*L;B=.23+.6*L;add=sh**16*.1}
 if(style===3){let glow=t*.78+edge*.79;R=.035+R*.21*L+.12*glow;G=.065+G*.21*L+.98*glow;B=.15+B*.21*L+.84*glow;add+=.27*sh**6}
 if(style===4){let glow=.19+edge+t*.4;R=.02+.28*glow;G=.12+.79*glow;B=.18+.94*glow}
 if(kind===3&&style!==2){R=C.r;G=C.g;B=C.b}
 if(opt['Rim light'])add+=edge*.16
 pixels[k*4]=(R+add)*255*exposure;pixels[k*4+1]=(G+add)*255*exposure;pixels[k*4+2]=(B+add)*255*exposure;pixels[k*4+3]=255
 }}
 })
 let radius=Math.max(1,Math.floor(width)),fraction=width<1?0:width-radius,dark=style>=3,r=Math.max(1,Math.round(h/850)),off=[1,-1,w,-w],shadowWidth=Math.max(1,(hi-lo)*.4),cx=(hi+lo)/2,ink=opt['Ink outlines']?[.94,.13,.08,.12,.39][style]:0
 for(let y=0;y<h;y++){
 let sy=(y/h-.5)**2,shadow=opt['Ground shadow']?.16*Math.exp(-(((y-bottom)/(.031*h))**2)):0
 for(let x=0;x<w;x++){
 let k=y*w+x,i=k*4,z=Z[k],R,G,B,fac=1
 if(z===-100){
 if(transparent)continue
 let a=sat((((x-w/2)/h)**2+sy)*(dark?2.4:.91))
 R=dark?24-a*18:255-a*25;G=dark?54-a*44:248-a*37;B=dark?66-a*44:230-a*48
 if(shadow>.0001)fac-=shadow*Math.exp(-(((x-cx)/shadowWidth)**2))
 }else{
 R=pixels[i];G=pixels[i+1];B=pixels[i+2]
 let edge=0,occ=0
 for(let j=0;j<4;j++){
 let delta=off[j]*r,diff=z-Z[k+delta*5]
 if(diff>.014&&diff<.7)occ++
 if(Z[k+off[j]*radius]<z-.048)edge+=1-fraction
 if(fraction&&Z[k+off[j]*(radius+1)]<z-.048)edge+=fraction
 }
 if(opt['Contact shading'])fac-=occ*.07
 if(edge){let v=ink*Math.min(1,width)*Math.min(1,edge*.9);R=mix(R,dark?70:57,v);G=mix(G,dark?216:28,v);B=mix(B,dark?238:32,v)}
 }
 let a=opt['Paper grain']?(grain(x,y,6)-.5)*10:0
 pixels[i]=R*fac+a;pixels[i+1]=G*fac+a;pixels[i+2]=B*fac+a;pixels[i+3]=255
 }}
 return pixels
}
