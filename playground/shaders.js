// All GLSL. Order of passes: shadow, surface (solid, then clear), occlusion, shade, paint, ink, blur, final.
const Shaders = (() => {
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
`;
  const NOISE = `
float h1(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h3(vec3 p){p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return fract(sin(p)*43758.5453);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float vn2(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec3 p){return vn(p)*.5+vn(p*2.03+7.1)*.28+vn(p*4.1+3.7)*.15+vn(p*8.3)*.07;}
float fb2(vec2 p){return vn2(p)*.5+vn2(p*2.03+7.1)*.28+vn2(p*4.1+3.7)*.15+vn2(p*8.3)*.07;}
`;
  const SKINVS = `
layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 a2; layout(location=3) in vec4 a3;
layout(location=4) in vec4 a4; layout(location=5) in vec4 a5; layout(location=6) in vec4 a6; layout(location=7) in vec4 a7; layout(location=8) in vec4 a8;
uniform sampler2D uBones; uniform mat4 uVP; uniform vec2 uMouth; uniform vec3 uHinge,uLipX,uLipZ; uniform float uGrow; uniform mat4 uBean; uniform vec3 uEnds; // how far which mouth is open, where its corner is, and the ways inward and up there
vec3 lips=vec3(0); // 1 on the lower jaw and 0 above it; how far the two have parted here; how far in from the lips
// onBean in body.js is the same shape
vec3 onBean(float s,float a,float r){float u=clamp((s-uEnds.x)/(uEnds.y-uEnds.x),0.,1.),k=uEnds.z,q=k*(u-.5)*uBean[1].w,c=cos(q),n=sin(q),v=sqrt(max(0.,1.-pow(abs(2.*u-1.),2.3)))*(1.1-.2*u)*r,y=sin(a)*uBean[2].w*v,z=cos(a)*uBean[3].w*v;
  return uBean[0].xyz+uBean[1].xyz*(n/k+n*z)+uBean[2].xyz*y+uBean[3].xyz*(c*z-(1.-c)/k);}
void skin(out vec3 P,out vec3 N){vec3 b0=a0.xyz,n0=a1.xyz;
  if(a8.z>0.&&a6.w<1.6){float who=floor(a8.w*.5);lips.z=(who>0.?a8.y-a3.y:a3.y)/a8.z;if(uMouth.x>.002&&who==uMouth.y){float my=.18+.035*sin(lips.z*2.6+.4);lips.xy=vec2(clamp(.5+(my-abs(a0.w-.5))/.07,0.,1.),uMouth.x*smoothstep(.9,.62,lips.z));
    float t=lips.x*lips.y,c=cos(t)-1.,s=sin(t);vec3 D=b0-uHinge;vec2 d=vec2(dot(D,uLipX),dot(D,uLipZ)),m=vec2(dot(n0,uLipX),dot(n0,uLipZ));b0+=uLipX*(d.x*c-d.y*s)+uLipZ*(d.x*s+d.y*c);n0+=uLipX*(m.x*c-m.y*s)+uLipZ*(m.x*s+m.y*c);}}vec4 r0=vec4(0),r1=vec4(0),r2=vec4(0);
  vec3 W=a5.xyz;if(uGrow>.5){float n[3];for(int i=0;i<3;i++){int b=int(a4[i]+.5)*3;n[i]=0.;for(int j=0;j<3;j++){vec3 r=texelFetch(uBones,ivec2(b+j,0),0).xyz;n[i]+=dot(r,r);}} // a bud and its host keep to themselves while their sizes differ
    vec2 q=sqrt(vec2(n[0])/max(vec2(n[1],n[2]),1e-12));q=min(q,1./max(q,1e-6));vec2 k=W.yz*vec2(min(q.x*3.,1.),q.y);W.x+=W.y+W.z-k.x-k.y;W.yz=k;}
  for(int i=0;i<3;i++){int b=int(a4[i]+.5)*3;float w=W[i];r0+=w*texelFetch(uBones,ivec2(b,0),0);r1+=w*texelFetch(uBones,ivec2(b+1,0),0);r2+=w*texelFetch(uBones,ivec2(b+2,0),0);}
  if(uGrow>.5&&a4.w>1.5&&a4.w<2.5){int b=int(a4.y+.5)*3;r0=texelFetch(uBones,ivec2(b,0),0);r1=texelFetch(uBones,ivec2(b+1,0),0);r2=texelFetch(uBones,ivec2(b+2,0),0);}
  vec4 p=vec4(b0,1);P=vec3(dot(r0,p),dot(r1,p),dot(r2,p));N=vec3(dot(r0.xyz,n0),dot(r1.xyz,n0),dot(r2.xyz,n0));
  if(uGrow>.5){vec3 a=r0.xyz,b=r1.xyz,c=r2.xyz;float k=1./max(max(length(a),max(length(b),length(c))),1e-6);a*=k;b*=k;c*=k;vec3 n=vec3(dot(cross(b,c),n0),dot(cross(c,a),n0),dot(cross(a,b),n0));float l=length(n);N=l>1e-9?n/l:n0;
    float w=uBean[0].w;if(w>0.&&a4.w>2.5)P=mix(P,onBean(a8.x,a8.y,a8.z),w);else if(w>0.&&a4.w>.5&&a4.w<1.5){float s=a3.y,g=a0.w*6.2831853,d=(uEnds.y-uEnds.x)*.004,m=clamp(s,uEnds.x+d*3.,uEnds.y-d*3.);vec3 B=onBean(s,g,1.),t=cross(onBean(m,g+.02,1.)-onBean(m,g-.02,1.),onBean(m+d,g,1.)-onBean(m-d,g,1.)),x=onBean(m,g,1.)-onBean(m,g,0.);if(dot(t,x)<0.)t=-t;P=mix(P,B,w);N=normalize(mix(N,t/max(length(t),1e-12),w));}}} // a growing body is stretched unevenly
`;
  const shadowVS = HEAD + SKINVS + `void main(){vec3 P,N;skin(P,N);gl_Position=uVP*vec4(P,1);gl_Position.z=max(gl_Position.z,-.999);}`; // what stands even nearer to the light still casts its shadow
  const shadowFS = HEAD + `out vec4 o;void main(){o=vec4(1);}`;

  const surfVS = HEAD + SKINVS + `
uniform mat4 uV; out vec3 vR,vN,vP; out vec4 vA,vB; out vec3 vC; out float vOwn,vFil; flat out vec4 vI,vK; out vec4 vE; flat out float vWrap; out vec3 vLips;
void main(){vec3 P,N;skin(P,N);vLips=lips;vR=a0.xyz;vP=(uV*vec4(P,1)).xyz;vN=mat3(uV)*N;vA=vec4(a0.w,a3.xyz);vB=vec4(a3.w,a1.w,a2.w,0);vC=a2.rgb;vOwn=a2.w;vFil=a1.w;vI=a6;vK=a7;vE=a8;vWrap=a5.w;gl_Position=uVP*vec4(P,1);}`;

  const surfFS = HEAD + NOISE + `
in vec3 vR,vN,vP; in vec4 vA,vB; in vec3 vC; in float vOwn,vFil; flat in vec4 vI,vK; in vec4 vE; flat in float vWrap; in vec3 vLips;
uniform sampler2D uMarkTex; uniform float uFlat,uR,uScale,uSelf,uCam,uDpx,uLine,uMarks,uDetail,uMottle,uEmblem,uVeins,uRelief,uXray,uTime,uSil,uYoung,uFade,uDry;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
// lines below one pixel stop shrinking and fade instead, so they never break into dots
float lu(){return max(uLine,.8);}
float vu(){return max(uLine,uDpx*.7);}
float ln(float d,float w){float a=max(fwidth(d),1e-6),n=min(lu(),uDpx)*.6;return 1.-smoothstep(w*lu()-n,w*lu()+n,abs(d)/a);}
float lw(float x,float w){float a=max(fwidth(x),1e-6),n=min(lu(),uDpx)*.6;return (1.-smoothstep(w*lu()-n,w*lu()+n,abs(fract(x)-.5)/a))*(1.-smoothstep(.16,.42,a*vu()));}
float inside(float d){float a=max(fwidth(d),1e-6);return smoothstep(-a,a,d);}
vec4 voro(vec3 p){vec3 n=floor(p),f=fract(p);float a=9.,b=9.;vec3 id=vec3(0);for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec3 g=vec3(i,j,k),o=h3(n+g)*.85;vec3 r=g+o-f;float d=dot(r,r);if(d<a){b=a;a=d;id=n+g;}else if(d<b)b=d;}return vec4(sqrt(a),sqrt(b),h1(id+3.1),h1(id+9.7));}
float tub(float f){f=2.*f-1.;return sqrt(max(0.,1.-f*f));} // the round back of a tube, f across it from 0 to 1
float vein(vec3 p,float w){return smoothstep(w,w*.3,abs(vn(p)*.7+vn(p*2.1+5.)*.3-.5));}
// the texture of an organ. l: place on the unit ball, x along it. Changes colour and gloss, and returns the height in parts of its size, from which the light finds bumps and hollows
float organ(float id,vec3 l,float asp,float seed,inout vec3 a,inout float gl){vec3 p=l*vec3(asp,1,1),w=p+seed*1.71;float h=0.,dark=0.,r=length(l.yz),th=atan(l.z,l.y),wd=length(fwidth(p));vec4 v;
  if(id>15.5){float t=th*.4775+.12*sin(p.x*2.+seed),n=floor(t),x=p.x*2.1+.37*n+.12*sin(th*3.),f=fract(x),k=smoothstep(.5,.2,fwidth(x)),e=smoothstep(.10,.03,abs(fract(t)-.5));h=.15*tub(f)*(1.-.75*e)*k+.012*vn(w*9.);dark=smoothstep(.55,1.,abs(f-.5)*2.)*k*(1.-e);a=mix(a*(.86+.2*tub(f)),a*vec3(.6,.4,.36),dark);a=mix(a,vec3(.95,.84,.72),.6*e);a=mix(a,vec3(.74,.24,.22),.4*vein(w*2.4,.018)*(1.-e));gl=.55;} // bowel: rows of pouches between pale bands
  else if(id<1.5){vec3 m=vec3(p.x,abs(p.y),p.z);float q=m.z*3.3+.9*m.y+.8*sin(m.x*3.9+seed)+1.7*(vn(m*2.2+seed*1.71)-.5),f=fract(q),k=smoothstep(.5,.2,fwidth(q)),g=tub(fract(m.x*4.6-m.z*1.1+m.y*1.5+.9*vn(m*2.6+seed)+.5*floor(q)));h=(.13*tub(f)+.028*g*tub(f))*k;dark=smoothstep(.5,1.,abs(f-.5)*2.)*k;a=mix(a*(.94+.18*g),a*vec3(.62,.34,.42),dark);a=mix(a,vec3(.78,.22,.28),.3*vein(w*2.6+3.,.018)*(1.-dark));gl=.45;} // brain: winding folds, the same on both halves
  else if(id<2.5){float f=vn(vec3(p.x*1.6,w.yz*11.));v=voro(w*2.2);h=.05*f+.12*(1.-v.x*v.x);a*=.72+.5*f;a=mix(a,vec3(1.,.95,.8),.55*smoothstep(.62,.8,f));gl=.3;} // ganglion: knots and nerve fibres
  else if(id<3.5){float q=th*1.75+.55*sin(p.x*1.6+seed)+.5*(vn(w*1.6)-.5),f=vn(vec3(p.x*2.2,cos(th)*13.,sin(th)*13.)),c=vein(vec3(p.x*1.25,p.y*1.6,l.z*1.1)+seed,.034),b=vein(w*2.9+4.,.02),e=.5+.5*cos(q*6.2831853);h=.05*e*e+.014*f+.035*c;a*=.84+.16*e+.16*f;a=mix(a,a*vec3(1.08,.78,.76),smoothstep(.1,-.9,l.z)*.6);a=mix(a,vec3(.72,.16,.2),.8*c+.35*b*(1.-c));gl=.75;} // stomach: a smooth bag of muscle with long folds and vessels
  else if(id<4.5){v=voro(w*8.);float e=v.y-v.x,k=smoothstep(.5,.2,wd*8.);h=(.032*smoothstep(.0,.5,e)+.008*v.z)*k;a*=mix(1.,.74+.34*smoothstep(0.,.25,e)+.16*(v.w-.5),k);a=mix(a,vec3(.97,.82,.8),.55*vein(w*1.5,.035));a=mix(a,a*vec3(.62,.4,.46),.75*max(exp(-pow((l.x*.8+l.z*.55-.12)/.05,2.)),exp(-pow((l.x*.5-l.z*.8+.55)/.045,2.))));gl=.13;} // lung: sponge of air cells, lobes
  else if(id<5.5){float x=p.x*5.5+l.z*l.z*1.2,f=fract(x),k=smoothstep(.6,.25,fwidth(x)),c=smoothstep(.5,.62,l.z),b=fract(p.z*19.+f*2.);h=mix((.12*tub(f)+.018*tub(b))*k,.1,c);dark=smoothstep(.6,1.,abs(f-.5)*2.)*k*(1.-c);a=mix(a*(1.02+.14*tub(b)*k),a*vec3(.38,.18,.2),dark);a=mix(a,vec3(.93,.84,.76),c*.85);gl=.6;} // gill: a comb hanging from an arch
  else if(id<6.5){vec3 u=normalize(vec3(.42,0,-.907)),q=vec3(dot(p,u),p.y,dot(p,cross(u,vec3(0,1,0))));float t=atan(q.z,q.y)+q.x*1.3,f=vn(vec3(cos(t)*9.,sin(t)*9.,q.x*1.5+seed)),c=vein(vec3(w*1.6),.05),g=exp(-pow((l.y+.25*l.x)/.1,2.))*smoothstep(-.6,.1,q.x);h=.045*f+.055*c;a*=.78+.42*f;a=mix(a,vec3(.96,.74,.42),.6*g*(1.-c));a=mix(a,vec3(.5,.07,.14),.85*c);a=mix(a,a*vec3(.72,.55,.8),smoothstep(-.35,-.6,q.x)*.6);gl=.75;} // heart: twisted muscle, a groove with fat, its own vessels
  else if(id<7.5){v=voro(w*2.3);float e=v.y-v.x;h=.24*(1.-v.x*v.x)-.03*smoothstep(.15,0.,e);a*=(.86+.26*v.z)*mix(.66,1.,smoothstep(0.,.14,e));a=mix(a,vec3(.86,.4,.24),.6*vein(w*2.4+7.,.018));gl=.5;} // store: soft lobes of fat
  else if(id<8.5){v=voro(w*4.1);float e=v.y-v.x;h=.17*(1.-v.x*v.x*1.25);a*=(.8+.4*v.z)*mix(.4,1.,smoothstep(0.,.16,e));a=mix(a,vec3(.92,.98,.66),.5*smoothstep(.3,.05,v.x));gl=.95;} // gland: a bunch of grapes
  else if(id<9.5){float y=l.z-.12-.03*sin(p.x*6.+uTime*1.4),f=vein(w*1.8,.03)+.6*vein(w*3.7,.02),n=smoothstep(-.35,-.9,l.x)*sin(th*9.);h=.03*f+.05*n;a=mix(mix(a,vec3(.86,.9,.74),.62),a*vec3(.62,.8,.42),smoothstep(.02,-.02,y));a=mix(a,vec3(.93,1.,.7),.8*smoothstep(.035,.0,abs(y)));a=mix(a,vec3(.7,.3,.26),.55*min(f,1.));gl=1.;} // sac: a taut skin, half full
  else if(id<10.5){float f=fract(r*4.6),o=step(0.,l.x)*smoothstep(.34,.26,r);h=.09*tub(f)+.05*sin(th*12.)*smoothstep(.75,.3,r);a=mix(a*(.7+.5*tub(f)),a*.12,o);gl=.7;} // port: rings of muscle round an opening
  else if(id<11.5){float f=fract(p.x*3.4),c=vein(w*2.6,.03)*smoothstep(.1,-.4,l.z);h=.03*tub(f)+.03*c;a*=.9+.14*tub(f);a=mix(a,vec3(.86,.3,.3),.75*c);a=mix(a,vec3(1),.25*smoothstep(.2,.9,l.z));gl=1.;} // float: a silver bladder of gas
  else if(id<12.5){v=voro(w*3.4);float e=v.y-v.x;h=.14*smoothstep(0.,.3,e);a*=mix(.55,1.1,smoothstep(.02,.16,e));gl=.8;} // lamp: facets
  else if(id<13.5){float x=p.x*4.2,f=fract(x),k=smoothstep(.6,.25,fwidth(x)),s=smoothstep(.0,.16,f)*smoothstep(1.,.84,f),c=abs(fract(th*1.75)-.5)*2.;h=(.11*s-.03*smoothstep(.9,1.,c))*k;a=mix(vec3(.8,.98,1.)*(.9+.35*sin(uTime*3.+floor(x)*1.7)),a*(.62+.3*mod(floor(x),2.)),mix(.75,s,k));a*=1.-.35*smoothstep(.86,1.,c)*k;gl=.8;} // zap: a pile of plates
  else if(id<14.5){float f=fract(r*4.2),o=step(.3,l.x)*smoothstep(.46,.4,r),t=abs(fract(th*2.23)-.5)*2.,b=vK.w*step(.3,l.x)*smoothstep(.02,-.02,abs(r-.42)-.17*(1.-t));h=.06*tub(f)+.02*vn(w*16.)+.1*b;a=mix(a*(.76+.4*tub(f)),a*.14,o);a=mix(a,vec3(.97,.94,.84),b);gl=.7;} // mouth: a throat of muscle, and teeth if it has any
  else {float q=length(p.xz),s=atan(p.z,p.x)/6.2831853+log2(q+.12)*1.15,f=fract(s);h=.17*tub(f);dark=smoothstep(.65,1.,abs(f-.5)*2.);a=mix(a*1.08,a*vec3(.42,.32,.46),dark);gl=.6;} // ear: a snail shell
  return h;}
void main(){
  float kind=floor(vI.w+.01),glow=step(.25,fract(vI.w+.01)),ang=vA.x,k=vA.y,s=vA.z,rad=max(vA.w,1e-6),u=fract(k),part=vB.x;
  bool web=kind==3.,blade=kind==2.,flesh=kind<.5,hard=kind==1.,skinny=kind<3.5;
  vec3 q=vR/uR,alb=vC; float lat=sin(ang*6.28318),top=cos(ang*6.28318),ink=0.,hgt=0.,rr=rad/uR,gloss=vK.x,alpha=1.;
  float seam=smoothstep(.5,.9,vOwn);
  // ---- markings
  if(skinny&&uMarks>.01)for(int i=0;i<5;i++){
    vec4 t0=texelFetch(uMarkTex,ivec2(i*3,int(vI.x+.5)),0);if(t0.x<.5)break;vec4 t1=texelFetch(uMarkTex,ivec2(i*3+1,int(vI.x+.5)),0),t2=texelFetch(uMarkTex,ivec2(i*3+2,int(vI.x+.5)),0);
    float f=t0.x,n=t0.y,w=t0.z,ph=t0.w,m=0.,wob=fb(q*5.+float(i))-.5;vec3 c=t1.rgb;vec4 v=vec4(0);bool sp=abs(f-3.)<.5,bl=abs(f-5.)<.5;if(sp||bl)v=voro(sp?q*(5.+n*1.4)*(rr<.05?1.6:1.):(q+vec3(wob)*.05)*(3.+n*.55));
    if(f<1.5){float x=blade?lat*.5+.5:ang;float jt=t2.y;float sway=(blade||web)?wob*.05:sin(s/uR*(5.2-jt*1.2)+1.+jt*2.6)*(.028+.13*jt)+wob*.05;float d=abs(fract(x*n+ph+.5+sway*min(n,3.))-.5);m=inside(w*.5+wob*.06*w-d);}
    else if(f<2.5){float d=abs(fract((web?k:k)*n+ph-w*.5+.5+wob*.22)-.5);m=inside(w*.5*(1.+wob*.5)-d);}
    else if(f<3.5){m=step(v.z,w*3.2)*inside(.34+.2*v.w-v.x+wob*.15);}
    else if(f<4.5){vec2 d;if(web){vec3 dv=vR-vE.xyz;d=vec2(length(dv)/s*1.55,0);}else d=vec2(lat*.62,(u-.52)*1.35);float r=length(d)+wob*.05;vec2 pd=d*vec2(1.25,.95);if(web)pd=vec2(length((vR-vE.xyz)*vec3(1.,1.18,1.)))/vec2(s)*vec2(1.1);float W=.45+w*.35;
      float o=inside(W-r),mid=inside(W*.8-r),pu=inside(W*.42-length(pd));m=o;c=mix(c*vec3(.55,.45,.5),c,mid);c=mix(c,mix(c,vec3(1.,.86,.55),.55),inside(W*.55-r));c=mix(c,vec3(.12,.1,.17),pu);ink=max(ink,ln(W-r,.7)*.8);}
    else if(f<5.5){float e=v.y-v.x;m=step(v.z,w*1.75)*inside(e-mix(.2,.06,w)+wob*.1);}
    else if(f<6.5)m=smoothstep(0.,1.,part+wob*.3);
    else {float e=web?k:blade?max(abs(lat),abs(u-.45)*1.9):u;m=inside(e-1.+w*(blade?.75:1.)+wob*.14);}
    alb=mix(alb,c,m*t1.a*uMarks*seam);
  }
  // ---- pigment wash
  if(kind<3.5){float a=fb(q*3.1+2.),b=fb(q*9.+11.);alb*=1.+uMottle*((a-.5)*.42+(b-.5)*.3);
    if(hard||vK.z>.35){float e=fb(q*6.5)+(hard?.25*u:.12)-.12*b;alb=mix(alb,alb*1.22+.035,uMottle*mix(.75,.3,smoothstep(.12,.3,rr)*(hard?0.:1.))*smoothstep(.6,.625,e));}
    alb=mix(alb,alb*vec3(.86,.8,.9),uMottle*mix(.5,.22,smoothstep(.12,.3,rr))*smoothstep(.56,.6,fb(q*vec3(2.2,2.8,2.4)+31.)));}
  // ---- drawn detail: folds, scales, plates, fur, barbs, veins
  float D=uDetail,g1=fb(q*7.+5.),g2=fb(q*3.3+19.);
  if(skinny&&!web&&D>.01){
    float circ=6.28318*rad,fade=smoothstep(.006,.02,rr);
    if(!blade){
      float jd=min(u,1.-u);
      // folds that wrap round necks, joints and shoulders
      float fr=s/uR/(.035+rr*.22)+(fb(q*4.)-.5)*3.2+top*.35;float gate=smoothstep(.54,.62,fb(vec3(ang<.5?ang*5.:(1.-ang)*5.,s/uR*6.,vI.y)))*(flesh?1.:0.)*mix(1.,.08+.92*max(smoothstep(.02,.3,vFil),smoothstep(-.3,-.8,top)),smoothstep(.07,.2,rr));
      ink=max(ink,lw(fr,.55)*gate*fade*.75*(vI.z>.5&&vI.z<2.5?.3:1.));
      ink=max(ink,ln(vFil-.17-(g1-.5)*.25,.8)*step(vOwn,1.1)*smoothstep(.4,.55,g2)*.9*(vFil>.001?1.:0.));
      ink=max(ink,ln(vFil-.5-(g1-.5)*.5,.6)*smoothstep(.5,.6,g1)*.7*(vFil>.001?1.:0.));
      if(hard){float seg=min(u,1.-u)*1.;ink=max(ink,(1.-smoothstep(0.,2.2*lu()*fwidth(k)+1e-5,jd))*.75);
        float cr=ln(fb(q*vec3(11.,11.,16.))-.5,.6)*smoothstep(.6,.68,fb(q*5.+40.));ink=max(ink,cr*.6);}
    }
    if(vI.z>.5&&vI.z<2.5&&!blade){ // scales and plates
      float N=vI.z>1.5?max(floor(vWrap*.45),5.):vWrap,asp=circ/N;vec2 g=vec2(ang*N,s/(6.28318*max(rad,1e-6))*N*.9);float fx=max(fwidth(g.x),fwidth(g.y)),px=fx*lu();float vis=1.-smoothstep(.12,.32,fx*vu());
      if(vis>0.){float row=floor(g.y);float best=9.,hh=0.;for(int i=0;i<2;i++){float r=row-float(i);vec2 c=vec2(floor(g.x-mod(r,2.)*.5)+.5+mod(r,2.)*.5,r+.15);float d=length((g-c)*vec2(1.,.62));if(d<.56&&best>8.){best=d;hh=float(1-i);}}
        float l=1.-smoothstep(.0,1.5*px+.01,abs(best-.53));float gate=vI.z>1.5?1.:mix(.35,1.,smoothstep(.45,.6,g2));ink=max(ink,l*vis*gate*.7*step(best,2.));hgt+=(best<1.?best:.5)*rad*.10*vis;alb*=1.+(best<1.?(.35-best)*.22:0.)*vis*uMottle;}
    }
    if(vI.z>2.5&&!blade){ // fur strokes
      float N=vWrap*3.2;vec2 g=vec2(ang*N,s/uR*13.);g.y+=h1(vec3(floor(g.x),3.,1.))*7.;float fx=fwidth(ang*N),px=fx*lu();float id=h1(vec3(floor(g.x),floor(g.y),2.));vec2 f=fract(g);float bow=.5+(f.y-.5)*(id-.5)*.7;
      float l=(1.-smoothstep(.0,1.,abs(f.x-bow)/(px*.75*(1.-f.y)+1e-4)))*step(id,.12+.3*smoothstep(.42,.6,g2)*vK.z*3.)*smoothstep(0.,.2,f.y)*step(f.y,.9);ink=max(ink,l*(1.-smoothstep(.2,.45,fx*vu()))*.6*fade);}
    if(blade){ // feathers, fins, ears
      float r=ln(lat,.9)*step(.04,part);float ba=s/uR*(vI.z>2.5?46.:16.)-abs(lat)*3.2;float fx=fwidth(ba),px=fx*lu();float l=(1.-smoothstep(0.,1.1,abs(fract(ba)-.5)/(px+1e-5)))*(1.-smoothstep(.15,.4,fx*vu()))*smoothstep(.42,.58,fb(q*10.+vI.y));ink=max(ink,max(r*.7,l*.5)*(vI.z==0.&&vK.y<.1&&!hard?.55:1.));}
    if(blade&&vK.y>.45){ink=0.;float n1=fb(q*6.+vI.y)-.5,n2=fb(q*13.+vI.y*3.)-.5,p1=part,x=lat+n1*.16;float l=ln(x*.9-.06*sin(p1*5.),mix(2.1,.6,p1)); // insect wing: midrib, forking side veins, faint cells
      for(int i=0;i<2;i++){float sd=i==0?1.:-1.;float y=max(x*sd,0.);float f=p1*5.5-y*1.9+n1*1.1+float(i)*.45;float a=lw(f,mix(1.35,.55,y))*step(.015,x*sd)*step(.05,p1);float g=p1*11.-y*(1.2+2.2*n2)+n2*2.6;float b=lw(g,.5)*smoothstep(.3,.42,y)*step(0.,x*sd);l=max(l,max(a,b*.55));}
      l*=uVeins;alb=mix(alb,vec3(.45,.22,.42),l*.85);ink=l*.35;alpha=max(1.-.85*vK.y,l*.8);alb*=1.+.10*smoothstep(.5,.54,fb(q*4.+8.));}
    // mouth and nostrils
    if(vE.z>0.&&flesh||vE.z>0.&&hard){float a=abs(ang-.5);float sm=vLips.z,my=.18+.035*sin(sm*2.6+.4),side=step(1.5,vE.w),bitten=vE.w-2.*floor(vE.w*.5+.01);
      float gape=smoothstep(.02,.1,vLips.y);float m=ln(a-my,1.15)*step(sm,.82)*step(-.9,sm)*(1.-gape)*(1.-side);ink=max(ink,m*.95);
      if(gape>0.){float f=vLips.x,tri=abs(fract(sm*4.5)-.5)*2.,bite=.05+.17*tri*bitten*smoothstep(.12,.3,vLips.y),e=min(f,1.-f),in1=smoothstep(.0,.035,e-.04)*gape; // inside: dark flesh, and teeth where the genome gives it some
        float w=max(fwidth(e),1e-4),tooth=bitten*smoothstep(-w,w,bite-e);ink=mix(ink,0.,in1);alb=mix(alb,mix(vec3(.47,.15,.17),vec3(.2,.06,.09),smoothstep(.1,.42,e)),in1);alb=mix(alb,vec3(.96,.92,.82),tooth*in1);ink=max(ink,max(ln(e-.04,1.),bitten*ln(e-bite,.7)*step(.06,e))*gape);}float no=length(vec2((abs(ang-.5)-.335)*circ,s-vE.z*.02-rad*.12)/rad)-.085;ink=max(ink,inside(-no)*.8*step(-.4,sm)*(1.-side));}
  }
  if(web){float N=3.+floor(vE.w*.34),v=clamp(k,0.,1.),dd=fb(q*9.)-.5; // branching veins
    float x=(ang-.5)*(1.-.25*v)+.0,a=abs(fract((ang+dd*.10*v)*N)-.5),w1=mix(1.7,.55,v);float l=0.;
    float t=(ang*N);l=lw(t+dd*.35*v+.5,w1);
    float y=v*7.+abs(fract(t+.5)-.5)*2.6*(1.+dd);float sd=step(.5,h1(vec3(floor(t+.5),floor(y),4.)));l=max(l,lw(y+dd*.8,.55)*smoothstep(.0,.2,v)*(.35+.4*sd));
    vec4 c=voro(vec3(ang*N*2.2,v*9.,vI.y));l=max(l,(1.-smoothstep(0.,.05,c.y-c.x))*.28*(1.-smoothstep(.05,.15,fwidth(v*9.)*uDpx)));
    float e=ln(1.-v,1.6);l*=uVeins;ink=max(ink,l*.62);alb=mix(alb,alb*vec3(.8,.62,.72),l*.6);alb*=mix(1.12,.88,abs(ang-.5)*.6+v*.25);alb=mix(alb,alb*1.13,.6*smoothstep(.5,.54,fb(q*5.+8.))*uMottle);
    alpha=1.-.78*vK.y;alpha=max(alpha,l*.75*step(.3,vK.y));}
  else if(skinny&&vK.y>=.3&&!(blade&&vK.y>.45))alpha=1.-.93*vK.y;
  // lineage crescents on both shoulders
  if(uEmblem>.01&&vE.x>-900.&&kind<1.5){float a=abs(ang<.5?ang:1.-ang),L=vE.y;vec2 d=vec2(s-vE.x,(a-.135)*6.28318*rad)/L;d.x=-d.x;d.y+=d.x*.18;float m=0.;for(int i=0;i<2;i++){vec2 p=d-vec2(float(i)*.7-.35,0);float r1=length(p*vec2(1.,.92))-.5,r2=length((p-vec2(.27,0))*vec2(1.,.86))-.47;m=max(m,inside(min(-r1,r2)));}
    alb=mix(alb,vec3(.82,.30,.26)*(.9+.25*g1),m*uEmblem*.92*seam);ink*=1.-m*.8;}
  if(kind<3.5&&uYoung>0.){float g=dot(alb,vec3(.3,.55,.15));alb=mix(alb,mix(vec3(g),vec3(.93,.68,.6),.8),uYoung);} // pigment comes last
  if(kind==4.){ // eye: axis, up, side in k,s,part
    float c=k,r=acos(clamp(c,-1.,1.));bool hunter=vK.z>.5;float iris=inside(.92-r),pu=hunter?inside(1.-length(vec2(vB.x*5.2,vA.z*1.75))) : inside(.6-r);float ray=.85+.3*h1(vec3(floor(atan(vA.z,vB.x)*14.),1.,2.));
    vec3 base=hunter?vec3(.2,.12,.12):vec3(.11,.08,.1);alb=mix(base,vC*ray*(1.15-.5*smoothstep(.4,.92,r)),iris);alb=mix(alb,vec3(.05,.035,.06),pu*step(0.,c));gloss=vK.x;ink=0.;}
  vec3 N=normalize(vN),toEye=uFlat>.5?vec3(0,0,1):-vP;if(dot(N,toEye)<0.)N=-N;
  if(uRelief>.01&&skinny&&!web){float bh=hgt+(vK.w*.5+.12)*fb(q*(flesh?22.:14.))*uR*.012;vec3 dx=dFdx(vP),dy=dFdy(vP),r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);vec3 gr=sign(det)*(dFdx(bh)*r1+dFdy(bh)*r2);N=normalize(abs(det)*N-uRelief*clamp(gr/max(abs(det),1e-20),-1.2,1.2)*abs(det));}
  if(kind==6.){float bh=organ(vK.z,normalize(vec3(k,s,part)),max(vE.w,.5),vI.y,alb,gloss)*rad/max(vE.w,.5);vec3 dx=dFdx(vP),dy=dFdy(vP),r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);vec3 gr=sign(det)*(dFdx(bh)*r1+dFdy(bh)*r2);N=normalize(N-min(uRelief*2.,1.6)*clamp(gr/max(abs(det),1e-20),-1.1,1.1));}
  float fres=1.-max(dot(N,normalize(toEye)),0.);
  if(uXray<.01&&skinny&&!web&&!blade&&vK.y>=.3)alpha=mix(alpha,1.-.25*vK.y,smoothstep(.35,1.,fres));
  if(uXray>.01&&skinny){alpha=mix(alpha,(kind==4.?.5:.10+.6*fres*fres),uXray);}
  if(uSil>.5)alpha=1.;
  if(uDry>.001&&kind<3.5){float g=dot(alb,vec3(.3,.59,.11)),k=smoothstep(.45,1.,uDry),flake=fb(q*5.+3.);alb=mix(alb,mix(vec3(g),vec3(.80,.71,.60),.5)*(.92+.3*flake),.85*uDry);gloss*=1.-uDry;alpha=mix(alpha,1.,.75*uDry); // the skin turns dull and pale, and then it cracks
    if(k>0.){vec4 v=voro(q*vec3(9.,13.,13.)+fb(q*7.)*1.2);float e=v.y-v.x,w=.02+.09*k,crack=smoothstep(w+.05,w-.02,e)*smoothstep(.9-.75*k,1.-.75*k,flake+.25);alb=mix(alb,vec3(.33,.2,.17),crack*.85);ink=max(ink,crack*.5);}}
  // hatch coordinate: distance to the nearest contour line, with a density that follows screen size
  float hc=web?k*20.:s/uR*60.+top*1.2;float fw=max(length(vec2(dFdx(hc),dFdy(hc))),1e-5)*clamp(uLine,uDpx*.55,uDpx*1.7)*5.2,lod=log2(fw),l0=floor(lod),fr=lod-l0;float c0=hc*exp2(-l0);float t0=abs(fract(c0)-.5)*2.,t1=abs(fract(c0*.5+.25)-.5)*2.;float hat=max(1.-t0-fr*.0,0.);hat=mix(1.-t0,max(1.-t1*2.,0.)*1.,smoothstep(.5,1.,fr));
  o0=vec4(clamp(alb,0.,1.),clamp(ink,0.,1.)*D*min(uLine/.8,1.));
  o1=vec4(N.xy,min((-vP.z-uCam)/uScale,4.8),vI.y+1.+uSelf); // 5 and more means nothing is there
  o2=vec4(clamp(gloss,0.,1.),clamp(alpha,0.,1.)*uFade,(min(kind,7.)/16.)+glow*.5,hat);
}`;

  // Tubes: the strands and rungs of DNA (dna.js). One round bar, drawn many times: each bends from p to q along the ways it leaves and arrives, with a round end on both sides
  const tubeVS = HEAD + `
layout(location=0) in vec4 a; layout(location=1) in vec4 p; layout(location=2) in vec4 q; layout(location=3) in vec4 u; layout(location=4) in vec4 v; layout(location=5) in vec4 col; // a: how far along, angle, out from the middle line, and beyond the end. p, q: ends and thickness. u: way out, number. v: way in, opacity. col: colour and light
uniform mat4 uVP,uV; out vec3 vN,vP; out vec2 vH; flat out vec4 vC; flat out vec2 vI;
void main(){float t=a.x,s=1.-t,r=mix(p.w,q.w,t);vec3 d=q.xyz-p.xyz,P=p.xyz*(1.+2.*t)*s*s+u.xyz*t*s*s+q.xyz*t*t*(3.-2.*t)-v.xyz*t*t*s,T=6.*t*s*d+u.xyz*s*(1.-3.*t)+v.xyz*t*(3.*t-2.);
  T=normalize(length(T)>1e-6?T:vec3(0,0,1));vec3 w=abs(d.z)<.8*length(d)?vec3(0,0,1):vec3(0,1,0),A=normalize(cross(T,w)),B=cross(A,T),N=(A*cos(a.y)+B*sin(a.y))*a.z+T*a.w;P+=N*r;
  vN=mat3(uV)*N;vP=(uV*vec4(P,1)).xyz;vH=vec2(t*length(d)+a.w*r,r);vC=col;vI=vec2(u.w,v.w);gl_Position=uVP*vec4(P,1);}`;
  const tubeFS = HEAD + `
in vec3 vN,vP; in vec2 vH; flat in vec4 vC; flat in vec2 vI; uniform float uScale,uCam,uDpx,uLine;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
void main(){vec3 N=normalize(vN);N=normalize(vec3(N.xy,max(N.z,.001)));float hc=vH.x*3.,fw=max(length(vec2(dFdx(hc),dFdy(hc))),1e-5)*clamp(uLine,uDpx*.55,uDpx*1.7)*5.2,lod=log2(fw),l0=floor(lod),c0=hc*exp2(-l0),t0=abs(fract(c0)-.5)*2.,t1=abs(fract(c0*.5+.25)-.5)*2.; // lines for the engraving, as on a body
  o0=vec4(mix(vC.rgb,vec3(1),max(vC.w,0.)*.5),0);o1=vec4(N.xy,min((-vP.z-uCam)/uScale,4.8),vI.x+1.);o2=vec4(.45,vI.y,step(.5,vC.w)*.5,mix(1.-t0,max(1.-t1*2.,0.),smoothstep(.5,1.,lod-l0)));}`;

  // Cubes that stand on the map (roam.js), one drawn many times
  const boxVS = HEAD + `
layout(location=0) in vec3 a; layout(location=1) in vec3 b; layout(location=2) in vec4 p; // a: a corner, 0 to 1. b: the way its side looks. p: where the cube stands, its size, opacity
uniform mat4 uVP,uV; out vec3 vN,vP,vQ; flat out vec2 vI; flat out float vL;
void main(){vL=b.z>.5?1.07:abs(b.x)>.5?.9:.98;vQ=vec3(p.xy,0)+a*p.z;vN=mat3(uV)*b;vP=(uV*vec4(vQ,1)).xyz;vI=vec2(8192.+8.*float(gl_InstanceID),p.w);gl_Position=uVP*vec4(vQ,1);}`;
  const boxFS = HEAD + `
in vec3 vN,vP,vQ; flat in vec2 vI; flat in float vL; uniform float uScale,uCam,uDpx,uLine; uniform vec3 uCol; // vL: each pair of sides has a tone of its own, so that the three sides one sees never look the same
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
void main(){float hc=dot(vQ,vec3(1.1,1.1,3.)),fw=max(length(vec2(dFdx(hc),dFdy(hc))),1e-5)*clamp(uLine,uDpx*.55,uDpx*1.7)*5.2,lod=log2(fw),l0=floor(lod),c0=hc*exp2(-l0),t0=abs(fract(c0)-.5)*2.,t1=abs(fract(c0*.5+.25)-.5)*2.; // lines for the engraving, as on a body
  o0=vec4(uCol*vL,.011);o1=vec4(normalize(vN).xy,min((-vP.z-uCam)/uScale,4.8),vI.x);o2=vec4(.05,vI.y,0,mix(1.-t0,max(1.-t1*2.,0.),smoothstep(.5,1.,lod-l0)));}`;

  // What grows and lies on the ground of a biome (flora.js), each shape drawn many times. a: place and how much the wind moves it. b: normal and which part. c: colour and what it is. d: along, across, width, gloss. p: where it stands and its size. r: turn, lean, seed. t: tint, opacity
  const floraVS = HEAD + `
layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; layout(location=3) in vec4 d; layout(location=4) in vec4 p; layout(location=5) in vec4 r; layout(location=6) in vec4 t;
uniform mat4 uVP,uV; uniform float uTime,uSwing; uniform vec4 uPush[4]; out vec3 vN,vP,vW,vG,vM; out vec4 vC,vD,vI; // vI: seed, number of the part, how solid, size. It is the same at all corners of a triangle, but not declared flat: Safari would rewrite the triangles for every single shape (WebKit bug 246335)
vec3 set(vec3 q){q.z-=dot(q.xy,r.yz);q.xy+=r.yz*q.z;float C=cos(r.x),S=sin(r.x);return vec3(C*q.x-S*q.y,S*q.x+C*q.y,q.z);}
void main(){vec3 q=set(a.xyz*p.w),n=normalize(set(b.xyz)),P=q+p.xyz;float w=a.w*p.w;
  if(w>0.){float f=dot(p.xy,vec2(.35,.22))+r.w*3.;vec2 s=vec2(sin(uTime*.9+f)+.5*sin(uTime*2.1+f*1.7+a.x*2.),.7*cos(uTime*.7+f*1.3)+.3*sin(uTime*1.9+a.y*3.))*.05*w*uSwing;P.xy+=s;P.z-=.3*length(s);
    for(int i=0;i<4;i++){vec2 e=P.xy-uPush[i].xy;float l=length(e),R=uPush[i].z,k=R>0.?smoothstep(R,.1*R,l)*smoothstep(uPush[i].w*2.2,uPush[i].w*.6,P.z)*min(1.,a.w*2.):0.;P.xy+=e/max(l,.05)*k*R*.5;P.z-=k*.06;}} // a body that comes through pushes the leaves aside
  vG=P;vM=a.xyz;vW=n;vN=mat3(uV)*n;vP=(uV*vec4(P,1)).xyz;vC=vec4(c.rgb*t.rgb,c.w);vD=d;vI=vec4(r.w,floor(mod(b.w*7.+r.w*701.,760.)),t.w,p.w);gl_Position=uVP*vec4(P,1);}`;
  const floraShadowFS = HEAD + `out vec4 o;void main(){o=vec4(1);}`;
  const floraFS = HEAD + NOISE + `
in vec3 vN,vP,vW,vG,vM; in vec4 vC,vD,vI; uniform float uScale,uCam,uDpx,uLine,uTime; uniform vec3 uSoil;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
float ln(float d,float w){float a=max(fwidth(d),1e-6),l=max(uLine,.8),n=min(l,uDpx)*.6;return 1.-smoothstep(w*l-n,w*l+n,abs(d)/a);} // a line where d is 0, w wide. It gets no thinner than one point
// moss close by: tiny leaves that stand upright, so it looks like velvet, bright at its tips and at the edge of every cushion. c: its colour, W: the way the surface looks, edge: from 0 to 1 how much it turns away from the eye
vec3 velvet(vec3 c,vec3 P,vec3 W,float edge,float px){float fine=smoothstep(.085,.025,px),a=vn(P*2.6+5.),b=vn(P*21.)*.55+vn(P*44.)*.45;float k=vn(P*7.+3.)*.65+vn(P*15.)*.35;c*=.80+.40*a;c*=mix(1.,.62+.62*smoothstep(.22,.62,k),fine);c*=1.+(b-.5)*.95*fine;c=mix(c,c*vec3(1.28,1.24,1.15)+vec3(.02,.02,.005),.6*smoothstep(.56,.74,b)*fine*smoothstep(-.1,.6,W.z));return c*(1.+.25*smoothstep(.5,.95,edge));}
float rows(float x,float w){float a=max(fwidth(x),1e-6),l=max(uLine,.8),n=min(l,uDpx)*.6;return (1.-smoothstep(w*l-n,w*l+n,abs(fract(x)-.5)/a))*(1.-smoothstep(.14,.34,a*l));}
void main(){float kind=floor(vC.w+.01),under=step(.25,fract(vC.w+.01)),ink=0.,gloss=vD.w,glow=0.,h=0.,code=1.,seed=vI.x*37.;vec3 N=normalize(vN),W=normalize(vW),c=vC.rgb;if(N.z<0.){N=-N;W=-W;}
  vec3 M=vM*vI.w;float size=vI.w,grain=length(fwidth(vG)),edge=1.-N.z;vec3 green=kind==1.||kind==3.?velvet(mix(vec3(.23,.285,.11),vec3(.36,.415,.17),smoothstep(.3,.7,fb(vG*1.6))),vG,W,edge,grain):vec3(0);
  if(kind==0.){ // a leaf: midrib, side veins that run forward, one half a little darker. Brown ones are blotched and darker towards the edge
    float u=vD.x,x=vD.y,w=vD.z*size,b=fb2(vec2(u*3.+seed,x*1.5)),dead=smoothstep(.02,.12,c.r-c.g);c*=.86+.3*b;c*=x>0.?1.:.87;float mid=ln(x*(1.-.3*u),mix(1.1,.6,u)),side=rows(u*7.-abs(x)*1.5+.25*(b-.5),.55)*smoothstep(.98,.8,abs(x));
    c=mix(c,mix(c*1.35+.05,c*.55,dead),mid*.7*smoothstep(.03,.1,w));ink=max(side*.4*smoothstep(.1,.22,w),mid*.35*dead);
    if(dead>.0){float q=fb2(vec2(u*9.+seed*3.,x*3.+u*2.));c=mix(c,c*vec3(.58,.5,.48),dead*(.75*smoothstep(.56,.62,q)+.35*smoothstep(.6,1.,abs(x))));c=mix(c,c*1.2+.04,dead*.6*smoothstep(.36,.3,q));}else code=3.;}
  else if(kind==1.){ // bark: long ridges with cracks between them, and moss on whatever looks up
    vec2 q=vec2(vD.y*22.*max(vD.z,.12)*2.2,vD.x*1.1);float a=vn2(q+seed),b=vn2(q*vec2(2.3,3.1)+7.),r=abs(a*.7+b*.3-.5);h=.05*smoothstep(0.,.16,r)*min(1.,vD.z*2.);c*=.74+.5*smoothstep(0.,.3,r)+.24*(b-.5);ink=max(ink,smoothstep(.05,.0,r)*.75*smoothstep(.05,.2,vD.z));
    float m=W.z+1.5*(fb2(vG.xy*1.4+3.)-.5)+.7*(vn(vG*5.)-.5)+.3*(vn(vG*13.)-.5);m=smoothstep(.70,.76,m)*smoothstep(.2,.35,vD.z);if(m>.5)code=2.;c=mix(c,green,m);h=mix(h,.05*vn(vG*5.),m);ink*=1.-m;}
  else if(kind==2.){float t=vD.x,a=vD.y;if(under>.5){float g=rows(a*46.,.8);c*=.86+.2*vn2(vec2(a*92.,1.));ink=max(ink,g*.55*smoothstep(.05,.2,vD.z*size));} // gills
    else{float b=fb(M*5.+seed);c*=.82+.36*b;c=mix(c,c*.72,.6*smoothstep(.3,.0,t));vec2 q=vec2(a*13.,t*4.5),id=floor(q),f=fract(q)-.5;float s=h2(id+floor(seed));c=mix(c,mix(c,vec3(.96,.88,.72),.75),step(.62,s)*smoothstep(.3,.2,length(f+.3*(vec2(h2(id+3.),h2(id+9.))-.5))*1.2)*smoothstep(.95,.7,t)*smoothstep(.2,.3,vD.z*size));}}
  else if(kind==3.&&under>.5){float a=fb(vG*5.+seed),b=vn(vG*23.);c*=.72+.42*a+.22*b;c=mix(c,c*1.5,.5*smoothstep(.03,.0,abs(vn(vG*4.+seed)-.5)));} // a pebble: smooth, some with a pale vein
  else if(kind==3.){float a=fb(vG*1.7+seed),b=fb(vG*6.+seed);c*=.62+.5*a+.3*(b-.5);h=.1*b;ink=max(ink,smoothstep(.02,.0,abs(fb(vG*1.1+seed*3.)-.47))*.6); // stone: grain, a crack, and crusts of pale lichen
    float l=fb(vG*1.15+20.+seed)+.24*(vn(vG*7.)-.5)+.12*(vn(vG*17.)-.5),k=smoothstep(.515,.53+grain,l-.09*step(.1,fract(vC.w+.01)));c=mix(c*(1.-.35*smoothstep(.5,.55,l)*(1.-k)),mix(vec3(.66,.73,.64),vec3(.95,.98,.90),smoothstep(.3,.7,vn(vG*15.+3.))),.9*k);h=mix(h,.05*vn(vG*13.),k);ink*=1.-k;
    float m=W.z+1.1*(fb(vG*1.2+9.)-.5)+.4*(b-.5);m=smoothstep(.93,.98,m);if(m>.5)code=2.;c=mix(c,green,m);h=mix(h,.05*vn(vG*5.),m);ink*=1.-m;}
  else if(kind==4.){code=2.;c=velvet(c,vG,W,edge,grain);h=.06*vn(vG*5.)+.05*vn(vG*7.+3.)+.015*vn(vG*21.);} // moss
  else if(kind==5.){float a=fb(vM*4.+seed);c=mix(c*.78,c*1.25,smoothstep(.3,.7,a+.25*W.z));c=mix(c,vec3(.95,.8,.62),.5*step(.86,h1(floor(vM*46.+seed*9.))));}
  else if(kind==6.)c*=.88+.24*vn2(vec2(vD.x*9.,vD.y*3.));
  else if(kind==7.){glow=1.;c*=.9+.25*sin(uTime*1.3+seed);}
  else if(kind==8.){float t=vD.x,g=fract(t*7.+.25*vn2(vec2(vD.y*9.,3.)));c*=t>.5?.78+.3*smoothstep(0.,.5,g):.7+.4*vn2(vec2(vD.y*30.,2.));ink=t>.5?.5*smoothstep(.12,.0,min(g,1.-g)):0.;} // the end of a log: rings
  else if(kind==9.){float b=vn(vG*9.),d=vn(vG*24.);c*=uSoil*(.72+.32*b+.28*d);gloss=0.;h=.04*b+.02*d;if(under>.5)code=0.;} // loose earth, in the colour of the ground. under: a heap of it that runs out into the ground, with hardly a line around it
  if(h>0.){vec3 dx=dFdx(vP),dy=dFdy(vP),r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);N=normalize(abs(det)*N-1.3*clamp(g/max(abs(det),1e-20),-1.1,1.1)*abs(det));}
  float hc=dot(vG,vec3(3.,3.,6.)),fw=max(length(vec2(dFdx(hc),dFdy(hc))),1e-5)*clamp(uLine,uDpx*.55,uDpx*1.7)*5.2,lod=log2(fw),l0=floor(lod),c0=hc*exp2(-l0),t0=abs(fract(c0)-.5)*2.;
  o0=vec4(clamp(c,0.,1.),clamp(ink,0.,1.)*min(uLine/.8,1.));o1=vec4(N.xy,min((-vP.z-uCam)/uScale,4.8),10016.+8.*floor(vI.y+.5));o2=vec4(clamp(gloss,0.,1.),vI.z,code/16.+glow*.5,1.-t0);}`;

  // Clouds of smell (prowl.js). First every puff is added up as a soft spot in a small picture: its colour, how dense, and how far away. Then mistFS makes one blurred cloud of all of them, that rolls slowly over the land
  const puffVS = HEAD + `
layout(location=0) in vec3 p; layout(location=1) in float r; layout(location=2) in vec4 c; layout(location=3) in float k; uniform mat4 uVP,uV; uniform float uCam; out vec2 q; flat out vec4 vC; flat out float vZ,vK; // p, r: middle and radius. c: colour, how strong. k: how much of it comes through the fog
void main(){q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec3 P=p+(vec3(uV[0][0],uV[1][0],uV[2][0])*q.x+vec3(uV[0][1],uV[1][1],uV[2][1])*q.y*.82)*r;vC=c;vK=k;vZ=-(uV*vec4(p,1)).z-uCam;gl_Position=uVP*vec4(P,1);}`;
  const puffFS = HEAD + `in vec2 q; flat in vec4 vC; flat in float vZ,vK; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){float d=max(0.,1.-dot(q,q));d*=d*vC.a;o0=vec4(vC.rgb*d,d);o1=vec4(vZ*d,vK*d,0,0);}`;
  // the finished cloud, a quarter as fine as the picture each way: it is blurred anyway. Colour times cover and cover, depth times cover
  const hazeFS = HEAD + NOISE + `
in vec2 uv;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;uniform sampler2D uP,uZ;uniform mat4 uInvV;uniform vec2 uTan;uniform vec3 uEye;uniform float uCam,uTime,uNight;
float soft(vec2 p){return vn2(p)*.62+vn2(p*2.1+5.)*.28+vn2(p*4.3+9.)*.1;}
void main(){o0=o1=vec4(0);vec2 cell=vec2(.5)/(uTan*uCam),k9=cell*.65;if(texture(uP,uv).a+texture(uP,uv+k9).a+texture(uP,uv-k9).a+texture(uP,uv+vec2(k9.x,-k9.y)).a+texture(uP,uv+vec2(-k9.x,k9.y)).a<.004)return; // no smell as far as the billows reach
  vec3 back=uInvV[2].xyz,e=uEye+mat3(uInvV)*vec3((uv*2.-1.)*uTan*uCam,0),G=e-back*(e.z/back.z);vec2 g=G.xy,t=vec2(uTime*.07,-uTime*.05); // the place on the land behind this point: the billows belong to the land, not to the screen
  vec2 w=vec2(soft(g*.6+t),soft(g*.6+31.-t))-.5,v=uv+w*1.3*cell;vec4 c=texture(uP,v);if(c.a<.004)return;
  float n=soft(g*.95+w-t*1.6+7.),d=c.a*(.45+1.15*smoothstep(.2,.8,n)),up=texture(uP,v+vec2(-.3,.5)*cell).a; // denser here, thinner there
  vec2 zk=texture(uZ,v).rg/c.a;float a=.7*(1.-exp(-1.7*d))*zk.y; // the fog lies over the finished cloud: many faint puffs would add up to a dense one
  vec3 k=c.rgb/c.a;k=mix(k,vec3(1),(uNight>.5?.1:.22)*smoothstep(.25,-.25,up-c.a)+.12*(n-.5));o0=vec4(k*a,a);o1=vec4(zk.x*a,0,0,0);}`;
  const mistFS = HEAD + `
in vec2 uv;out vec4 o;uniform sampler2D uP,uZ,uA1;uniform float uR;
void main(){vec4 c=texture(uP,uv);if(c.a<.001){o=vec4(0);return;}float a=c.a,s=texture(uA1,uv).z;if(s<5.)a*=smoothstep(-.35,.45,s*uR-texture(uZ,uv).r/c.a); // what stands in front of the cloud hides it
  o=vec4(c.rgb/c.a,a);}`;

  // the soil: a wide triangle at one height that puts back what an empty picture holds, so that whatever lies below it is hidden and the land is drawn there
  const soilVS = HEAD + `uniform mat4 uVP; uniform vec4 uAt; void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;gl_Position=uVP*vec4(uAt.xy+p*uAt.w,uAt.z,1);}`;
  const soilFS = HEAD + `layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; void main(){o0=vec4(0);o1=vec4(0,0,9,0);o2=vec4(0);}`;
  // The air of a biome, over the finished drawing: shafts of light where the sun falls through, mist over the land that nobody has seen yet, and paler colours where it is only remembered. uKnown: what is remembered, and what is seen at this moment. uOpen: 1 lifts the mist
  // the shafts of light, a quarter as fine as the picture each way, because they are soft: how much light hangs over a place of the ground, and how much of it is left above a height of 1, 2 and 4 cells
  const raysFS = HEAD + NOISE + `
in vec2 uv;out vec4 o;uniform sampler2D uLand,uKnown;uniform mat4 uInvV;uniform vec2 uTan;uniform vec3 uEye,uL;uniform float uCam,uTime,uHalf,uKnow,uOpen,uCalm;
void main(){vec3 back=uInvV[2].xyz,e=uEye+mat3(uInvV)*vec3((uv*2.-1.)*uTan*uCam,0),G=e-back*(e.z/back.z);float t=uCalm>.5?0.:uTime,j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));vec2 across=normalize(vec2(-uL.y,uL.x));o=vec4(0);
  for(int i=0;i<20;i++){float h=(float(i)+.3+.4*j)/20.*7.;vec3 X=G+back*(h/back.z);vec2 g=X.xy-uL.xy/max(uL.z,.3)*h;if(max(abs(g.x),abs(g.y))>uHalf)continue;float b=smoothstep(.45,.75,texture(uLand,g/(2.*uHalf)+.5).b);if(b<=0.)continue;float ray=.12+1.35*smoothstep(.42,.66,vn2(vec2(dot(g,across)*1.25,t*.05)))*(.45+.55*smoothstep(.25,.6,vn2(vec2(dot(g,across)*4.1+7.,3.))));o+=b*ray*(1.-h/7.)*(uOpen>=1.?1.:mix(texture(uKnown,g/(2.*uKnow)+.5).r,1.,uOpen))/20.*step(vec4(0,1,2,4),vec4(h));}}`;
  const veilFS = HEAD + NOISE + `
in vec2 uv;out vec4 o;uniform sampler2D uS,uA1,uB1,uB2,uRays,uKnown;uniform mat4 uInvV;uniform vec2 uTan,uRes;uniform vec3 uEye,uL,uMist,uSunCol;uniform float uCam,uR,uTime,uHalf,uKnow,uClear,uOpen,uCalm;
float roll(vec2 p){mat2 r=mat2(.8,-.6,.6,.8);float v=vn2(p)*.42;p=r*p*1.7+5.;v+=vn2(p)*.28;p=r*p*1.8+9.;v+=vn2(p)*.18;p=r*p*1.9+3.;return v+vn2(p)*.12;}
void main(){vec4 s=texture(uS,uv);vec3 c=s.rgb,back=uInvV[2].xyz,e=uEye+mat3(uInvV)*vec3((uv*2.-1.)*uTan*uCam,0),G=e-back*(e.z/back.z),P=G,Q;float z=texture(uA1,uv).z,thin=0.;if(z<5.)P=e-back*(z*uR+uCam);if(P.z<0.)P=G;Q=P;if(uClear>.5){float y=texture(uB1,uv).z;if(y<z){thin=texture(uB2,uv).y;Q=e-back*(y*uR+uCam);if(Q.z<0.)Q=P;}}
  float t=uCalm>.5?0.:uTime;vec2 k=max(texture(uKnown,P.xy/(2.*uKnow)+.5).rg,texture(uKnown,G.xy/(2.*uKnow)+.5).rg);k=mix(k,max(k,texture(uKnown,Q.xy/(2.*uKnow)+.5).rg),smoothstep(.3,.95,thin)); /* what lets the land shine through lets the mist through too */ float past=max(length(P.xy)-mix(uKnow,uHalf,uOpen)+2.5,0.)*.45; // what stands in front of known land shows as well, or the mist would cut a plant in two
  vec2 d=.5/vec2(textureSize(uRays,0));vec4 r=.25*(texture(uRays,uv+d)+texture(uRays,uv-d)+texture(uRays,uv+vec2(d.x,-d.y))+texture(uRays,uv+vec2(-d.x,d.y)));float a=P.z,light=a<1.?mix(r.x,r.y,a):a<2.?mix(r.y,r.z,a-1.):a<4.?mix(r.z,r.w,.5*a-1.):r.w*max(0.,(7.-a)/3.); // only what hangs in front of this point
  c+=uSunCol*vec3(.92,.84,.62)*light*.95*(1.-.45*dot(c,vec3(.33)));if(past<=0.&&(uOpen>=1.||min(k.r,k.g)>=1.)){o=vec4(c,s.a);return;} // no mist here
  float lum=dot(c,vec3(.3,.59,.11)),old=(1.-k.g)*(1.-uOpen);c=mix(c,mix(vec3(lum),uMist*(.35+.75*lum),.5),.5*old); // only remembered
  vec2 q=G.xy*.24+vec2(t*.03,-t*.018),w=vec2(roll(q*1.3+3.),roll(q*1.3+17.))-.5;float n=roll(q+w*.9),b=roll(q*2.3-w*1.2+vec2(-t*.05,t*.02)+40.),f=1.-smoothstep(.16,.84,k.r+(b-.5)*.9*(1.-abs(2.*k.r-1.)));f*=1.-uOpen;f=max(f,smoothstep(0.,1.,past));
  vec3 m=uMist*(.88+.20*smoothstep(.34,.66,n)+.10*smoothstep(.40,.62,b));o=vec4(mix(c,m,f),s.a);}`;

  const fullVS = HEAD + `out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0,1);}`;

  const aoFS = HEAD + NOISE + `
in vec2 uv;out vec4 o;uniform sampler2D uA1,uB1;uniform vec2 uTan;uniform float uR,uCam,uClear;
float dz(vec2 u){float a=texture(uA1,u).z;if(uClear>.5)a=min(a,texture(uB1,u).z);return a;}
vec3 pos(vec2 u,float d){float z=d*uR+uCam;return vec3((u*2.-1.)*uTan*z,-z);}
void main(){vec4 a=texture(uA1,uv);if(uClear>.5){vec4 b=texture(uB1,uv);if(b.z<a.z)a=b;}if(a.z>5.){o=vec4(1);return;}
  vec3 P=pos(uv,a.z),N=vec3(a.xy,sqrt(max(0.,1.-dot(a.xy,a.xy))));float occ=0.,rot=h2(gl_FragCoord.xy)*6.283;
  for(int i=0;i<18;i++){float f=(float(i)+.5)/18.,r=sqrt(f)*.17*uR/(a.z*uR+uCam),t=rot+float(i)*2.399;vec2 u=uv+vec2(cos(t),sin(t))*r/uTan*.5;float d=dz(u);if(d>5.)continue;vec3 v=pos(u,d)-P;float l=length(v);occ+=max(dot(v/l,N)-.12,0.)*smoothstep(.3*uR,.04*uR,l);}
  o=vec4(clamp(1.-occ/18.*3.1,0.,1.));}`;

  const shading = extra => HEAD + extra + NOISE + `
in vec2 uv;out vec4 o;
uniform sampler2D uA0,uA1,uA2,uB0,uB1,uB2,uAO;uniform sampler2DShadow uShadow;
uniform mat4 uInvV,uLVP;uniform vec3 uL,uEye;uniform vec2 uTan,uRes;
uniform float uFlat,uR,uCam,uEdge,uClear,uBands,uSoft,uShadowAmt,uAoAmt,uRim,uSss,uGloss,uMute,uSat,uBright,uGround,uGz,uDeferTone,uTime,uYaw,uPitch,uMarksGround,uEarth,uViolet,uWide,uLines,uGrass,uNeon,uBlades,uHatch,uTintAmt,uDpx,uNight,uXray;
uniform vec2 uGo,uSun,uFeet;uniform int uWaves;uniform vec4 uWave[6];uniform float uFeel;uniform vec4 uGoal,uRing[3];uniform vec3 uGoalCol,uRingCol[3],uBed;uniform float uGrid;uniform vec3 uGridCol;uniform vec3 uShTint,uLight,uRimCol,uBgA,uBgB,uGroundCol,uTint,uCtr,uNeonA,uNeonB,uInkCol;uniform int uBg;
vec3 toLab(vec3 c){c=pow(c,vec3(2.2));vec3 l=vec3(dot(c,vec3(.4122,.5363,.0515)),dot(c,vec3(.2119,.6807,.1074)),dot(c,vec3(.0883,.2817,.6300)));l=pow(max(l,0.),vec3(1./3.));return vec3(dot(l,vec3(.2105,.7936,-.0041)),dot(l,vec3(1.978,-2.4286,.4506)),dot(l,vec3(.0259,.7828,-.8087)));}
vec3 toRgb(vec3 l){vec3 c=vec3(l.x+.3963*l.y+.2158*l.z,l.x-.1056*l.y-.0639*l.z,l.x-.0895*l.y-1.2915*l.z);c=c*c*c;return pow(max(vec3(dot(c,vec3(4.0767,-3.3077,.2310)),dot(c,vec3(-1.2685,2.6098,-.3413)),dot(c,vec3(-.0042,-.7034,1.7076))),0.),vec3(1./2.2));}
vec3 grade(vec3 c){vec3 l=toLab(c);float ch=length(l.yz),lim=mix(ch,.115*(1.-exp(-ch/.085))+.012*step(.001,ch),uMute);l.yz*=ch>1e-4?lim/ch:1.;l.yz*=uSat;l.x=mix(l.x,.34+l.x*.58,uMute*.75);l.yz+=vec2(.004,.012)*uMute;c=toRgb(l);float g=dot(c,vec3(.3,.59,.11));return mix(c,uTint*(.35+g*.9),uTintAmt)*uBright;}
float shad(vec3 P){vec4 q=uLVP*vec4(P,1);vec3 c=q.xyz*.5+.5;if(any(lessThan(c.xy,vec2(0)))||any(greaterThan(c.xy,vec2(1))))return 1.;float s=0.,r=1.3/2048.,t=h2(gl_FragCoord.xy)*6.28;for(int i=7;i>=0;i--){if(i==3&&(s<.001||s>3.999)){s*=2.;break;} /* the outer half agrees: no edge of a shadow is near */ float a=t+float(i)*2.399,m=sqrt(float(i)+.5)*r;s+=texture(uShadow,vec3(c.xy+vec2(cos(a),sin(a))*m,c.z));}vec2 e=abs(c.xy-.5)*2.;return mix(s/8.,1.,uEdge>0.?smoothstep(uEdge,1.,length(e)):0.);}
// Backdrops that are places stand still while the camera turns: everything lies in a fixed direction. Returns the height above the skyline in heights of the picture. D: the way out to there, seen from above
float outward(vec2 u,out vec2 D){float cy=cos(uYaw),sy=sin(uYaw),cp=cos(uPitch),sp=sin(uPitch);vec2 t=(u*2.-1.)*uTan;vec3 d=vec3(cy,sy,0)*t.x+vec3(-sp*sy,sp*cy,cp)*t.y-vec3(sy*cp,-cy*cp,sp);float len=max(length(d.xy),1e-4);D=d.xy/len;return atan(d.z,len)*2.166+.258;}
#define SIDE(v) (atan(D.x*v.y-D.y*v.x,dot(D,v))*2.166)
vec3 h3(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
// one row of rainforest: n trees of one kind round the circle, their feet at the height foot, about size high. Straight trunks with wide roots, crowns in three tiers that grow into each other. sun: which side is lit
vec4 forest(vec2 D,float y,float n,float seed,float foot,float size,float sun,vec3 dark,vec3 light){vec4 o=vec4(0);if(y>foot+size*1.5||y<foot-.01)return o;float an=atan(D.y,D.x)*n/6.2831853,cw=13.609/n,e=.0024;
  for(int j=-1;j<=1;j++){float id=floor(an)+float(j);vec3 h=h3(vec2(mod(id+n*2.,n),seed));float S=size*(.78+.42*h.y);vec2 q=vec2((an-id-.3-.4*h.x)*cw,y-foot)/S;if(q.y>1.24||abs(q.x)>.52)continue;float E=e/S,sway=.012*sin(uTime*.7+h.z*40.);
    float x=q.x-(h.z-.5)*.16*q.y*q.y,up=clamp((q.y-.5)/.36,0.,1.),side=.2*pow(up,1.4),w=.017*(1.25-.5*q.y)+.05*exp(-q.y*17.),wd=min(abs(x)-w,min(abs(x+side),abs(x-side*.9))-.009),wood=smoothstep(E,-E,wd)*step(q.y,1.);
    o.rgb=mix(o.rgb,mix(dark*1.15,mix(light,vec3(.8,.78,.68),.42),smoothstep(-.3,.5,x/w*sun)*.75),wood);o.a=max(o.a,wood);if(q.y<.5)continue;
    x-=sway;float lump=fb2(vec2(x,q.y)*11.+h.xy*50.)-.5,leaf=vn2(vec2(x,q.y)*62.+h.yz*50.)-.5;
    for(int k=0;k<3;k++){vec2 c=k==0?vec2(.02,1.):k==1?vec2(-.21,.82+.07*h.x):vec2(.2,.86-.07*h.x),R=k==0?vec2(.27,.17):vec2(.24,.135),d=(vec2(x,q.y)-c)/R;d.y*=d.y<0.?1.7:1.;float m=length(d)+lump*1.25+leaf*.34,cov=smoothstep(.06,-.06,m-.92),t=d.y*.75+d.x*.3*sun-lump*2.2+leaf*.9;
      vec3 col=mix(dark,mix(dark,light,.55),smoothstep(-.42,-.34,t));col=mix(col,light,smoothstep(.3,.38,t));o.rgb=mix(o.rgb,col,cov);o.a=max(o.a,cov);}}
  return o;}
// plants with broad arching leaves at the edge of the forest
vec4 broad(vec2 D,float y,float n,float seed,float foot,float size,vec3 dark,vec3 light){vec4 o=vec4(0);if(y>foot+size*1.3||y<foot-.03)return o;float an=atan(D.y,D.x)*n/6.2831853,cw=13.609/n,e=.0024;
  for(int j=-1;j<=1;j++){float id=floor(an)+float(j);vec3 h=h3(vec2(mod(id+n*2.,n),seed));float S=size*(.7+.55*h.y);vec2 q=vec2((an-id-.25-.5*h.x)*cw,y-foot)/S;if(abs(q.x)>1.||q.y>1.1)continue;float E=e/S;q.y+=.85*q.x*q.x;q.x+=.03*sin(uTime*1.2+h.z*30.+q.y*2.)*q.y;
    float R=length(q),th=atan(q.y,q.x)/3.1415927*7.+h.z;for(int i=0;i<2;i++){float f=th+float(i)*.5,k=floor(f),g=h3(vec2(k,id*3.+float(i))).x,L=.72+.36*g,l=(fract(f)-.5)*.4488*R,w=.115*sin(3.1415927*pow(clamp(R/L,0.,1.),.75));float in1=smoothstep(E,-E,abs(l)-w)*step(R,L);
      vec3 col=mix(dark,light,(.25+.55*g+.2*float(i))*(l>0.?1.:.72)*(.5+.5*min(1.,R*1.6)));col=mix(col,light*1.12,smoothstep(E,-E,abs(l)-.004)*.6);o.rgb=mix(o.rgb,col,in1);o.a=max(o.a,in1);}}
  return o;}
vec3 jungle(vec2 u){vec2 D;float y=outward(u,D),toSun=dot(D,uSun),sun=clamp(1.6*(D.x*uSun.y-D.y*uSun.x),-1.,1.),e=.0024,E=uEarth,ring=atan(D.y,D.x)*2.166;vec3 mist=mix(uBgB,vec3(1),.35),dark=uGroundCol*vec3(.36,.5,.5),lit=uGroundCol*vec3(.86,1.,.74),c;
  if(y<-.2){float tuft=vn(vec3(D*430.,y*44.)),field=vn(vec3(D*24.,y*20.));return mix(mix(dark,lit,.34+E*(.2*smoothstep(.35,.6,tuft)+.3*smoothstep(.3,.7,field))),mist,.36+.22*smoothstep(-.34,-.2,y));} // more grass, down the slope
  c=mix(uBgB,uBgA,smoothstep(-.12,.75,y));c=mix(c,vec3(1.,.99,.9),.35*pow(max(toSun,0.),3.)*smoothstep(1.3,0.,y));
  if(y>0.&&y<1.7){float cl=fb(vec3(D*3.,y*4.5+uTime*.003)),cu=smoothstep(-.02,.22,y)*smoothstep(1.7,.8,y)*E;c=mix(c,vec3(1.,.995,.97),smoothstep(.53,.57,cl)*cu*.75);c=mix(c,vec3(1),smoothstep(.6,.63,cl)*cu*.8);}
  float roll=y<.4?.05*(vn(vec3(D*3.+uTime*.006,uTime*.02))-.5):0.,wisp=y<.4?.35+.65*smoothstep(.3,.7,.6*vn(vec3(D*3.2+vec2(uTime*.012,-uTime*.008),y*4.))+.4*vn(vec3(D*9.-uTime*.01,y*9.))):0.;
  #define FOG(at,wd,k) c=mix(c,mist,(k)*exp(-pow((y-(at)-roll)/(wd),2.))*wisp);
  if(y<.4)for(int i=0;i<2;i++){float f=float(i),h=.2-f*.07+(fb(vec3(D*(2.6+f),f*7.+1.))-.5)*(.42-.12*f)+.05*(vn(vec3(D*(30.+14.*f),f))-.5)+.022*(vn(vec3(D*(75.+30.*f),f))-.5);if(y<h+.01){ // far hills under trees
      vec2 p=vec2(ring,y*1.5)*(15.-3.*f),id=floor(p);float best=9.,t=0.;p.x+=.2*sin(p.y*2.);for(int j=0;j<9;j++){vec2 n=id+vec2(j%3-1,j/3-1);vec3 a=h3(n+f*31.);vec2 d=p-n-.15-.7*a.xy;float m=dot(d,d);if(m<best){best=m;t=d.y+.3*d.x*sun+.35*(a.z-.5);}}
      vec3 far=mix(mix(dark,lit,.3+.32*smoothstep(-.12,.06,t)+.38*smoothstep(.22,.36,t)),mix(uBgA,mist,.55),.68-.2*f);c=mix(c,far,smoothstep(e,-e,y-h));}
    FOG(.05-.06*f,.1,.8)}
  if(E>.01){vec4 t=forest(D,y,158.,3.,-.09,.34,sun,mix(dark,mist,.42),mix(lit,mist,.36));c=mix(c,t.rgb,t.a*E);FOG(-.07,.09,.75)
    t=forest(D,y,96.,11.,-.15,.5,sun,mix(dark,mist,.1),mix(lit,mist,.08));c=mix(c,t.rgb,t.a*E);FOG(-.14,.07,.6)
    if(y<.07){float bush=-.1+.1*(fb(vec3(D*13.,5.))-.5);c=mix(c,mix(dark,lit,.25*step(.52,vn(vec3(D*46.,y*44.)))),smoothstep(e*2.,-e*2.,y-bush)*E);t=broad(D,y,96.,41.,-.17,.2,mix(dark,mist,.12),mix(lit,mist,.1));c=mix(c,t.rgb,t.a*E);t=broad(D,y,61.,23.,-.21,.21,dark,lit);c=mix(c,t.rgb,t.a*E);}
    // a few giants close by: a trunk with buttress roots that leaves the picture, its leaves overhead, and lianas
    float an=ring*9./13.609,top=9.;vec3 bark=mix(dark,vec3(.42,.34,.24),.55);for(int j=0;j<2;j++){float id=floor(an-.5)+float(j);vec3 h=h3(vec2(mod(id+18.,9.),51.));float x=(an-id-.32-.36*h.x)*1.512,w=.034+.018*h.y+.1*exp(-(y+.2)*11.)*(.8+.2*sin(atan(x,.02)*6.));top=min(top,.74-.36*exp(-x*x*(2.2+2.*h.z)));
      if(abs(x)<w+.01&&y>-.22){float g=vn2(vec2(x*70.+.8*sin(y*9.),y*7.+h.z*9.)),t=x/w*sun+.9*(g-.5);vec3 col=mix(bark*.72,bark*1.18,smoothstep(-.35,-.25,t));col=mix(col,mix(bark,vec3(.86,.8,.62),.4),smoothstep(.42,.52,t));float climb=.62*vn2(vec2(x*46.+3.,y*34.+h.x*20.))+.38*vn2(vec2(x*110.,y*90.))+.12*sin(y*16.+h.y*9.+x*18.);col=mix(col,mix(dark,lit,.35+.5*smoothstep(.62,.66,climb)),smoothstep(.53,.55,climb));float bd=abs(x)-w-.004*(g-.5);c=mix(c,col,smoothstep(e,-e,bd)*E);}}
    if(y>.05){float vn1=ring*70./13.609,id=floor(vn1);vec3 h=h3(vec2(id,31.));float x=(fract(vn1)-.5-.12*sin(y*7.+h.x*20.+uTime*.5))*.1944,end=top-.06-.3*h.y,k=floor(y*30.+h.x),s=mod(k,2.)*2.-1.;vec2 l=vec2(x*s-.012,(fract(y*30.+h.x)-.45)/30.);l.y+=l.x*.5;
      float on=step(.52,h.z)*step(end,y);c=mix(c,dark*1.1,on*smoothstep(e,-e,abs(x)-.0026)*E);c=mix(c,mix(dark,lit,.45),on*smoothstep(e,-e,length(l*vec2(1.,2.1))-.0125)*E);
      float big=vn(vec3(D*8.,y*4.))-.5,lump=fb(vec3(D*30.,y*15.))-.5,leaf=vn(vec3(D*170.,y*80.))-.5,edge=top+.14*big+.13*lump+.035*leaf-y,t=lump*2.2+leaf*.75+big*.8-.25*smoothstep(0.,-.2,edge);vec3 col=mix(dark*.92,mix(dark,lit,.45),smoothstep(-.1,-.04,-t));col=mix(col,mix(dark,lit,.85),smoothstep(.36,.42,-t));c=mix(c,col,smoothstep(e*1.4,-e*1.4,edge)*E);}}
  return c;}
vec3 desert(){return mix(uGroundCol,uShTint*1.5,uViolet);} // the sand at dusk, violet on land
vec3 bg(vec2 u,float open){vec2 p=(u-.5)*vec2(uRes.x/uRes.y,1.);
  if(uBg==0){return uBgA*(1.-.03*dot(p,p))+(uGrid>0.?0.:(fb2(u*vec2(3.,4.))-.5)*.018);}
  if(uBg==4)return jungle(u);
  if(uBg==1){ // a desert at dusk
    vec2 D;float y=outward(u,D),sun=dot(D,uSun);
    vec3 c=mix(uBgB,uBgA,smoothstep(-.18,.62,y+.03*(fb(vec3(D*4.3,y*9.))-.5)));c=mix(c,uBgB*vec3(1.1,1.04,.92),.6*pow(max(sun,0.),2.)*smoothstep(1.1,-.1,y));c*=mix(vec3(1),vec3(.93,.9,1.),.5*smoothstep(.3,-1.,sun));
    vec2 m=vec2(SIDE(vec2(.596,.803)),y-.26);float md=length(m)-.17,e=.0028;c=mix(c,mix(uBgB*1.12+.05,vec3(1.,.93,.82),.55),smoothstep(e,-e,md)*uEarth);c=mix(c,c*vec3(.94,.88,.9),smoothstep(e,-e,md)*smoothstep(.5,.55,fb2(m*14.))*uEarth);c=mix(c,mix(uBgB,vec3(1,.95,.9),.35),smoothstep(e,-e,length(m-vec2(-.33,.07))-.035)*uEarth);
    vec2 n=vec2(SIDE(uSun),y-.2);float nd=length(n);c+=uBgB*.3*exp(-nd*3.2);c=mix(c,vec3(1.,.97,.86),smoothstep(e,-e,nd-.1)*uEarth); // no sun, moon or clouds under water
    float cl=smoothstep(.56,.6,fb(vec3(D*3.4,y*7.+uTime*.004)))*smoothstep(-.05,.2,y)*smoothstep(1.6,.7,y)*uEarth;c=mix(c,mix(c,vec3(1.,.9,.84),.45),cl*.7);
    float ang=atan(D.y,D.x)*11./6.2831853,id=floor(ang),h7=h2(vec2(mod(id+22.,11.),7.)),h8=h2(vec2(mod(id+22.,11.),8.)),far=abs(ang-id-.3-.4*h8)*1.237,wd=.05+.07*h7,butte=(.09+.1*h7)*smoothstep(wd,wd*.25,far)*step(.25,h7); // eleven places round the circle where a butte can stand
    float V=min(uViolet*3.,1.);vec3 dune=desert(); // on land the mountains have the colour of the ground, the far ones with a little more haze
    for(int i=0;i<4;i++){float f=float(i),h=.0-f*.042+(fb(vec3(D*(3.+f),f*9.+3.))-.5)*(.42-.06*f)+(i==1?butte:0.);vec3 hc=mix(mix(uBgA,uBgB,.55),dune,mix(.22+.24*f,.88+.04*f,V));hc=mix(hc,hc*.93,step(.52,fb(vec3(D*15.,y*26.+f*4.))));hc*=1.+.06*sun;c=mix(c,hc,smoothstep(e,-e,y-h));}
    return mix(c,dune,smoothstep(-.2,-.26,y));}
  if(uBg==2){float r=length(p-vec2(-.12,.18));vec3 c=mix(uBgA,uBgB,smoothstep(0.,.95,r));float a=atan(p.x+.25,.95-p.y);float ray=smoothstep(.45,.8,vn2(vec2(a*13.+uTime*.05,1.)))*smoothstep(-.6,.6,p.y);c+=uBgA*.35*ray*open;
    if(open>.01)for(int i=0;i<3;i++){float f=float(i)+2.;vec2 g=p*f*5.+vec2(uYaw*f,uTime*.04*f);vec2 id=floor(g);float h=h2(id+f*7.);vec2 q=fract(g)-.5-(vec2(h2(id+3.),h2(id+5.))-.5)*.7;c+=open*uRimCol*.5*step(.72,h)*smoothstep(.05*(h+.2),.0,length(q))*(.5+.5*sin(uTime*1.3+h*40.));}return c;}
  if(uBg==3){float y=u.y-uPitch*.12;vec3 c=mix(uBgB,uBgA,smoothstep(.05,.75,y));return c*(1.08-.35*dot(p,p));}
  return uBgA;}
#ifdef LAND
// the ground of a biome (biome.js, trek.js). uLand: moss, how far inside water (.5 is its edge, 8 cells for the whole range), sunlight, dimness under plants. uKnown: see veilFS
uniform sampler2D uLand;uniform float uHalf;uniform vec3 uSunCol,uShade,uLampCol;uniform vec4 uLamp,uMum;uniform int uRings;uniform vec4 uRip[8];uniform float uStream; // uStream: how fast the water runs along x, in cells a second. 0 is a place with still pools, as the forest. Where it runs, the moss of uLand says under water how much it foams
vec4 field(vec2 g){return texture(uLand,g/(2.*uHalf)+.5);}
// how much sun reaches a place, from 0 to 1. The light falls at a slant, and the leaves above let its edge tremble
float sunAt(vec3 P){vec2 g=P.xy-uL.xy/max(uL.z,.3)*max(P.z,0.);float b=field(g).b;if(b<.06)return 0.;if(b>.92)return 1.; /* too far from an edge for the trembling to matter */float f=vn2(g*1.3+vec2(uTime*.16,-uTime*.11))*.6+vn2(g*3.7+vec2(-uTime*.21,uTime*.13))*.4-.5;return smoothstep(.36,.62,b+f*.6*smoothstep(0.,.3,b)*smoothstep(1.25,.7,b));}
vec3 lampAt(vec3 P){float d=length(P-uLamp.xyz)/uLamp.w;return uLampCol*exp(-d*d*2.5);}
float cellPx(){return 2.*uTan.x*uCam/uRes.x*uDpx;} // the length of one point of the screen, in cells
// the shore of a brook: pebbles of two sizes that lie close together, washed pale
vec3 gravel(vec2 g,float px){vec3 c=mix(vec3(.36,.32,.26),vec3(.47,.42,.34),vn2(g*5.));vec2 l=normalize(uL.xy);for(int o=0;o<2;o++){float f=o==0?4.6:2.1,best=9.;vec2 id=floor(g*f+float(o)*3.7),at=vec2(0);vec3 who=vec3(0);for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 n=id+vec2(i,j);vec3 h=h3(n+float(o)*31.);if(o==1&&h.z<.45)continue;vec2 d=(g*f+float(o)*3.7-n-.5-(h.xy-.5)*.55)*vec2(1.,1.+.35*h.x);float q=length(d)/(.36+.16*h.y);if(q<best){best=q;at=d;who=h;}}
    float e=px*f*2.2+.02,on=smoothstep(1.+e,1.-e,best);vec3 col=mix(vec3(.52,.51,.49),vec3(.80,.76,.67),fract(who.x*9.7));col=mix(col,vec3(.62,.50,.42),step(.86,fract(who.y*7.3)));col*=.80+.30*smoothstep(-.6,.7,dot(at,l)/max(best,.2))+.10*(1.-best);c=mix(c*(1.-.45*smoothstep(1.7,1.,best)*(1.-on)),col,on);}return c;}
// running water. w: how far inside it, foam: how much it foams there, bed: what lies under it
vec3 running(vec2 g,float w,float foam,vec3 bed,float sn,vec3 light,float dim,vec2 n){float t=uTime*uStream;vec2 q=g+.55*(vec2(vn2(g*.4+3.),vn2(g*.4+40.))-.5)+n*.6;
  float a=vn2(vec2(q.x*.34-t*.34,q.y*1.35)),b=vn2(vec2(q.x*.75-t*.86,q.y*2.6+9.)),d=vn2(vec2(q.x*1.7-t*2.1,q.y*4.4+20.)),run=a*.46+b*.34+d*.2,deep=smoothstep(.0,2.6,w);
  vec3 c=mix(vec3(.30,.52,.46),vec3(.10,.29,.28),deep);c=mix(c,c*1.32+.035,.75*smoothstep(.50,.57,run));c=mix(c,c*.80,.6*smoothstep(.43,.36,run));c=mix(bed*vec3(.62,.84,.76),c,.30+.62*smoothstep(0.,1.5,w));
  c=c*mix(light,vec3(1),.5)*(1.-.35*dim);float mid=smoothstep(.9,2.6,w),lace=b*.55+d*.45,f=.62*mid*smoothstep(.655,.70,run);f=max(f,.8*smoothstep(.46,.60,lace+.55*foam-.28)*smoothstep(.02,.3,foam));f=max(f,.72*smoothstep(.40,.52,lace+.2-.9*w)*step(w,.42));
  return mix(c,vec3(.93,.97,.94)*mix(light,vec3(1),.72),f)+uSunCol*.30*sn*smoothstep(.70,.76,d*.6+b*.4)*(1.-f);}
// moss on the ground: domes of all sizes that stand on the earth, close together in some places and with bare earth between them in others. The eye looks along v and meets the highest of them first, so they hide each other like real ones.
// Returns colour and cover. dark: how much of the light they keep from the earth beside them
// Whatever cannot be seen is left out before it is worked out: this is the most costly part of a biome's picture
vec4 mossy(vec2 g,float has,float px,out float dark){dark=0.;if(has<.1)return vec4(0);vec3 v=uInvV[2].xyz,n=vec3(0,0,1e-3);vec2 w=g+.42*(vec2(vn2(g*1.7+4.),vn2(g*1.7+31.))-.5)+.13*(vec2(vn2(g*6.5+4.),vn2(g*6.5+31.))-.5),e=v.xy/max(v.z,.3),l=uL.xy/max(uL.z,.3);
  float fine=smoothstep(.085,.025,px),leaf=vn2(g*19.)*.55+vn2(g*41.)*.45,top=0.,on=0.,own=0.,sum=1e-3,high=1.,near=0.,reach=max(1.6,1.01+.57*sqrt(max(dot(e,e),dot(l,l)))); /* as far as a dome can be from here, in its own radius, and still be seen, throw its shadow here or have young moss around it: it is at most .56 as high as it is wide */reach*=reach;
  for(int o=0;o<2;o++){float f=o==0?.95:2.4,off=float(o)*7.3;vec2 id=floor((w+e*.1)*f+off);for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 c=id+vec2(i,j);vec3 h=h3(c+77.+float(o)*50.);vec2 at=(c+.5+(h.xy-.5)*.8-off)/f;
    float r=(o==0?.46+.32*h.z:.36+.36*h.z)/f*(1.+.14*(leaf-.5)),H=r*(.36+.2*h.x);vec2 d=(w-at)/r;if(dot(d,d)>reach)continue;
    float least=(o==0?.16:.36)+.72*fract(h.x*7.7+h.y*3.3+h.z*5.1),much=field(at).r;if(much*1.1<least)continue;much*=.30+.80*smoothstep(.36,.66,vn2(at*.55+20.));if(much<least)continue;
    vec2 E=e/r,S=l/r;float C=dot(d,d)-1.,q=1./(H*H),A=dot(E,E)+q,B=dot(d,E),D=B*B-A*C;
    if(D>0.){float z=(sqrt(D)-B)/A;float s=exp(z*26.);n+=normalize(vec3((d+E*z)/r,z*q))*s;own+=h.y*s;sum+=s;if(z>top){top=z;high=H;}on=max(on,clamp(sqrt(D)/A/(H*sqrt(2.*px/r)),0.,1.));} // where two meet they grow into each other
    near=max(near,smoothstep(1.5,-.2,C));
    float As=dot(S,S)+q,Bs=dot(d,S),Ds=Bs*Bs-As*C;if(Ds>0.&&(C<0.||Bs<0.))dark=max(dark,smoothstep(0.,.35,sqrt(Ds)/As/H));dark=max(dark,.55*smoothstep(.45,.0,C));}}own/=sum;
  // around them the youngest moss, low and thin, that lets the earth look through and fades out over it
  float t=vn2(w*9.+3.)*.5+vn2(w*22.)*.5,young=smoothstep(.0,.09,.30*near+.2*(vn2(g*1.7+70.)-.5)+t-.64)*min(1.,has*2.);vec3 thin=mix(vec3(.13,.165,.06),vec3(.29,.34,.14),leaf)*(1.-.5*dark);if(on<=0.)return vec4(thin,.92*young);
  // tufts: small knobs on every dome that catch the light on one side
  float k=vn2(w*8.+9.)*.62+vn2(w*17.)*.38,k2=vn2((w+l*.05)*8.+9.)*.62+vn2((w+l*.05)*17.)*.38,up=top/max(high,.1),lit=clamp(.12+.88*dot(normalize(n),uL)+.85*(k-k2)*fine,0.,1.15);
  vec3 c=mix(vec3(.075,.10,.04),mix(vec3(.325,.39,.155),vec3(.44,.49,.21),smoothstep(.3,.7,vn2(g*.5+60.)*.6+.4*own)),lit)*(.45+.55*smoothstep(0.,.8,up));c*=1.+(leaf-.5)*.7*fine;c=mix(c,c*vec3(1.26,1.22,1.15)+vec3(.02,.02,.005),.55*smoothstep(.55,.72,leaf)*lit*fine);
  return vec4(mix(thin,c,on),max(on,.92*young));}
vec3 floorAt(vec2 g,float s){float px=cellPx(),b=fb2(g*3.9+11.),home=length(g-uMum.xy),dark=0.;vec4 f=field(g),moss=uStream>0.&&f.g>.5?vec4(0):mossy(g,f.r+(b-.5)*.12,px,dark);float m=moss.a;vec3 c=moss.rgb;
  if(m<1.){float a=fb2(g*.8+3.);c=mix(vec3(.25,.185,.14),vec3(.37,.28,.205),smoothstep(.3,.7,a))*(.72+.56*b);vec2 k=g*6.,id=floor(k),q=fract(k)-.5;float h=h2(id+5.),d=length(q-(vec2(h2(id+1.),h2(id+8.))-.5)*.6)-.06-.16*h2(id+3.);c=mix(c,mix(vec3(.16,.12,.1),vec3(.55,.44,.32),h2(id+17.)),step(h,.42)*smoothstep(.06,-.02,d)*.8); // crumbs of earth and wood
    c=mix(c*(1.-.62*dark),moss.rgb,m);}
  float w=(f.g-.5)*8.;if(w>-1.25-2.*px)w+=(fb2(g*2.1+7.)-.5)*.5; // far from the water it does not matter how its edge runs
  if(home<uMum.z+1.){float an=atan(g.y-uMum.y,g.x-uMum.x),th=abs(fb2(vec2(an*7.+.6*sin(home*1.3),home*.5)+90.)-.5);c=mix(c,vec3(.52,.47,.54),.34*smoothstep(.016,.004,th)*smoothstep(uMum.z+.3,uMum.z-.8,home)*(1.-.5*m));c=mix(c,vec3(.93,.70,.36),.35*smoothstep(.13,.02,abs(home-uMum.z+.18*(vn2(g*2.)-.5)))*smoothstep(.35,.6,vn2(g*3.3)));} // Mother's finest roots, and where they end
  if(uStream>0.){float k=smoothstep(-1.9,-.9,w+1.5*(b-.5));if(m<1.)c=mix(c*1.16,c,m);if(k>0.)c=mix(c,gravel(g,px),k);} // by a brook the ground is lighter, and pebbles lie along the shore
  float shore=smoothstep(uStream>0.?-.3:-.75,-.02,w);c*=mix(vec3(1),uStream>0.?vec3(.70,.70,.68):vec3(.56,.54,.52),shore); // wet earth
  float sn=sunAt(vec3(g,0));vec3 light=mix(uShade*(1.-.34*s),uSunCol,sn*(1.-.85*s));float dim=f.a*(.62-.3*sn);
  if(w>0.){vec2 n=vec2(vn2(g*2.6+uTime*.22)-vn2(g*2.6+9.-uTime*.18),vn2(g*2.6+17.-uTime*.2)-vn2(g*2.6+31.+uTime*.16))*.5;for(int i=0;i<uRings;i++){vec4 v=uRip[i];vec2 e=g-v.xy;float l=length(e),z=(l-v.z)/.13;n+=e/max(l,.05)*v.w*(exp(-z*z)*z*2.+.6*exp(-pow(z+2.6,2.))*(z+2.6));}
    if(uStream>0.)return mix(running(g,w,f.r,c,sn,light,dim,n),uInkCol,.6*smoothstep(px*1.5,px*.4,w)*uLines);
    float deep=smoothstep(0.,1.5,w);vec3 bed=c*mix(vec3(.72,.82,.72),vec3(.30,.42,.40),deep);vec2 e=g*.5+n*.9+vec2(.03*uTime,0);float gap=fb2(e)+.35*(vn2(e*3.1)-.5),sky=smoothstep(.52,.66,gap),leaf=smoothstep(.42,.30,gap);
    vec3 r=mix(vec3(.17,.27,.25),vec3(.55,.70,.69),sky);r=mix(r,vec3(.09,.16,.15),.6*leaf);c=mix(bed,r,.42+.22*deep+.1*sky);c=c*mix(light,vec3(1),.55)*(1.-.35*dim);c+=uSunCol*.5*sn*smoothstep(.62,.7,vn2(g*5.+n*4.+uTime*.3));
    c*=1.-.38*smoothstep(.34,0.,w+.16*dot(normalize(uL.xy),vec2(field(g+vec2(.3,0)).g-field(g-vec2(.3,0)).g,field(g+vec2(0,.3)).g-field(g-vec2(0,.3)).g))*8.);c=mix(c,vec3(.80,.89,.86),.34*smoothstep(.05+px,.02,abs(w-.11)));}
  else{vec3 alb=c;c*=light*(1.-dim)*mix(vec3(1),vec3(.62,.71,.76),m*sn);c+=alb*lampAt(vec3(g,0));}
  return mix(c,uInkCol,.75*smoothstep(px*1.5,px*.4,abs(w))*uLines);}
#endif
// what is marked on the land, on the ground and on top of stones: how far the led creature can leap or fly now, or what a button is about, as a line around it, and the land inside a little lighter or darker. And the place that is walked to, a mark that whoever comes steps over: a dot in a ring, in two for a run, or in a ring of dots for going quietly
// g: the place, f: how much of a cell one dot of the screen is. uRing: where, how far, how clear. uGoal: where, how large the rings are, and 1 for a run, -1 for quiet
vec3 marked(vec3 c,vec2 g,vec2 dx,vec2 dy){for(int i=0;i<3;i++)if(uRing[i].w>0.){vec2 e=g-uRing[i].xy;float l=max(length(e),1e-4),q=l-uRing[i].z,f=length(vec2(dot(dx,e),dot(dy,e)))/l+1e-5;c=mix(c,uRingCol[i],uRing[i].w*max(.62*smoothstep(uDpx*.9+.6,uDpx*.9-.4,abs(q)/f),.07*smoothstep(.6,-.6,q/f)));}
  if(uGoal.z>0.){vec2 e=g-uGoal.xy;float q=length(e),f=length(vec2(dot(dx,e),dot(dy,e)))/max(q,1e-4)+1e-5,r=abs(q-.34*uGoal.z);if(uGoal.w>.5)r=min(r,abs(q-.52*uGoal.z));if(uGoal.w<-.5){float a=atan(e.y,e.x)*1.90986;r=max(0.,length(vec2(q-.34*uGoal.z,(fract(a)-.5)*.5236*q))-uDpx*.5*f);}c=mix(c,uGoalCol,.62*smoothstep(uDpx*.9+.6,uDpx*.9-.4,min(r,max(q-.05,0.))/f));}return c;}
vec4 shade(vec4 c0,vec4 c1,vec4 c2,float ao){float code=c2.z*16.,glow=step(7.9,code);float kind=floor(mod(code+.3,8.));
  vec3 a=grade(c0.rgb),N=vec3(c1.xy,sqrt(max(0.,1.-dot(c1.xy,c1.xy))));float z=c1.z*uR+uCam;vec3 vp=vec3((uv*2.-1.)*uTan*(uFlat>.5?uCam:z),-z),P=(uInvV*vec4(vp,1)).xyz,n=mat3(uInvV)*N,V=uFlat>.5?vec3(0,0,1):normalize(-vp);
  float nl=dot(n,uL);bool web=kind==3.;if(web)nl=abs(nl)*.75+.25;
  float sh=mix(1.,shad(P+n*uR*.018+uL*uR*.006),uShadowAmt);if(kind>4.5)sh=1.;bool box=c1.w>8000.&&c1.w<9990.;if(box)sh=mix(1.,sh,smoothstep(.02,.2,nl)); /* the side of a cube that is turned away from the light is dark already */

#ifdef LAND
  bool moss=kind==2.&&c1.w>9999.;if(moss)a=c0.rgb; // as bright and as green as the moss on the ground
  float sn=sunAt(P);sh=mix(1.-.45*(1.-sh),sh,sn);
#endif
  float t=(nl*.5+.5);t*=mix(1.,.42+.58*sh,1.);t*=mix(1.,ao,uAoAmt);bool rough=uBands>=.5&&t>.16&&t<.82;float ww=rough||uBands>=.5&&uGloss>.01&&c2.x>.12?fb(P/uR*6.)-.5:0.;if(rough)t+=ww*.1+(fb(P/uR*17.)-.5)*.05; /* further into the dark or the light the edge between them cannot come */
  float tone;if(uBands<.5)tone=smoothstep(.12,.92,t);else{float x=clamp((t-.24)/.5,0.,.9999)*uBands,f=floor(x),g=smoothstep(1.-uSoft*1.6-.02,1.,fract(x));tone=clamp((f+g)/uBands,0.,1.);}
  if(box)tone=mix(tone,1.,.42); /* and their dark sides are paler than those of a body */float drawn=tone;if(uDeferTone>.01)tone=mix(tone,1.,uDeferTone);
  vec3 lit=a*uLight,dk=a*uShTint*(uNight>.5?vec3(1):mix(vec3(1),a*.6+.55,.35));
#ifdef LAND
  if(moss)dk=a*vec3(.50,.52,.36);
#endif
  vec3 c=mix(dk,lit,tone);

#ifdef LAND
  if(c1.w<8000.)c=mix(c,c*1.22+.02,1.-.6*sn);c*=mix(uShade*1.12,uSunCol,sn*(.3+.7*sh))*(moss?mix(vec3(1),vec3(.62,.71,.76),sn):vec3(1))*(1.-.5*field(P.xy).a*exp(-max(P.z,0.)*1.1)*(1.-.5*sn));c+=a*lampAt(P)*(.4+.6*max(dot(n,normalize(uLamp.xyz-P)),0.));
#endif
  if(c1.w<8000.)c+=a*a*vec3(1.1,.55,.4)*uSss*exp(-pow((nl-.02)*3.2,2.))*.42*(web?1.6:1.);if(web)c+=a*uSss*.28*max(dot(-n*sign(dot(n,uL)),V),0.);
  float fr=1.-max(dot(N,V),0.);c+=uRimCol*uRim*(uNight>.5?1.15*smoothstep(.58,.88,fr)*(1.-.45*tone) /* at night a thinner edge, or smooth bodies turn white */:smoothstep(.55,.85,fr))*(uNight>.5?1.:(.45+.55*smoothstep(-.2,.5,N.y)))*(kind==4.?0.:kind==6.?.22:1.);
  vec3 H=normalize((transpose(mat3(uInvV))*uL)+V);float sp=max(dot(N,H),0.),gl=c2.x;
  if(kind==4.){vec3 h2v=normalize(vec3(-.42,.52,.74));c+=vec3(1.,.98,.94)*smoothstep(.955,.97,dot(N,h2v))*1.0;c+=vec3(.5,.5,.55)*smoothstep(.985,.992,dot(N,normalize(vec3(.4,-.38,.8))))*.7;}
  else if(uGloss>.01&&gl>.12){float e=mix(.995,.955,gl);float w=uBands<.5?pow(sp,mix(20.,130.,gl))*gl*.6:smoothstep(e,e+.012,sp+ww*.02)*.55*min(gl*1.5,1.);c+=vec3(1.,.97,.9)*w*uGloss*sh;}
  if(uBands<.5)c+=a*.1*sp*sp;
  if(kind==5.)c=mix(c,c0.rgb,.45);
  if(glow>.5){float pu=.85+.15*sin(uTime*2.4);c=mix(c,a*1.25+.25,.85)*(1.15+.9*pu*uNight);drawn=1.;}

#ifdef LAND
  if(uStream>0.&&c1.w>9999.){float w=(field(P.xy).g-.5)*8.;c*=mix(1.,.58,smoothstep(.13,.05,P.z)*smoothstep(-.1,.1,w));if(n.z>.8&&P.z>.1){float k=2.*uTan.x*uCam/uRes.x;c=marked(c,P.xy,vec2(k,0),vec2(0,k));}} // stones are wet where they meet the water
  if(P.z<-.015&&c1.w<8000.){float w=(field(P.xy).g-.5)*8.;c=mix(c,vec3(.16,.24,.21)*mix(uShade,uSunCol,.6*sn),smoothstep(0.,.1,w)*(.42+.5*smoothstep(0.,.45,-P.z)));} // what is under water
#endif
  if(uNight>.5&&c0.a<.01&&kind<3.5){float v=fb(P/uR*9.);c+=uRimCol*.16*smoothstep(.6,.66,v)*(.6+.4*sin(uTime*1.5+v*30.));}
  return vec4(c,drawn);}
// grass: a green tint, and on it short blades. The ray is followed down through layers above the ground; the first blade it meets is seen
vec3 grass(vec3 c,vec2 g,vec3 rd,float a,float deep){float px=max(fwidth(g.x),fwidth(g.y))*14.,near=smoothstep(.8,.3,px)*(1.-.8*smoothstep(.4,.85,-rd.z)),left=1.,lit=0.;vec2 back=rd.xy/max(-rd.z,.14);
  if(a*near>.01)for(int i=15;i>=0;i--){if(left<.03)break;float z=(float(i)+.5)/16.;vec2 k=(g+back*z*.12)*14.;k=mat2(.82,.57,-.57,.82)*k;k.x+=.5*mod(floor(k.y),2.);vec2 id=floor(k),f=fract(k)-.5;float h=(.25+.75*h2(id+61.))*(.5+.5*a);
    vec2 o=(vec2(h2(id+5.),h2(id+13.))-.5)*.55,bend=(vec2(h2(id+23.),h2(id+37.))-.5)*1.1*z*z;float w=.24*(1.-z/h),v=step(z,h)*smoothstep(px*.5,-px*.5,length(f-o-bend)-w)*left;lit+=v*(.15+.9*z/h)*(.75+.5*h2(id+71.));left-=v;}
  vec3 green=mix(vec3(.82,.92,.6),vec3(.73,.87,.5),deep);green*=mix(1.,mix(.84,.76+.6*lit/max(1.-left,.01),1.-left),near);return c*mix(vec3(1),green,a);}
// neon: the ground of the night. Rings of light like the lines of a map, a paler net between them and points that breathe, on the dark. Shadow puts the light out
vec2 rings(vec2 g,out float w){float lift=fb2(g*vec2(1.15,1.25)+11.)*9.+.35*fb2(g*5.);w=max(fwidth(lift),1e-4);float d=abs(fract(lift)-.5),major=step(2.5,mod(floor(lift),3.));return vec2(smoothstep(w*1.6+.012+.012*major,0.,d)*(.75+.55*major),exp(-d*(11.-3.*major)));} // the line, and the light round it
vec3 neon(vec3 c,vec2 g,float r,float up,float s){float w,w2,fade=smoothstep(3.3*mix(1.,2.4,step(1.5,uWide)),.7,r)*up;if(fade<.004)return c;
  vec2 a=rings(g,w),b=rings(g*.3+4.,w2),l=mix(b*smoothstep(.55,.2,w2),a,smoothstep(.42,.16,w));float wave=.72+.28*sin(uTime*.9-r*3.2); // from far away a map with fewer lines takes over
  vec3 hue=mix(uNeonA,uNeonB,smoothstep(.38,.62,fb2(g*.8+31.))),col=mix(hue,vec3(1),.25);
  vec2 k=g*5.,id=floor(k),f=fract(k)-.5;float h=h2(id+71.),dot1=length(f-(vec2(h2(id+3.),h2(id+8.))-.5)*.7),wd=fwidth(k.x)+fwidth(k.y),on=step(h,.3)*(.45+.55*sin(uTime*1.4+h*90.))*smoothstep(.9,.3,wd);
  float spot=on*(smoothstep(.05+wd*.4,.02,dot1)*1.5+.4*exp(-dot1*11.));
  c=mix(c,c*.4+vec3(.185,.05,.32)*(.72+.56*fb2(g*1.3+5.)),fade*(.35+.65*uEarth)); /* violet earth */return c+(hue*l.y*.24+col*l.x*1.65)*wave*fade*(.2+.8*s)+uNeonB*spot*fade*(.4+.6*s)+hue*.10*exp(-r*1.6)*fade;}
float rim0(vec2 g,float r){return 3.*(.72+.56*fb(vec3(g/max(r,1e-4)*1.6,2.)))*mix(1.,1.5,step(1.5,uWide));} // how far the ground of a place reaches in this direction
// the ground of an engraving: lines cut across it that swell where it is darker, and a second set across them in the shadow
vec3 engrave(vec3 paper,vec3 earth,vec2 g,float dk,float sh){float cut=0.;for(int i=0;i<2;i++){float x=i==0?g.y*30.+g.x*7.+2.6*fb2(g*1.6):g.x*30.-g.y*11.+2.2*fb2(g*1.9+7.),fw=max(length(vec2(dFdx(x),dFdy(x))),1e-5)*uDpx*4.6,lod=log2(fw),l0=floor(lod),fr=lod-l0,v=x*exp2(-l0),t0=1.-abs(fract(v)-.5)*2.,t1=1.-abs(fract(v*.5+.25)-.5)*2.,t=mix(t0,max(1.-(1.-t1)*2.,0.),smoothstep(.5,1.,fr)),d=i==0?max(dk,sh*.62):sh*.5;t=1.-t;cut=max(cut,smoothstep(d+.12,d-.12,t)*smoothstep(.02,.08,d));}
  vec3 line=earth*pow(clamp(earth/max(paper,vec3(.05)),.3,1.),vec3(1.5))*.86;return mix(mix(paper,earth,.62),mix(line,uInkCol*1.1,sh),cut*.9);}
float s1(vec2 u){float z=9.;for(int k=0;k<4;k++){float a=float(k)*1.5708+.4;vec2 q=u+vec2(cos(a),sin(a))*3.*uDpx/uRes;z=min(z,texture(uA1,q).z);if(uClear>.5)z=min(z,texture(uB1,q).z);}return z<5.?z*uR+uCam:0.;} // how far away the body beside this point is
// tall grass. The ray runs through the layer of grass from front to back and meets the blades one by one, each a thin leaf that faces the camera, bends, and moves in the wind.
// far: where something solid stops the ray. Returns colour and cover. shown: the cover by blades that stand in front of the body next to this point
vec4 blades(vec3 rd,float far,float body,out float shown){shown=0.;bool wide=uWide>1.5;float H=(wide?.085:.17)*uBlades,cell=wide?.026:.042,top=uGz+H*1.15*uR,vl=length(rd.xy);if(vl<.05||(rd.z>-.004&&uEye.z>top))return vec4(0);
  float t0=uEye.z>top?(top-uEye.z)/rd.z:0.,t1=min(rd.z<-.001?(uGz-uEye.z)/rd.z:1e9,far);if(t0>=t1)return vec4(0);
  vec2 vh=rd.xy/vl,side=vec2(vh.y,-vh.x),go=uGo/uR,p0=(uEye.xy+rd.xy*t0-uCtr.xy)/uR,root1=vec2(0);float z0=(uEye.z+rd.z*t0-uGz)/uR,slope=-rd.z/vl,um=(t1-t0)*vl/uR,left=1.,px=max(t0,.2*uR)*2.*uTan.x/uRes.x/uR,ub=body>0.?(body-t0)*vl/uR:0.;vec3 sum=vec3(0);bool met=false;
  bool ax=abs(vh.x)>abs(vh.y);vec2 k0=(p0+go)/cell;if(!ax)k0=k0.yx;vec2 v2=ax?vh:vh.yx;float dir=sign(v2.x),row0=floor(k0.x)-dir;
  for(int i=0;i<40;i++){float row=row0+dir*float(i),u=(row+.5-k0.x)/v2.x;if(u*cell>um+cell||left<.05)break;float at0=k0.y+v2.y*u,first=floor(at0-.5);
    for(int j=0;j<2;j++){ /* zn: how far up the bent blade the ray meets it */ vec2 c=vec2(row,first+float(j));if(!ax)c=c.yx;vec3 rn=h3(c+vec2(3.,711.));float a=rn.x,b=rn.y,e=rn.z;vec2 at=(c+.1+.8*vec2(a,b))*cell-go,d=at-p0;float du=dot(d,vh),z=z0-du*slope;if(z<0.||du<0.||du>um+H)continue;
      vec2 tilt=vec2(.8,.6)*(.12+.42*(.5+.5*sin(dot(at,vec2(2.4,1.5))-uTime*1.35)))+(vec2(a,e)-.5)*.95;float R=length(at);if(uBg==4||uBg==1){float o=R*(.5+.5*dot(at,vh)/max(R,1e-4));if(o>2.05&&o>rim0(at,R))continue;}
      float hg=H*(.42+.58*e)*(.78+.3*sin(at.x*2.3+go.x*2.3+1.6*sin(at.y*1.9)))*(uBg==4||uBg==1?1.:smoothstep(3.,1.6,R)),B=dot(tilt,vh)*hg*slope,q=hg*hg+4.*z*B;if(q<0.)continue;float zn=2.*z/(hg+sqrt(q));du+=dot(tilt,vh)*hg*zn*zn;if(du>um)continue;z=zn*hg;bool fl=b>.965;if(zn>1.12||(zn>1.&&!fl))continue;
      float lean=dot(tilt,side)*hg+hg*.05*sin(uTime*4.1+e*40.),x=-dot(d,side)-lean*zn*zn,w=cell*.23*sqrt(max(1.-zn,0.))*(1.-.45*zn),v=smoothstep(px,-px,abs(x)-w)*step(zn,1.);
      vec3 col=mix(uGroundCol*vec3(.36,.5,.42),uGroundCol*vec3(1.16,1.24,.78),zn*(.75+.35*a))*(x*(a-.5)>0.?1.:.84)*(.86+.28*b);
      if(fl){float hd=length(vec2(-dot(d,side)-lean,z-hg));float o=smoothstep(px,-px,hd-cell*.24);col=mix(col,hd<cell*.09?vec3(.98,.82,.3):a<.4?vec3(1.,.97,.93):a<.7?vec3(.95,.55,.66):vec3(.98,.72,.3),o);v=max(v,o);}
      if(v>.5&&!met){met=true;root1=at;}sum+=v*left*col;left*=1.-v;if(du<ub)shown=1.-left;}}
  float cover=1.-left;if(cover<.003)return vec4(0);vec3 c=sum/cover;if(met){float s=shad(vec3(root1*uR+uCtr.xy,uGz+uR*.03));c*=mix(vec3(1),uShTint*vec3(.8,.9,.95),(1.-s)*.62);}
  if(uBg==4){float R=length(root1);c=mix(c,mix(uBgB,vec3(1),.35),met?.5*smoothstep(1.1,rim0(root1,R),R*(.5+.5*dot(root1,vh)/max(R,1e-4))):0.);}
  return vec4(c,cover);}
void main(){
  vec4 a1=texture(uA1,uv),b1=uClear>.5?texture(uB1,uv):vec4(0,0,9,0);float ao=0.;vec2 px=1./uRes;if(min(a1.z,b1.z)<5.){for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)ao+=texture(uAO,uv+vec2(i,j)*px*2.2).r;ao/=9.;}
  // ground: cast shadow, pebbles and scratches. On land (uEarth) there is more of it and it reaches further, on patches of darker earth with fine grit
  vec3 rd=normalize(mat3(uInvV)*vec3(uFlat>.5?vec2(0):(uv*2.-1.)*uTan,-1.)),eye=uFlat>.5?uEye+mat3(uInvV)*vec3((uv*2.-1.)*uTan*uCam,0):uEye;float tone=1.,rim=1e3;bool place=uBg==1||uBg==4,under=a1.z<5.;
  if(place&&!under&&min(uGround,1.)*1.5>=1.&&rd.z<-.01&&eye.z>uGz){vec2 g=(eye.xy+rd.xy*(uGz-eye.z)/rd.z-uCtr.xy)/uR;float r=length(g);under=r*(.5+.5*dot(g,normalize(rd.xy+1e-5))/max(r,1e-4))<2.05;} // well inside the ground of a place
  float open=1.;if(uBg==2&&rd.z<-.001&&eye.z>uGz)open-=min(uGround,1.)*smoothstep(3.3,2.5,length(eye.xy+rd.xy*(uGz-eye.z)/rd.z-uCtr.xy)/uR/mix(1.,2.4,step(1.5,uWide))); // the ground of the night is solid: the lights that drift in the air and the shafts of light do not show through it
  vec3 c=under?uGroundCol:bg(uv,open);
  if(uGround>.01&&rd.z<-.01&&eye.z>uGz){float t=(uGz-eye.z)/rd.z;vec3 G=eye+rd*t;vec2 g=(G.xy-uCtr.xy)/uR;float r=length(g);float up=smoothstep(.015,.1,-rd.z);
    vec3 beyond=c;float land=1.,q0=r; // in the desert the ground is the flat top of a dune, and the backdrop begins at its edge
    if(uBg==1||uBg==4){rim=rim0(g,r);float q=r*(.5+.5*dot(g,normalize(rd.xy+1e-5))/max(r,1e-4)),w=fwidth(q)+1e-4;land=smoothstep(w,-w,q-rim) /* the edge lies on the far side only, whichever way one looks */*clamp(max(uGround,uMarksGround)*1.5,0.,1.);up=1.;c=uBg==1?desert():uGroundCol;c*=mix(1.,1.07,smoothstep(rim-.9,rim,q));q0=q;}

#ifdef LAND
    if(!under){float s=1.-shad(G+vec3(0,0,.03));c=floorAt(G.xy,s<.15?0.:smoothstep(.3,.62,s+(fb2(g*vec2(9.,9.))-.5)*.3));}
#else
    float s=1.-shad(G+vec3(0,0,uR*.004));float m=uBands<.5?s:s<.24?0.:smoothstep(.42,.6,s+(fb2(g*vec2(9.,9.))-.5)*.35);m*=up*uGround;float con=uBands<.5||m<=0.?1.:.86+.14*smoothstep(.5,.56,fb2(g*5.));
    c=mix(c,c*mix(vec3(1),uShTint*vec3(1.0,1.02,1.08),.62*con),m);tone=mix(1.,.34,m*uDeferTone);if(uDeferTone>.5)c=mix(beyond,c,1.-uDeferTone);
    if(uNeon>.01)c=mix(c,neon(c,g+uGo/uR,r,up,s),uNeon*uGround);
    if(uMarksGround>.01){float E=uEarth,r1=r/mix(1.,uWide,E),out1=smoothstep(1.35+.95*E,.6+.2*E,r1)*up,M=uMarksGround;g+=uGo/uR;
      if(E>.01){float q=fb2(g*vec2(1.7,2.6)+40.)+.05*(fb2(g*vec2(17.,23.))-.5),a=smoothstep(2.9,.9,r1)*up*E*M;if(uBg==4)c*=mix(vec3(.46,.58,.42),vec3(.78,.86,.62),fb2(g*vec2(23.,27.))*fb2(g*3.)*2.);else{vec3 soil=clamp(uGroundCol/max(uBgA,vec3(.05)),.6,1.)*vec3(.95,.92,.87);c*=mix(vec3(1),soil,a*(uBg==1?.35:1.));c*=mix(vec3(1),uBg==1?vec3(.89,.83,.88):vec3(.9,.855,.79),a*(.75*smoothstep(.46,.51,q)+.75*smoothstep(.56,.6,q))*(1.-uGrass));}
        if(uGrass>.01)c=grass(c,g,rd,a*uGrass*smoothstep(.43,.47,q),smoothstep(.53,.6,q));
        vec2 k3=g*vec2(24.,30.),i3=floor(k3),f3=fract(k3)-.5;float hg=h2(i3+53.);vec2 o3=(vec2(h2(i3+3.),h2(i3+11.))-.5)*.6;float d3=length((f3-o3)*vec2(1.,1.4))-(.07+.1*h2(i3+7.)),w3=fwidth(d3)+1e-4;c=mix(c,vec3(.42,.33,.31),step(hg,.24)*smoothstep(w3,-w3,d3)*smoothstep(1.2,.3,w3*4.)*.6*out1*E*M);}
      vec2 k=g*7.,id=floor(k),f=fract(k)-.5;float h=h2(id+2.),h0=h2(id+17.);vec2 o=(vec2(h2(id+5.),h2(id+9.))-.5)*.5;vec2 e=(f-o)*vec2(1.,1.5);float sz=.022+.075*h0*h0*h0+.02*E;float d=length(e)+.02*sin(atan(e.y,e.x)*3.+h*20.)-sz;float aa=fwidth(d)+1e-4;float keep=step(h,.15+.1*E)*out1*mix(1.,smoothstep(.3,.12,aa),E);
      vec3 stone=mix(c,uShTint*uBgA,.28+.27*E);c=mix(c,stone,keep*smoothstep(aa,-aa,d)*uMarksGround);c=mix(c,vec3(.34,.27,.29),keep*(1.-smoothstep(aa*.4,aa*1.6,abs(d)))*(.55+.3*E)*uMarksGround*uLines);
      vec2 k2=g*vec2(5.,16.);vec2 i2=floor(k2),f2=fract(k2);float hh=h2(i2+31.),da=step(hh,.07+.07*E)*smoothstep(.09,.0,abs(f2.y-.5+.1*sin(f2.x*9.+hh*30.)))*smoothstep(.1,.25,f2.x)*smoothstep(.9,.6,f2.x)*out1;c=mix(c,vec3(.45,.36,.34),da*(.4+.3*E)*uMarksGround*uLines);}
    if(uHatch>.5){float dk=1.-dot(c,vec3(.33))/max(dot(beyond,vec3(.33)),.05);c=engrave(beyond,c,g,clamp(dk*2.6,0.,.75),m);tone=1.;}
    vec3 bare=c;if(uGrid>0.){ // a flat map of square cells, uGrid cells from its middle to its edge
      vec2 f=fwidth(G.xy)+1e-5,a=abs(fract(G.xy-.5)-.5)/f,b=abs(fract(G.xy/8.-.5)-.5)*8./f,m=abs(abs(G.xy)-uGrid)/f;float w=uDpx*.55,on=step(max(abs(G.x),abs(G.y)),uGrid+.02);
      float thin=smoothstep(w+.7,w-.3,min(a.x,a.y))*smoothstep(.45,.15,max(f.x,f.y)),bold=smoothstep(w+1.1,w+.1,min(b.x,b.y)),rim=smoothstep(uDpx*1.6+.7,uDpx*1.6-.3,abs(G.x)>abs(G.y)?m.x:m.y)*step(max(abs(G.x),abs(G.y)),uGrid+.3);
      c=mix(c,uGridCol,max(max(.24*thin,.32*bold)*on,.75*rim));c=mix(c,mix(c,uGridCol,.16),1.-on);}
    if(uBed.z>0.){ // loose earth around something rooted: darker, in clods, with a ragged edge, and no lines on it. uBed: where, and how far it reaches
      vec2 e=G.xy-uBed.xy;float q=length(e),k=vn(vec3(e*1.5,2.)),z=vn(vec3(e*5.5,7.)),r=uBed.z*(.74+.38*k)+.22*(z-.5),in1=smoothstep(r+.1,r-.1,q),crumb=smoothstep(.66,.74,vn(vec3(e*4.2,11.)))*smoothstep(r+.95,r,q)*(1.-in1);
      c=mix(c,bare*mix(vec3(.80,.74,.70),vec3(.66,.59,.56),smoothstep(.42,.62,z)*.75+.25*smoothstep(r,.3*r,q)),max(in1,crumb*.8));}
#endif
    c=marked(c,G.xy,dFdx(G.xy),dFdy(G.xy));
    // vibrations: the part of each wave that reaches the feet of the led creature, as light and shadow on the land. uWave: the way it comes from times how strong, how far its crest still has to go, its width. uFeel: how long a piece of it shows
    for(int i=0;i<uWaves;i++){vec4 v=uWave[i];float amp=length(v.xy);vec2 d=v.xy/max(amp,1e-5),p=G.xy-uFeet;float side=dot(p,vec2(-d.y,d.x)),z=(16.-length(vec2(16.-dot(p,d),side))-v.z)/v.w; /* always bent as if from 16 cells away: the bend tells nothing */
      float e=z/mix(1.35,.65,smoothstep(.3,1.4,v.w)),b=side/uFeel,h=amp*sin(6.2832*z)*exp(-e*e-abs(b*b*b));c*=1.-max(h,0.)*vec3(.42,.47,.42);c+=max(-h,0.)*min((1.-c)*.8,c*.7+.02);}
    c=mix(beyond,c,land);if(uBg==4)c=mix(c,mix(uBgB,vec3(1),.35),land*.5*smoothstep(1.1,rim,q0)*(.45+.55*smoothstep(.35,.65,fb2(g*1.3+uTime*.03))));
  }
  if(a1.z<5.){vec4 r=shade(texture(uA0,uv),a1,texture(uA2,uv),ao);c=r.rgb;tone=r.a;}
  if(uClear>.5&&b1.z<a1.z&&b1.z<5.){vec4 b2=texture(uB2,uv);vec4 r=shade(texture(uB0,uv),b1,b2,ao);if(uXray>.01){vec3 n=vec3(b1.xy,sqrt(max(0.,1.-dot(b1.xy,b1.xy))));float f=1.-n.z;r.rgb=mix(r.rgb*.9,uRimCol,.35+.5*f);c+=uRimCol*(.035+.5*pow(f,3.));}c=mix(c*mix(vec3(1),r.rgb*.3+.75,.5),r.rgb,b2.y);tone=mix(tone,r.a,b2.y);}
  if(uBlades>.01&&uEye.z>uGz){vec3 dir=vec3((uv*2.-1.)*uTan,-1.);float len=length(dir),z=min(a1.z,b1.z),shown=0.;vec4 b=blades(rd,z<5.?(z*uR+uCam)*len:1e9,s1(uv)*len,shown);if(b.a>.003){c=mix(c,b.rgb,b.a);if(uDeferTone<.01)tone=2.+shown;}} // 2 and more tells the pen how much of its line lies behind the grass
  o=vec4(c,tone);}`;
  const shadeFS = shading(''), shadeLandFS = shading('#define LAND\n');

  // the same for a flat map, which has none of the grounds and backdrops of the looks. With these numbers fixed at nothing, the browser leaves out all that belongs to them, and little is left to work through for each dot
  const plainFS = ['uMarksGround', 'uEarth', 'uViolet', 'uGrass', 'uNeon', 'uBlades'].reduce((s, k) => s.replace(',' + k, ''), shadeFS).replace(';uniform int uBg;', ';const int uBg=0;const float uMarksGround=0.,uEarth=0.,uViolet=0.,uGrass=0.,uNeon=0.,uBlades=0.;');

  // Kuwahara filter: keeps edges, turns the fill into brush dabs
  const paintFS = HEAD + NOISE + `
in vec2 uv;out vec4 o;uniform sampler2D uS,uA1;uniform vec2 uRes;uniform float uAmt,uDpx;
void main(){float me=step(texture(uA1,uv).z,5.);vec2 px=1./uRes*max(uAmt,.2);vec4 best=vec4(0);float bv=1e9;vec4 sum=vec4(0);float wt=0.;
  for(int k=0;k<8;k++){float a=float(k)*.7854;vec2 d=vec2(cos(a),sin(a)),e=vec2(-d.y,d.x);vec4 m=vec4(0);vec3 s=vec3(0);float n=0.;
    for(int j=0;j<4;j++)for(int i=-1;i<=1;i++){vec2 q=(d*(float(j)+.3)+e*float(i)*(.25+float(j)*.38))*1.5*px;vec4 c=texture(uS,uv+q);float k=abs(step(texture(uA1,uv+q).z,5.)-me)>.5?.001:1.;m+=c*k;s+=c.rgb*c.rgb*k;n+=k;}
    m/=n;s=abs(s/n-m.rgb*m.rgb);float v=dot(s,vec3(1)),w=1./(1.+pow(v*900.,4.));sum+=m*w;wt+=w;}
  o=sum/max(wt,1e-5);if(wt<1e-4)o=texture(uS,uv);
  vec2 p=gl_FragCoord.xy/uDpx;float am=uAmt/uDpx/3.4;vec3 col=o.rgb;
  for(int L=0;L<2;L++){float sz=(L==0?17.:9.)*(.6+.4*am),best=0.;vec3 pick=col;vec2 g=p/sz+float(L)*7.3,id=floor(g);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=id+vec2(x,y);float h=h2(c+3.),hb=h2(c+19.);if(L==1&&hb>.62)continue;vec2 ce=c+.5+(vec2(h2(c+5.),h2(c+11.))-.5)*.8,d=(g-ce);vec2 cu=(ce-float(L)*7.3)*sz*uDpx/uRes;vec4 n=texture(uA1,cu);float bd=step(n.z,5.);if(abs(bd-me)>.5)continue;
      float a=bd>.5?atan(n.y,n.x)+1.57+(h-.5)*.5:(h-.5)*.9;vec2 q=vec2(dot(d,vec2(cos(a),sin(a))),dot(d,vec2(-sin(a),cos(a))));float br=vn2(vec2(q.x*2.,q.y*13.)+h*50.);float m=1.-length(q/vec2(1.15,.42))+(br-.5)*.5;
      if(m>0.&&h>best){best=h;vec3 t=texture(uS,cu).rgb;pick=t*(1.+(hb-.5)*.14+(br-.5)*.16+smoothstep(.22,.0,m)*(q.y>0.?.09:-.09));}}
    col=mix(col,pick,step(.001,best)*(L==0?.85:.7)*min(am*1.2,1.)*(me>.5&&L==0?.6:1.));}
  o.rgb=col;}`;

  // where bodies and cubes are, in tiles of uTile dots: red for what is solid, green for the see-through parts. One look between four dots gives their average, and where nothing is, the depth is 9
  const nearFS = HEAD + `
out vec4 o;uniform sampler2D uA1,uB1;uniform vec2 uRes;uniform float uClear;uniform int uTile;
void main(){vec2 at=floor(gl_FragCoord.xy)*float(uTile)+1.;float a=9.,b=9.;for(int y=0;y<uTile;y+=2)for(int x=0;x<uTile;x+=2){vec2 u=(at+vec2(x,y))/uRes;a=min(a,textureLod(uA1,u,0.).z);if(uClear>.5)b=min(b,textureLod(uB1,u,0.).z);}o=vec4(a<8.95,b<8.95,0,1);}`;
  // and the tiles beside them
  const wideFS = HEAD + `
out vec4 o;uniform sampler2D uS;void main(){ivec2 p=ivec2(gl_FragCoord.xy),n=textureSize(uS,0)-1;vec4 m=vec4(0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)m=max(m,texelFetch(uS,clamp(p+ivec2(x,y),ivec2(0),n),0));o=m;}`;

  const inkFS = HEAD + NOISE + `
in vec2 uv;out vec4 o;uniform sampler2D uNear;uniform int uTile;uniform sampler2D uS,uA0,uA1,uA2,uB0,uB1,uB2;uniform vec2 uRes;
uniform float uClear,uInk,uW,uCrease,uInkMix,uWob,uHatch,uHalf,uWash,uDpx,uLine,uDetInk,uMis,uBoil;uniform vec3 uInkCol,uShTint,uPaper;
vec2 edge(sampler2D g,vec2 u,float R){vec4 c=texture(g,u);float e=0.,cr=0.;int K=R>5.?7:4,J=R>5.?5:3;vec3 nc=vec3(c.xy,sqrt(max(0.,1.-dot(c.xy,c.xy))));
  for(int k=0;k<K;k++){float a=float(k)*3.14159/float(K)+.3;vec2 d=vec2(cos(a),sin(a));for(int j=1;j<=J;j++){float r=float(j)/float(J);vec2 q=d*R*r/uRes;vec4 A=texture(g,u+q),B=texture(g,u-q);
    float f=1.-smoothstep(.55,1.05,r-.12);float idd=step(.5,abs(A.w-c.w))+step(.5,abs(B.w-c.w));float lap=abs(A.z+B.z-2.*c.z);float s=smoothstep(.022,.06,lap)+min(idd,1.)*step(.004,abs(A.z-B.z)+abs(A.z-c.z));e=max(e,min(s,1.)*(j<J?1.:.45));
    if(A.z<5.&&B.z<5.&&c.z<5.){vec3 na=vec3(A.xy,sqrt(max(0.,1.-dot(A.xy,A.xy)))),nb=vec3(B.xy,sqrt(max(0.,1.-dot(B.xy,B.xy))));cr=max(cr,smoothstep(.45,1.05,1.-dot(na,nb))*(j<J?1.:.5));}}}
  return vec2(e,cr);}
bool cube(sampler2D g){vec2 d=vec2(5.,0)*uDpx/uRes;vec2 e=d.yx*uRes.x/uRes.y;float a[5]=float[5](texture(g,uv).w,texture(g,uv+d).w,texture(g,uv-d).w,texture(g,uv+e).w,texture(g,uv-e).w);for(int i=0;i<5;i++)if(a[i]>8000.&&a[i]<9990.)return true;return false;} // is this point on a cube, or right beside one
vec3 nearAlb(sampler2D g0,sampler2D g1,vec2 u,float R){vec4 best=texture(g1,u);vec2 bu=u;for(int k=0;k<4;k++){float a=float(k)*1.5708+.6;vec2 q=u+vec2(cos(a),sin(a))*R/uRes;vec4 c=texture(g1,q);if(c.z<best.z-.02){best=c;bu=q;}}return texture(g0,bu).rgb;}
void main(){float clr=uClear;
  if(uTile>0){vec2 n=texelFetch(uNear,ivec2(gl_FragCoord.xy)/uTile,0).rg;if(n.x+n.y<.5){o=texture(uS,uv);o.a=min(o.a,1.);return;}clr*=step(.5,n.y);} // bare ground, far from everything that has an outline
  float kz=uLine/uDpx,kh=clamp(kz,.55,1.7);vec2 p=gl_FragCoord.xy/uDpx,pz=(gl_FragCoord.xy-.5*uRes)/uLine+300.;vec2 w=(vec2(vn2(pz*.045+uBoil*17.),vn2(pz*.045+40.+uBoil*17.))-.5)*uWob*3.4*uLine/uRes;vec4 sc=texture(uS,uWash>.01?uv+w*uWash*2.:uv);vec3 c=sc.rgb;float hid=sc.a>1.5?clamp(sc.a-2.,0.,1.):0.,tone=min(sc.a,1.);vec2 u=uv+w;
  if(cube(uA1)||clr>.5&&cube(uB1)){w=vec2(0);u=uv;} // the edges of a cube are straight
  float press=mix(1.,.45+1.1*vn2(pz*.021+9.+uBoil*3.),min(uWob,1.));float raw=uW*uLine*press*1.15,R=max(raw,1.),thin=clamp(raw,.35,1.);
  vec4 a1=texture(uA1,u),b1=clr>.5?texture(uB1,u):vec4(0,0,9,0);bool body=min(a1.z,b1.z)<5.;
  if(uWash>.01){vec2 e=edge(uA1,uv+w*2.,7.*max(uLine,.4*uDpx));if(clr>.5)e=max(e,edge(uB1,uv+w*2.,7.*max(uLine,.4*uDpx))*.7);float g=fb2(p*.55),bl=fb2(p*.012+4.);bool in1=texture(uA1,uv+w*2.).z<5.||(clr>.5&&texture(uB1,uv+w*2.).z<5.);
    if(in1){c=mix(c,uPaper,uWash*(.10+.34*smoothstep(.45,.75,bl)));c*=1.-uWash*.30*e.x*(.4+bl);c*=1.+uWash*(g-.5)*.22;c=mix(c,c*c*1.15,uWash*.35*smoothstep(.55,.58,fb2(p*.02+20.)));}
    else c=mix(c,c*texture(uS,uv+w*7.).rgb/max(uPaper,.1),uWash*.25);}
  if(uHalf>.01){float a=.42;mat2 m=mat2(cos(a),-sin(a),sin(a),cos(a));vec2 q=m*p/4.6;vec2 f=fract(q)-.5;float d=clamp((1.-tone)*1.05,0.,1.);float r=sqrt(d)*.72;float k=smoothstep(.10,-.10,length(f)-r)*step(.02,d);c=mix(c,c*uShTint*vec3(.82,.74,.95),k*uHalf);}
  if(uHatch>.01){float h=(a1.z<b1.z?texture(uA2,uv):texture(uB2,uv)).a,d=1.-tone;float px=1.;if(body){float t=d*.95+.03;float l=smoothstep(t+.13,t-.13,h);c=mix(c,uInkCol,l*uHatch*.92);
      if(d>.55){vec2 q=p/kh*mat2(.8,-.6,.6,.8)*.21;float x=abs(fract(q.x+vn2(p*.03)*.7)-.5)*2.;c=mix(c,uInkCol,uHatch*.8*smoothstep(.12,-.12,x-(d-.55)*.95));}}
    else if(d>.02){float x=abs(fract(p.y/kh*.2+vn2(p*.02)*.5)-.5)*2.;c=mix(c,uInkCol,uHatch*.85*smoothstep(.15,-.15,x-d*.8));}}
  float al=0.;if(clr>.5&&b1.z<a1.z&&b1.z<5.)al=texture(uB2,u).y;
  if(uInk>.01||uDetInk>.01){
    vec2 e=edge(uA1,u,R);vec3 na=nearAlb(uA0,uA1,u,R);float det=a1.z<5.?texture(uA0,u).a:0.;float L=max(e.x,e.y*uCrease)*uInk,Dt=det*uDetInk;float front=1.-al*.8;L*=front;Dt*=front;if(a1.z<5.){float kd=floor(mod(texture(uA2,u).z*16.+.3,8.));if(kd==5.)L*=.42;else if(kd==0.&&a1.w>1e4)L*=.16;}
    vec3 ic=mix(uInkCol,na*na*.42+uInkCol*.30,uInkMix);
    if(clr>.5){vec2 f=edge(uB1,u,R);float d2=(b1.z<a1.z)?texture(uB0,u).a:0.;float L2=max(f.x,f.y*uCrease*.6)*uInk*step(b1.z,a1.z+.05);if(b1.z>5.)L2=f.x*uInk*step(8.,a1.z)+f.x*uInk*step(a1.z,5.)*0.;if(max(L2,d2*uDetInk)>max(L,Dt)){vec3 nb=nearAlb(uB0,uB1,u,R);ic=mix(uInkCol,nb*nb*.42+uInkCol*.35,uInkMix);}L=max(L,L2*.92);Dt=max(Dt,d2*uDetInk*.85);}
    float br=mix(1.,.6+.4*smoothstep(.2,.45,vn2(pz*.09+3.)),min(uWob,1.));c=mix(c,ic,clamp(max(L*thin,Dt*.8*br),0.,1.)*(1.-hid));}
  o=vec4(c,tone);}`;

  const copyFS = HEAD + `in vec2 uv;out vec4 o;uniform sampler2D uS;uniform float uK;void main(){o=vec4(texture(uS,uv).rgb,uK);}`;

  // Edge smoothing (FXAA): finds each stair-step, follows it to both ends, and blends across it by how far along we are
  const aaFS = HEAD + `
in vec2 uv;out vec4 o;uniform sampler2D uS;uniform vec2 uRes;
float lm(vec2 u){vec3 c=clamp(textureLod(uS,u,0.).rgb,0.,1.);return sqrt(dot(c,vec3(.299,.587,.114)));}
void main(){vec2 px=1./uRes;vec4 c0=textureLod(uS,uv,0.);o=c0;
  float M=lm(uv),n=lm(uv+vec2(0,px.y)),s=lm(uv-vec2(0,px.y)),e=lm(uv+vec2(px.x,0)),w=lm(uv-vec2(px.x,0));
  float hi=max(M,max(max(n,s),max(e,w))),lo=min(M,min(min(n,s),min(e,w))),rg=hi-lo;if(rg<max(.03,hi*.09))return;
  float ne=lm(uv+px),sw=lm(uv-px),nw=lm(uv+vec2(-px.x,px.y)),se=lm(uv+vec2(px.x,-px.y));
  float eh=abs(nw+sw-2.*w)+2.*abs(n+s-2.*M)+abs(ne+se-2.*e),ev=abs(nw+ne-2.*n)+2.*abs(w+e-2.*M)+abs(sw+se-2.*s);bool H=eh>=ev;
  float a=H?s:w,b=H?n:e,ga=a-M,gb=b-M,st=H?px.y:px.x;bool aa=abs(ga)>=abs(gb);float g=.25*max(abs(ga),abs(gb)),avg;if(aa){st=-st;avg=.5*(a+M);}else avg=.5*(b+M);
  vec2 q=uv+(H?vec2(0,st*.5):vec2(st*.5,0)),d=H?vec2(px.x,0):vec2(0,px.y),p1=q-d,p2=q+d;float l1=lm(p1)-avg,l2=lm(p2)-avg;bool r1=abs(l1)>=g,r2=abs(l2)>=g;float k=1.;
  for(int i=0;i<9;i++){if(r1&&r2)break;k=i<4?1.:(i<7?2.:4.);if(!r1){p1-=d*k;l1=lm(p1)-avg;r1=abs(l1)>=g;}if(!r2){p2+=d*k;l2=lm(p2)-avg;r2=abs(l2)>=g;}}
  float d1=H?uv.x-p1.x:uv.y-p1.y,d2=H?p2.x-uv.x:p2.y-uv.y,len=d1+d2,off=.5-min(d1,d2)/len;bool good=((d1<d2?l1:l2)<0.)!=(M-avg<0.);off=good?off:0.;
  float sub=clamp(abs((2.*(n+s+e+w)+ne+nw+se+sw)/12.-M)/rg,0.,1.);sub=sub*sub*(3.-2.*sub);off=max(off,sub*sub*.5);
  o=vec4(textureLod(uS,uv+(H?vec2(0,off*st):vec2(off*st,0)),0.).rgb,c0.a);}`;

  const blurFS = HEAD + `
in vec2 uv;out vec4 o;uniform sampler2D uS;uniform vec2 uDir;uniform float uCut;
void main(){vec4 c=vec4(0);float t=0.;for(int i=-6;i<=6;i++){float w=exp(-float(i*i)/14.);vec4 s=texture(uS,uv+uDir*float(i));if(uCut>.01){float l=max(s.r,max(s.g,s.b));s.a=smoothstep(uCut,uCut+(1.021-uCut)*1.6+.001,l);s.rgb=max(s.rgb-1.02,0.)*2.2+s.rgb*(uCut<1.?1.1:.35)*s.a;} /* uCut: how bright a thing has to be to shine */c+=s*w;t+=w;}o=c/t;}`;

  // the grain of the paper and its specks. They stay where they are on the screen, so they are drawn once and kept
  const paperFS = HEAD + NOISE + `
out vec4 o;uniform float uDpr;void main(){vec2 p=gl_FragCoord.xy/uDpr;o=vec4(fb2(p*vec2(.3,.34))*.6+vn2(p*.9)*.3+fb2(p*vec2(.012,.018)+20.)*.07,smoothstep(.985,1.,h2(floor(p*.8))),0,1);}`;

  const finalFS = HEAD + NOISE + `
in vec2 uv;out vec4 o;uniform sampler2D uPaper,uS,uBlur,uSoftT,uA1,uB1;uniform vec2 uRes,uOut;uniform float uBloom,uDof,uVig,uGrain,uPaperAmt,uCa,uMis,uPixel,uDpr,uSS,uClear,uTime,uContrast;uniform vec4 uRipple;
vec2 bend(vec2 u){if(uRipple.w<=0.)return u;vec2 a=vec2(uOut.x/uOut.y,1),e=(u-uRipple.xy)*a;float r=length(e)+1e-5,k=(r-uRipple.z)/(.16*uRipple.z+.018);return u+e/r/a*sin(k*2.6)*exp(-k*k)*uRipple.w;} // a wave that runs through the picture
vec3 samp(vec2 u){vec2 h=.25*uSS/uRes;return .25*(texture(uS,u+h).rgb+texture(uS,u-h).rgb+texture(uS,u+vec2(h.x,-h.y)).rgb+texture(uS,u+vec2(-h.x,h.y)).rgb);}
void main(){vec2 u=bend(uv);vec3 c;
  if(uPixel>.01){float n=mix(2.,7.,uPixel)*uDpr;u=bend((floor(gl_FragCoord.xy/n)+.5)*n/uOut);vec2 h=n*.25/uOut;vec3 a=texture(uS,u+h).rgb,b=texture(uS,u-h).rgb,d=texture(uS,u+vec2(h.x,-h.y)).rgb,e=texture(uS,u+vec2(-h.x,h.y)).rgb;vec3 lo=min(min(a,b),min(d,e));c=mix((a+b+d+e)*.25,lo,.45);vec2 g=mod(floor(gl_FragCoord.xy/n),2.);float di=(g.x*2.+g.y*3.-g.x*g.y*4.)/4.-.375;c=floor(c*14.+.5+di*.8)/14.;}
  else c=samp(u);
  if(uMis>.01){vec2 d=vec2(1.6,-1.1)*uMis*uDpr/uOut*1.4;vec3 a=samp(u+d),b=samp(u-d*.8);c=vec3(a.r,c.g,b.b);}
  if(uCa>.01){vec2 d=(u-.5)*uCa*.012;c.r=samp(u+d).r;c.b=samp(u-d).b;}
  if(uDof>.01){float z=texture(uA1,u).z;if(uClear>.5)z=min(z,texture(uB1,u).z);float k=z>5.?.85:smoothstep(.12,1.1,abs(z+.3));c=mix(c,texture(uSoftT,u).rgb,clamp(k*uDof*1.4,0.,1.));}
  if(uBloom>.01){vec4 b=texture(uBlur,u);c=c+b.rgb*uBloom*1.5;}
  c=mix(c,c*c*(3.-2.*c),uContrast);
  vec2 p=gl_FragCoord.xy/uDpr;
  if(uPaperAmt>.01){vec2 f=texelFetch(uPaper,ivec2(gl_FragCoord.xy),0).rg;c*=1.+uPaperAmt*(f.x-.485)*.15;c=mix(c,c*vec3(.8,.72,.66),f.y*.35*uPaperAmt);}
  if(uGrain>.01)c+=(h2(gl_FragCoord.xy+fract(uTime)*100.)-.5)*.13*uGrain;
  vec2 q=(uv-.5);c*=1.-uVig*dot(q,q)*1.15;o=vec4(clamp(c,0.,1.),1);}`;
  return { shadowVS, shadowFS, surfVS, surfFS, tubeVS, tubeFS, boxVS, boxFS, puffVS, puffFS, hazeFS, mistFS, soilVS, soilFS, floraVS, floraFS, floraShadowFS, raysFS, veilFS, fullVS, aoFS, shadeFS, shadeLandFS, plainFS, paintFS, nearFS, wideFS, inkFS, aaFS, copyFS, blurFS, paperFS, finalFS };
})();
