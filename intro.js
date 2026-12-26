'use strict';
// The film after Play. A small asteroid flies in from space, past the letters, and falls onto the planet. The view follows it down through the clouds to the first biome, where it crashes and clears the ground. Mother grows from what was inside it.
// The land and Mother are the real ones, not copies: their code and data are loaded from the playground (NEED), so the film shows the biome as it is there. It ends with the very view that the biome starts with.
// There are two pictures on top of each other. The one of the title screen (Title in title.js) draws space, the clouds, the asteroid as long as it flies, fire and dust. Under it lies the forest, drawn by the renderer of the playground. The change from one to the other is hidden in the clouds, which last longer if the forest is not ready yet.
const Intro = (() => {
  const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), $ = id => document.getElementById(id);
  const dice = seed => { let s = seed >>> 0 || 1; return () => { s = s + 0x6D2B79F5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

  // when things happen, in seconds. In the time between full and out nothing but clouds is seen, and there the film waits for the forest
  const AT = { rock: .55, dive: 1.9, sky: 2.8, cloud: 2.95, full: 4.6, out: 4.8, clear: 6.3, hit: 7, beats: [8.8, 9.6], crack: 10.2, grow: 10.6, grown: 21.6, end: 23.8 };
  const WIDE = 9.5, TALL = 11 /* how many cells the maps show, see prowl.js */, HIGH = 3.1 /* times as many are seen where the clouds open */, SIZE = .92 /* of the asteroid, in cells */;
  const PATIENCE = 20; // seconds to wait there at most. After that, or if anything goes wrong, the film ends at once

  // ---- the asteroid: an uneven ball in PIECES parts around something that glows
  const PIECES = 5, STONE = [.43, .37, .49], AMBER = [.98, .62, .16], EMBER = [.50, .13, .035];
  const hash = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  function noise(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = t => t * t * (3 - 2 * t), u = s(x - X), v = s(y - Y), w = s(z - Z), f = (i, j, k) => hash(X + i, Y + j, Z + k); return lerp(lerp(lerp(f(0, 0, 0), f(1, 0, 0), u), lerp(f(0, 1, 0), f(1, 1, 0), u), v), lerp(lerp(f(0, 0, 1), f(1, 0, 1), u), lerp(f(0, 1, 1), f(1, 1, 1), u), v), w); }
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, sub = (a, b) => a.map((v, i) => v - b[i]);
  // a shape as flora.js of the playground makes them, 16 numbers for each corner: place 3, wind, normal 3, part, colour 3, what it is, u, v, how thick, gloss. 6 is a plain surface, 7 glows, 9 is loose earth: it has the colour of the ground, and its own only makes that lighter or darker. 9.3 is the same with hardly a line around it
  function shape(name) { const v = [], ix = []; let part = 0; return { next() { part++; }, put(p, n, c, kind, u, w, wide) { v.push(...p, 0, ...n, part, ...c, kind, u, w, wide, .1); return v.length / 16 - 1; }, quad(a, b, c, d) { ix.push(a, b, c, b, d, c); }, done() { let r = 0, high = 0; for (let i = 0; i < v.length; i += 16) { r = Math.max(r, Math.hypot(v[i], v[i + 1])); high = Math.max(high, v[i + 2]); } return { name, data: new Float32Array(v), index: new Uint32Array(ix), r, high }; } }; }
  // rows of points that make a surface, each with a normal from its neighbours
  function sheet(m, rows, cols, at, colour, kind, out) {
    m.next(); const G = []; for (let i = 0; i <= rows; i++) { const row = []; for (let k = 0; k <= cols; k++) { const p = at(i / rows, k / cols), e = .02, c = clamp(i / rows, .03, .97), a = sub(at(Math.min(1, c + e), k / cols), at(Math.max(0, c - e), k / cols)), b = sub(at(c, k / cols + e), at(c, k / cols - e)); let n = unit(cross(a, b)); const o = out(p); if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) n = n.map(v => -v); row.push(m.put(p, n, typeof colour === 'function' ? colour(p, i / rows, k / cols) : colour, kind, i / rows, k / cols, 1)); } G.push(row); }
    for (let i = 0; i < rows; i++) for (let k = 0; k < cols; k++) m.quad(G[i][k], G[i + 1][k], G[i][k + 1], G[i + 1][k + 1]);
  }
  const ROCK = (() => {
    const flat = Array.from({ length: 9 }, (_, i) => ({ d: unit([hash(i, 3, 1) - .5, hash(i, 3, 2) - .5, hash(i, 3, 3) - .5]), h: .74 + .16 * hash(i, 3, 4) }));
    const far = d => { let e = 1 + .5 * (noise(d[0] * 1.5 + 4, d[1] * 1.5 + 8, d[2] * 1.5) - .5) + .2 * (noise(d[0] * 4 + 9, d[1] * 4, d[2] * 4 + 3) - .5); for (const { d: q, h } of flat) { const c = d[0] * q[0] + d[1] * q[1] + d[2] * q[2]; if (c * e > h) e = lerp(e, h / c, .85); } return e; };
    const parts = Array.from({ length: PIECES }, (_, k) => {
      const m = shape('piece'), a0 = k / PIECES * TAU, wide = TAU / PIECES, mid = a0 + wide / 2, on = (t, g) => { const b = t * Math.PI, d = [Math.cos(g) * Math.sin(b), Math.sin(g) * Math.sin(b), Math.cos(b)], e = far(d); return [d[0] * e, d[1] * e, d[2] * e]; }, home = p => { const C = Math.cos(mid), S = Math.sin(mid); return [C * p[0] + S * p[1], C * p[1] - S * p[0], p[2]]; }; // it lies with its back towards +x, to be turned later
      sheet(m, 14, 7, (t, u) => home(on(t, a0 + u * wide)), STONE, 6, p => p); // the outside
      for (const s of [0, 1]) sheet(m, 18, 7, (t, u) => { const p = home(on(t, a0 + s * wide)), k = clamp(u, 0, 1), e = .05 * (noise(p[0] * k * 5 + 3, p[2] * 5 + k, s * 4 + a0) - .5); return [p[0] * k, p[1] * k + e, p[2] * lerp(.9, 1, k)]; }, (p, t, u) => mix(AMBER, EMBER, clamp(1.15 * u ** 1.6 + .9 * (noise(p[0] * 4 + 9, p[1] * 4 + a0, p[2] * 4 + 5) - .5), 0, 1)) /* hottest in its middle */, 7, () => home([Math.cos(a0 + s * wide + (s ? 1 : -1) * Math.PI / 2), Math.sin(a0 + s * wide + (s ? 1 : -1) * Math.PI / 2), 0])); // where it breaks
      return { ...m.done(), yaw: mid };
    });
    const m = shape('core'); sheet(m, 16, 26, (t, u) => { const b = t * Math.PI, g = u * TAU; return [.56 * Math.cos(g) * Math.sin(b), .56 * Math.sin(g) * Math.sin(b), .66 * Math.cos(b)]; }, p => mix(EMBER, AMBER, clamp(.62 + .5 * p[2] + 1.3 * (noise(p[0] * 3.2 + 4, p[1] * 3.2 + 7, p[2] * 3.2 + 2) - .5), 0, 1)), 7, p => p); return { parts, core: m.done() };
  })();
  const clod = seed => { const m = shape('clod'); sheet(m, 6, 8, (t, u) => { const b = t * Math.PI, g = u * TAU, d = [Math.cos(g) * Math.sin(b), Math.sin(g) * Math.sin(b), Math.cos(b)], e = .7 + .7 * noise(d[0] * 1.6 + seed, d[1] * 1.6, d[2] * 1.6 + 5); return d.map(v => v * e); }, [.92, .86, .82], 9, p => p); return m.done(); };
  // the earth that is thrown up around the hole
  const wall = () => { const m = shape('wall'), line = [[1.35, -.3], [1.62, .16], [1.95, .36], [2.35, .3], [2.9, .1], [3.5, -.12]]; sheet(m, 15, 56, (t, u) => { const g = u * TAU, x = t * (line.length - 1), i = Math.min(line.length - 2, Math.floor(x)), [r, z] = mix(line[i], line[i + 1], x - i), c = Math.cos(g), s = Math.sin(g), a = noise(c * 2.6 + 7, s * 2.6, r * .8), b = noise(c * 7 + 3, s * 7, r * 2.2), R = r * (1 + .3 * (a - .5)) + .25 * (b - .5); return [c * R, s * R, z * (.55 + .9 * a) + .16 * (b - .5) * Math.min(1, z * 6 + .4)]; }, (p, t) => { const v = lerp(.62, 1.02, soft(.05, .3, t)) * (.86 + .3 * noise(p[0] * 2.2, p[1] * 2.2, 5)) * lerp(1, .74, soft(.45, 1, t)); return [.84 * v, .79 * v, .76 * v]; } /* damp and dark in the hole, and where it runs out into the ground */, 9.3, () => [0, 0, 1]); return m.done(); };

  // the earth that she lifts as she comes up
  const mound = () => { const m = shape('mound'); sheet(m, 12, 34, (t, u) => { const g = u * TAU, c = Math.cos(g), s = Math.sin(g), a = noise(c * 1.7 + 4, s * 1.7 + 8, t * 2), b = noise(c * t * 5 + 3, s * t * 5 + 6, 2), r = t * (1.05 + .5 * (a - .5)); return [c * r, s * r, .46 * (1 - t * t) ** 1.2 * (.75 + .5 * a) + .15 * (b - .5) * (1 - t) - .1 * t]; }, p => { const v = lerp(.62, 1.05, noise(p[0] * 4, p[1] * 4, 3)); return [.84 * v, .79 * v, .76 * v]; }, 9.3, () => [0, 0, 1]); return m.done(); };

  // ---- what the picture on top draws. Lengths are in its own points, y points up
  const NOISE = `
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y)-.5;}
float fb(vec2 p){float v=vn(p)*.52;p=mat2(.8,-.6,.6,.8)*p*2.03+7.1;v+=vn(p)*.27;p=mat2(.8,-.6,.6,.8)*p*2.03+3.7;v+=vn(p)*.14;p=mat2(.8,-.6,.6,.8)*p*2.03+1.3;return v+vn(p)*.07;}
const vec3 INK=vec3(.165,.118,.172);`;
  // clouds that come towards the eye from uC, in layers: j near 0 is far away, and each grows until it has passed. uIn: how far they have closed, uOut: how far they have opened again, uFire: where the asteroid lights them and how strongly, uDeep: the colour of what lies far off
  const CLOUD_FS = `#version 300 es
precision highp float; uniform vec2 uRes,uC; uniform float uT,uIn,uOut,uPx; uniform ivec2 uPart; uniform vec4 uFire; uniform vec3 uDeep; out vec4 o;${NOISE}
float lobes(vec2 p){vec2 i=floor(p),f=p-i;float d=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);float h=h2(i+g);vec2 r=g+.14+.72*vec2(h,fract(h*61.7))-f;d=min(d,dot(r,r));}return .42-sqrt(d);} // round heads next to each other
float mass(vec2 p){return vn(p*.8)*.62+vn(p*1.7+3.)*.22+.30*lobes(p*1.9);} // at most .29 more than its first part, with the small lobes added in main
void main(){
  const float N=6.; float m=min(uRes.x,uRes.y),run=uT*1.7,k0=fract(run),id0=floor(run); vec2 v=(gl_FragCoord.xy-uC)/m; o=vec4(0);
  float g=length(gl_FragCoord.xy-uFire.xy)/uFire.z,fire=exp(-g*g)*uFire.w;
  for(int j=uPart.y-1;j>=uPart.x;j--){ // from near to far, until nothing can be seen behind them
    float z=(float(j)+k0)/N,id=float(j)-id0,s=exp2((1.-z)*3.3-.7);
    float cover=min(clamp(uIn*1.35-.35*z,0.,1.),1.-clamp(uOut*1.9-.9*z,0.,1.)); if(cover<=0.)continue;
    float th=mix(mix(.62,.07,smoothstep(0.,.62,cover)),mix(-1.2,.07,smoothstep(.16,.5,z)),smoothstep(.55,1.,cover))+1.3*smoothstep(.78,1.,z)+1.3*(1.-smoothstep(0.,.14,z))+.5*fire*smoothstep(.3,.6,z); if(th>.72)continue;
    vec2 p=v*s*vec2(1.,1.2)+vec2(id*7.31,id*3.17); if(vn(p*.8)*.62+.34<th)continue; /* no cloud can be here */ float n=mass(p)+.11*lobes(p*4.3+9.),d=n-th,w=max(fwidth(n),1e-5),a=smoothstep(0.,1.4*w,d); if(a<=0.)continue;
    float up=mass(p+vec2(-.10,.17)),lit=n-up; // darker where there is more cloud towards the light
    vec3 far=mix(vec3(.60,.59,.74),uDeep,uOut),c=mix(far,vec3(.985,.945,.885),smoothstep(.05,.7,z)),dim=mix(far*.90,vec3(.84,.75,.78),smoothstep(.05,.7,z));
    c=mix(dim,c,smoothstep(-.012,.012,lit+.02));c=mix(c,mix(c,vec3(1),.7),smoothstep(-.012,.012,lit-.085)*.7);
    float warm=fire*(.75+.9*clamp(lit+.1,0.,.3)+.5*n);c=mix(c,c*vec3(1.06,.74,.50)+vec3(.10,.03,0.),clamp(warm*1.5,0.,1.));c+=vec3(.55,.24,.06)*smoothstep(.35,1.1,warm);
    c=mix(c,INK,(1.-smoothstep(.5*uPx,1.5*uPx,d/w))*.42*smoothstep(.1,.4,z)); // its line
    o+=vec4(c*a,a)*(1.-o.a); if(o.a>.995)break;
  }}`;
  // light on a rectangle: uAt its middle, uX the length and direction of its first axis for one unit, uBox how far it reaches
  const FLAT_VS = `#version 300 es
uniform vec2 uRes,uAt,uX; uniform vec4 uBox; out vec2 q; void main(){q=mix(uBox.xy,uBox.zw,vec2(gl_VertexID&1,gl_VertexID>>1));vec2 p=uAt+uX*q.x+vec2(-uX.y,uX.x)*q.y;gl_Position=vec4(p/uRes*2.-1.,0,1);}`;
  const FLAT_FS = `#version 300 es
precision highp float; in vec2 q; uniform int uKind; uniform float uAge; uniform vec3 uA; out vec4 o;
void main(){float r=length(q);if(uKind==3){float a=smoothstep(0.,1.,uAge*2.6-r*1.1*(1.-uAge));o=vec4(mix(vec3(1.,.97,.90),uA,smoothstep(0.,.9,r))*a,a);return;} // the flash: light over everything, which draws back to where it came from
  float a=uAge*(exp(-r*r*5.)*.8+exp(-r*r*34.))*smoothstep(1.,.7,r);o=vec4(uA*a,a*.25);} // a soft glow, which is light and hides little
`;
  // the tail of the asteroid. Unlike the rest of this picture it has no lines and no flat colours, because it is seen over the forest, which is painted softly. Its unit is the size of the asteroid, which sits at 0 and flies towards -x. uHeat 0: a veil of dust and ice in space, 1: fire, with smoke and embers behind it. uLong: how far the flames reach
  const TAIL_FS = `#version 300 es
precision highp float; in vec2 q; uniform float uT,uLong,uHeat,uPx; uniform vec2 uX; out vec4 o;${NOISE}
vec3 hot(float t){return vec3(smoothstep(-.05,.62,t),.10*smoothstep(.0,.3,t)+.80*pow(smoothstep(.10,1.10,t),1.2),.03*smoothstep(.1,.4,t)+.72*pow(smoothstep(.62,1.4,t),1.4));} // what glows: ember brown, orange, yellow, nearly white
void main(){
  if(abs(q.y)>4.1+.2*max(q.x,0.))discard; // nothing is out there
  float x=q.x,y=q.y+.22*vn(vec2(x*.16-uT*1.4,3.))*smoothstep(1.,9.,x)*4.,u=clamp(x/uLong,0.,1.),r=length(vec2(x*1.12,y));
  // everything streams backwards, and the further back, the more it is whirled about
  vec2 g=vec2(x*.34-uT*3.6,y*.62),w=vec2(fb(g+3.1),fb(g+vec2(17.3,9.2)))*(.5+1.6*smoothstep(0.,.7,u));
  float n=fb(vec2(x*.42-uT*5.2,y*1.15)+w*1.5)*2.,k=fb(vec2(x*1.05-uT*11.,y*2.9)+w*2.6+5.)*2.;
  float wide=1.12*pow(1.-u,.42)*(1.+.40*smoothstep(0.,.3,u))+.42*u+.12,tail=1.16-.80*pow(abs(y)/wide,1.6)-.98*pow(u,.8)+n*(.34+.80*u)+k*(.30+.42*u)+.30*exp(-max(x,0.)*.7)-1.3*smoothstep(.55,1.05,u);
  float front=1.34-(r-.92)*2.5+.35*k*smoothstep(.9,1.4,r),t=mix(front,tail,smoothstep(-.35,1.1,x));
  vec3 fire=hot(t)*smoothstep(0.,.42,t);
  // the light around it
  float halo=max(exp(-pow(length(vec2(x<0.?x:x*.36,y))/2.1,2.))-.05,0.); fire+=vec3(1.,.40,.11)*halo*.34*(1.-.6*max(max(fire.r,fire.g),fire.b));
  // embers that are torn off and burn out
  for(int i=0;i<3;i++){float f=float(i);vec2 e=vec2(x-uT*(8.+3.*f),y/(1.+.10*max(x,0.))*1.5+f*3.7),c=vec2(2.6+f,.62),id=floor(e/c);vec3 h=vec3(h2(id+f*31.),h2(id+f*31.+7.7),h2(id+f*31.+19.1));if(h.x<.45)continue;vec2 d=e-(id+.2+.6*h.yz)*c;float size=max(.05+.05*h.x,.8*uPx/length(uX)),l=length(d*vec2(.30,1.));
    fire+=hot(1.15-.9*u)*exp(-l*l/(size*size))*smoothstep(.4,2.,x)*(1.-smoothstep(.55,1.25,x/uLong))*(.55+.45*sin(uT*23.+h.y*40.))*(1.-smoothstep(1.2,2.6,abs(y)/(1.+.10*max(x,0.))))*(1.-smoothstep(4.4,5.6,abs(q.y)));}
  // smoke. The fire lights it from the front
  float far=x/(uLong*1.9),ws=.62+.105*max(x,0.),puff=fb(vec2(x*.24-uT*2.3,y*.52)+w*.9+21.)*2.,fine=fb(vec2(x*.7-uT*6.4,y*1.5)+w*1.4+2.)*2.;
  float thick=smoothstep(.12,.95,exp(-pow(y/ws,2.))+.62*puff+.30*fine)*smoothstep(.8,5.,x)*(1.-smoothstep(.30,1.,far))*(1.-smoothstep(1.3,2.4,abs(y)/ws))*(1.-smoothstep(4.6,5.8,abs(q.y)))*.80;
  vec3 smoke=mix(vec3(.115,.098,.092),vec3(.44,.40,.37),smoothstep(-.5,.6,.55*puff+.5*fine+.35*y/ws))+vec3(.95,.36,.10)*.75*exp(-max(x-uLong*.35,0.)*.42)*smoothstep(-.7,.6,fine);
  thick*=uHeat; fire*=smoothstep(0.,1.,uHeat*1.6-.6*u);
  // in space: only a veil
  float veil=exp(-pow(y/(.62+.07*max(x,0.)),2.))*pow(1.-u,1.6)*smoothstep(-1.1,.6,x)*(.62+.8*n+.4*k)*(1.-uHeat)*.55; vec3 ice=vec3(.74,.86,.88)*max(veil,0.);
  fire+=ice; fire=clamp(fire,0.,1.); float a=max(max(fire.r,fire.g),fire.b);a*=mix(1.,mix(.62,1.,smoothstep(.45,.95,a)),uHeat); // thin flames let the land shine through
  o=vec4(fire,a)+vec4(smoke*thick,thick)*(1.-a); o+=(h2(gl_FragCoord.xy+uT)-.5)/255.*step(.002,o.a);
}`;
  const ROCK_VS = `#version 300 es
layout(location=0) in vec3 a; layout(location=1) in vec3 b; layout(location=2) in float c; uniform mat4 uM; uniform vec2 uRes,uAt; uniform float uR,uLine; out vec3 vN,vP; out float vG;
void main(){vec3 p=(uM*vec4(a,0)).xyz,n=normalize((uM*vec4(b,0)).xyz);vec2 s=uAt+p.xy*uR+normalize(n.xy+1e-5)*min(1.,length(n.xy)*1.6)*uLine;gl_Position=vec4(s/uRes*2.-1.,-p.z*.2+(uLine>0.?.3:0.),1);vN=n;vP=a;vG=c;}`;
  const ROCK_FS = `#version 300 es
precision highp float; in vec3 vN,vP; in float vG; uniform vec3 uL,uTo; uniform float uHeat,uLine; out vec4 o;${NOISE}
float cut(float a,float x){float w=fwidth(x)*.75+1e-5;return smoothstep(a-w,a+w,x);}
void main(){if(uLine>0.){o=vec4(.165,.118,.172,1);return;}float d=dot(normalize(vN),uL);vec3 c=mix(vec3(.225,.165,.275),vec3(.420,.345,.470),cut(-.05,d));c=mix(c,vec3(.655,.565,.660),cut(.42,d));c=mix(c,vec3(.878,.790,.780),cut(.86,d));
  if(vG>.5)c=vec3(1.,.72,.26);
  if(uHeat>0.){ // burnt black, rough, and glowing where it meets the air
    vec2 a=vP.xy*2.2+vP.z*1.7,b=vP.yz*5.1+vP.x*3.3;float n=fb(a)*2.,k=fb(b)*2.;vec3 N=normalize(normalize(vN)+.55*vec3(n,k,n-k));float l=clamp(.5+.6*dot(N,uL),0.,1.),f=dot(N,uTo)+.35*k;
    vec3 e=vec3(.175,.140,.135)*(.35+1.1*l)*(1.+.5*n);float g=smoothstep(-.25,1.05,f);e+=vec3(1.,.30,.05)*g*.85+vec3(1.,.72,.30)*pow(g,2.6)*.95+vec3(1.,.34,.06)*.8*smoothstep(.10,.0,abs(n+.12*k))*smoothstep(-.9,.3,f);
    if(vG>.5)e=vec3(1.,.66,.24);c=mix(c,clamp(e,0.,1.),uHeat);}
  o=vec4(c,1);}`;
  let G = null, tried = false; const made = {};
  function tools(some) { // the programs above. Each takes a phone a moment, so they are made one by one while the title is looked at (some: only the next one), or all that are left when Play is pressed
    if (G) return true; const { gl, program } = Title, full = '#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.);}', all = [...ROCK.parts, { ...ROCK.core, yaw: 0 }], v = [], ix = [];
    for (const s of all) { const o = v.length / 7, C = Math.cos(s.yaw), S = Math.sin(s.yaw), d = s.data, out = s.name === 'core' ? 0 : .035; for (let i = 0; i < d.length; i += 16) { const x = d[i] + out, y = d[i + 1]; v.push(C * x - S * y, S * x + C * y, d[i + 2], C * d[i + 4] - S * d[i + 5], S * d[i + 4] + C * d[i + 5], d[i + 6], d[i + 11] === 7 ? 1 : 0); } for (const i of s.index) ix.push(i + o); }
    for (const [k, vs, fs] of [['cloud', full, CLOUD_FS], ['tail', FLAT_VS, TAIL_FS], ['flat', FLAT_VS, FLAT_FS], ['rock', ROCK_VS, ROCK_FS]]) if (!made[k]) { made[k] = program(vs, fs); if (some) return false; }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); [[3, 0], [3, 12], [1, 24]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, at); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); gl.bindVertexArray(null);
    G = { ...made, vao, n: ix.length }; return true;
  }
  // a program is only really finished when it is first used, which can stop the picture for a moment. So each is used once on a single point, right before the title is drawn over it
  function tryOut() {
    if (tried || !G) return; tried = true; const { gl } = Title, s = Title.size(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, s.w, s.h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, 1, 1);
    over(true); clouds(s, [0, 6], AT.full, 1, [0, 0, 1, 1]); rock(s, 1, { at: [0, 0], r: s.w, dir: [.5, .8], heat: .5, long: 5 }); over(true); for (const k of [1, 3]) flat(s, k, [0, 0], [s.w, 0], [-1, -1, 1, 1], { age: .5 }); over(false); gl.disable(gl.SCISSOR_TEST);
  }
  const over = on => { const { gl } = Title; gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); if (on) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND); };
  function clouds(s, part, T, air, fire) {
    const { gl } = Title, { p, u } = G.cloud, i = clamp((T - AT.cloud) / (AT.full - .1 - AT.cloud), 0, 1), o = clamp((T - AT.out) / (AT.clear - AT.out), 0, 1); if (!i || o === 1) return; gl.useProgram(p); gl.uniform2f(u.uRes, s.w, s.h); gl.uniform2f(u.uC, s.w / 2, s.h * .5); gl.uniform1f(u.uT, air); gl.uniform1f(u.uIn, i); gl.uniform1f(u.uOut, o); gl.uniform1f(u.uPx, s.px); gl.uniform2i(u.uPart, ...part); gl.uniform4f(u.uFire, ...fire); gl.uniform3f(u.uDeep, .56, .65, .60); gl.bindVertexArray(Title.none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 3);
  }
  function flat(s, kind, at, axis, box, o = {}) {
    const { gl } = Title, { p, u } = G.flat; gl.useProgram(p); gl.uniform1i(u.uKind, kind); gl.uniform2f(u.uRes, s.w, s.h); gl.uniform2f(u.uAt, ...at); gl.uniform2f(u.uX, ...axis); gl.uniform4f(u.uBox, ...box); gl.uniform1f(u.uAge, o.age || 0); gl.uniform3f(u.uA, ...(o.a || [1, 1, 1])); gl.bindVertexArray(Title.none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function rock(s, T, { at, r, dir, heat, long }) { // the asteroid with its tail, which points along dir
    const { gl, turn, sun } = Title; over(true); if (long > .1) { const { p, u } = G.tail; gl.useProgram(p); gl.uniform2f(u.uRes, s.w, s.h); gl.uniform2f(u.uAt, ...at); gl.uniform2f(u.uX, dir[0] * r, dir[1] * r); gl.uniform4f(u.uBox, -5, -6, long * 1.9, 6); gl.uniform1f(u.uPx, s.px); gl.uniform1f(u.uT, T); gl.uniform1f(u.uLong, long); gl.uniform1f(u.uHeat, heat); gl.bindVertexArray(Title.none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } over(false);
    const { p, u } = G.rock; gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(p); gl.uniformMatrix4fv(u.uM, false, new Float32Array(turn(T * 2.1 + 1, T * 2.9, .4))); gl.uniform2f(u.uRes, s.w, s.h); gl.uniform2f(u.uAt, ...at); gl.uniform1f(u.uR, r); gl.uniform3f(u.uL, ...sun); gl.uniform3f(u.uTo, ...unit([-dir[0], -dir[1], .25])); gl.uniform1f(u.uHeat, heat); gl.bindVertexArray(G.vao);
    if (heat < 1) { gl.uniform1f(u.uLine, 1.7 * s.px * (1 - heat)); gl.drawElements(gl.TRIANGLES, G.n, gl.UNSIGNED_SHORT, 0); gl.clear(gl.DEPTH_BUFFER_BIT); } // its ink line goes as it heats up
    gl.uniform1f(u.uLine, 0); gl.drawElements(gl.TRIANGLES, G.n, gl.UNSIGNED_SHORT, 0); over(true);
  }

  // ---- where it falls: green land near the middle of the planet, on its bright side. This repeats a part of planet() in planet.js
  const GROUND = (() => {
    const fr = x => x - Math.floor(x), h33 = (x, y, z) => { x = fr(x * .1031); y = fr(y * .1030); z = fr(z * .0973); const d = x * (y + 33.33) + y * (x + 33.33) + z * (z + 33.33); x += d; y += d; z += d; return [fr((x + y) * z) * 2 - 1, fr((x + x) * y) * 2 - 1, fr((y + x) * x) * 2 - 1]; };
    const gn = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = [x - X, y - Y, z - Z], [a, b, c] = f.map(v => v * v * v * (v * (v * 6 - 15) + 10)), g = (i, j, k) => { const h = h33(X + i, Y + j, Z + k); return h[0] * (f[0] - i) + h[1] * (f[1] - j) + h[2] * (f[2] - k); }; return lerp(lerp(lerp(g(0, 0, 0), g(1, 0, 0), a), lerp(g(0, 1, 0), g(1, 1, 0), a), b), lerp(lerp(g(0, 0, 1), g(1, 0, 1), a), lerp(g(0, 1, 1), g(1, 1, 1), a), b), c); };
    const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    return (qx, qy, t) => { let x = qx, y = qy, z = Math.sqrt(1 - qx * qx - qy * qy); [x, y] = rot(x, y, .36); [y, z] = rot(y, z, -.28); [x, z] = rot(x, z, -t * .035 + 1.9); let s = [x * 1.45 + 2.3, y * 1.45 + .4, z * 1.45 + 5.2]; const q = s.map(v => v * 1.2); s = [s[0] + .55 * gn(...q), s[1] + .55 * gn(q[0] + 17, q[1] + 17, q[2] + 17), s[2] + .55 * gn(q[0] + 31, q[1] + 31, q[2] + 31)]; let h = -.015, a = .5; for (let i = 0; i < 4; i++) { h += a * gn(...s); s = s.map(v => v * 2.03 + 7.1); a *= .5; } return { h, wet: gn(x * 2.6 + 9, y * 2.6 + 9, z * 2.6 + 9), y }; };
  })();
  function target(clock) { let best = [0, 0], most = -9; for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const x = i * .055 - .04, y = j * .055 + .02, r = Math.hypot(x, y); if (r > .46) continue; const g = GROUND(x, y, clock), green = g.h > .03 ? Math.min(.1, g.h) * 4 + clamp((g.wet + g.h * .4) * 5, -.6, .4) - Math.max(0, g.h + g.wet * .1 - .085) * 9 : g.h * 6 - .8, v = green - r * .7 - Math.max(0, Math.abs(g.y) - .6) * 4; if (v > most) { most = v; best = [x, y]; } } return best; }

  // ---- the forest
  // The files of the playground that the film needs: here, and in the two workers (land and mother). stamp.js in playground/tools reads these lists too, and says so if the film would no longer find what it needs
  const NEED = {
    page: ['kit', 'genome', 'body', 'looks', 'shaders', 'renderer', 'roam', 'senses', 'flora', 'biome', 'bloom', 'trek'], land: ['kit', 'roam', 'senses', 'flora', 'biome'], mother: ['kit', 'genome', 'body', 'bloom'],
    never: ['genetics', 'dna', 'change', 'picker', 'breeding', 'motor', 'player', 'powers', 'sheet', 'learning', 'fight', 'limp', 'arena', 'battle', 'detail', 'walk', 'prowl', 'womb', 'status', 'food', 'mother', 'settings', 'app']
  }; // What stands in none of them is new in the playground. It is loaded as well, because the others may rest on it by now
  const BIG = 2.5 /* how large Mother is on a map: BIG in mother.js */, SPARE = ['shade', 'plain', 'ao', 'paint', 'tube', 'tubeShadow', 'box', 'boxShadow', 'copy'] /* programs that a forest never uses. They are only made if somebody asks for them after all */;
  const place = new URL('playground/', document.baseURI).href; let list = null, getting = null, F = null;
  // the playground's own page says which files there are, in which order they have to come, and which version of them is the newest. files gives a function that tells the addresses for one of the lists above
  const files = () => list ||= fetch(place).then(r => { if (!r.ok) throw Error('The playground did not answer.'); return r.text(); }).then(t => { const at = {}; for (const [, k, v = ''] of t.matchAll(/<script src="([\w-]+)\.js(\?v=\w+)?"/g)) at[k] = `${place}${k}.js${v}`; const all = Object.keys(at), known = Object.values(NEED).flat(); return what => { const last = Math.max(...NEED[what].map(k => all.indexOf(k))); return all.filter((k, i) => NEED[what].includes(k) || i < last && !known.includes(k)).map(k => at[k]); }; }).catch(e => { list = null; throw e; });
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.async = false; s.src = src; s.onload = ok; s.onerror = () => no(Error(src + ' did not load')); document.head.append(s); });
  // the slow work, away from the page, so that the film does not stutter: the land as it is, the land as it was before anything fell there, and Mother's skin
  const WORK = () => {
    onmessage = e => {
      const { what, files, look } = e.data; for (const f of files) try { importScripts(f); } catch (e) { console.warn(f, e); } /* a new one may not be made for a worker. If it was needed, what follows fails */ if (what === 'mother') { const b = { ...Bloom.build(look).body }; delete b.rig; for (const k in b) if (typeof b[k] === 'function') delete b[k]; return postMessage(b); }
      const plan = Biome.FOREST, M = plan.mother, both = new Map(), full = s => { if (!both.has(s)) both.set(s, { ...s, thin: Flora.light && s.name !== 'threads' ? Flora.light(s) : undefined }); return both.get(s); } /* thin: with fewer triangles, for shadows and for the view from high above */, food = land => plan.food.map((f, i) => { const [x, y] = Biome.closest(land, [f.x, f.y], .35), tree = f.kind === 'berry'; return { kind: f.kind, x, y, shape: full(Flora.get(tree ? 'fruit' : 'edible')), s: Biome.FOOD[f.kind].r / (tree ? .27 : .43), yaw: 1.7 * i, seed: i, tint: tree ? [.86, .17, .27] : [1, 1, 1] }; }) /* as in foods in trek.js */, give = ({ n, half, moss, water, sun, cover, things }) => ({ n, half, moss, water, sun, cover, things: things.map(t => ({ ...t, shape: full(t.shape || Flora.get(t.kind, t.i)) })) });
      const land = Biome.ground(plan); postMessage({ M, food: food(land), now: give(land), once: give(Biome.ground({ ...plan, mother: { ...M, foot: .01, circle: 0 }, thick: [...plan.thick, [M.x, M.y, M.circle + 1]] })) });
    };
  };
  // The forest is made ready while the title is looked at, in steps that are short enough not to be noticed. If Play is pressed before that, the rest is done at once, and the film waits in the clouds for it
  const rest = ms => new Promise(ok => setTimeout(ok, on ? 0 : ms)), tick = () => new Promise(ok => { const t = setTimeout(ok, 120); requestAnimationFrame(() => { clearTimeout(t); setTimeout(ok); }); });
  // the playground's renderer, but its programs are made one after another
  const patient = () => class extends Renderer {
    prog(vs, fs) { return { vs, fs }; }
    async ready() {
      const { gl } = this, ext = gl.getExtension('KHR_parallel_shader_compile'), make = ([k, j]) => [k, super.prog(j.vs, j.fs)], left = this.jobs.filter(([k, j]) => { if (!SPARE.includes(k)) return true; Object.defineProperty(this.p, k, { configurable: true, get: () => { const v = this.link(make([k, j])[1]); Object.defineProperty(this.p, k, { value: v }); return v; } }); return false; }), busy = [];
      while (left.length || busy.length) { while (left.length && busy.length < (on ? 99 : 1)) busy.push(make(left.shift())); for (let i = busy.length; i--;) { const [k, j] = busy[i]; if (ext && !gl.isContextLost() && !gl.getProgramParameter(j.p, ext.COMPLETION_STATUS_KHR)) continue; this.p[k] = this.link(j); busy.splice(i, 1); } await new Promise(ok => setTimeout(ok, 16)); }
      return this;
    }
    // To make the pictures that it draws on takes a phone a tenth of a second for every new size. So for the sizes that the film uses they are made ahead, one in each frame, and kept. To change the size is then only to use others
    kept = new Map(); round = 0;
    async make(w, h) {
      const key = w + ' ' + h, round = this.round, { gl } = this, T = {}; if (this.kept.has(key)) return; for (const [k, v] of Object.entries(this.rooms(w, h))) { await tick(); if (round !== this.round) return this.free(T); T[k] = this.target(...v); /* and wiped, or that would be done when it is first used */ T[k].t.forEach((_, i) => gl.clearBufferfv(gl.COLOR, i, [0, 0, 0, 0])); if (T[k].rb) gl.clearBufferfv(gl.DEPTH, 0, [1]); }
      if (this.kept.has(key)) this.free(T); else this.kept.set(key, T);
    }
    size(w, h) { if (this.W === w && this.H === h) return; const key = w + ' ' + h; let T = this.kept.get(key); this.T = null; if (!T) { this.W = 0; super.size(w, h); this.kept.set(key, T = this.T); } this.T = T; this.W = w; this.H = h; }
    only(...keys) { for (const [k, T] of this.kept) if (!keys.includes(k)) { this.free(T); this.kept.delete(k); if (T === this.T) { this.T = null; this.W = this.H = 0; } } if (!keys.length) this.round++; }
  };
  async function prepare() {
    const at = await files(); for (const f of at('page')) { await script(f); await rest(20); }
    try { Trek.init({ calm: () => false }); } catch { } // the panel that it looks for does not exist here. Only how the forest looks is wanted (LOOK, AIR)
    const L = Trek.LOOK(), look = { ...L, bg: 0, bgA: L.groundCol.map(v => lerp(v, 1, .42)), ao: 0, dof: 0, vignette: Math.min(L.vignette, .12) }, url = URL.createObjectURL(new Blob([`(${WORK})()`], { type: 'text/javascript' }));
    const ask = what => new Promise((ok, no) => { const w = new Worker(url); w.onmessage = e => { w.terminate(); ok(e.data); }; w.onerror = e => { w.terminate(); no(Error(what + ': ' + e.message)); }; w.postMessage({ what, files: at(what), look }); });
    const land = ask('land'), body = ask('mother'); land.catch(() => { }); body.catch(() => { });
    const cv = $('land'); cv.width = cv.height = 8; const R = new (patient())(cv); await R.ready(); await R.more(); while (!tools(true)) await rest(60); if (!on) Title.early = tryOut;
    const { M, now, once, food } = await land; await rest(60); const skin = await body; await rest(60);
    const build = Body.build; let mum; Body.build = () => skin; try { mum = Bloom.build(look); } finally { Body.build = build; } // the skin comes from the worker, so what is left to do is quick
    await rest(60); const f = stage(R, cv, look, Trek.AIR, M, now, once, food, mum); for (const T of [AT.full, AT.hit + .02, AT.hit + .4, lerp(AT.grow, AT.grown, .3), lerp(AT.grow, AT.grown, .9), AT.end]) { await rest(60); f.draw(T, 1 / 30, Title.size(), 48); } // whatever is used for the first time takes a moment. So everything is, on a tiny picture
    if (!on && !f.known) await f.gauge(); if (!on) f.rest(); return F = f;
  }
  const pulse = (x, a, long) => x < a || x > a + long ? 0 : Math.sin(Math.PI * Math.pow((x - a) / long, .55)), pop = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;
  const hers = T => clamp((T - AT.grow) / (AT.grown - AT.grow), 0, 1); // how far Mother has grown. Bloom says what that looks like, and when her heart beats meanwhile
  const heart = T => [...AT.beats, ...(typeof Bloom === 'undefined' ? [] : Bloom.BEATS.map(b => lerp(AT.grow, AT.grown, b)))].reduce((a, b) => a + pulse(T, b, .5) + .6 * pulse(T, b + .28, .45), 0);

  // Mother's long roots on the ground (threads in flora.js) as something that can creep. Returns their shape, and a function that shows them grown up to g, from 0 to 1
  function creeping(shape) {
    const S = Flora.STRIDE, V = shape.data, n = V.length / S, data = new Float32Array(4 * n) /* what changes: where each point is */, mid = new Float32Array(3 * n), bars = []; // mid: the middle of the root where a point of its skin is
    for (let i = 0; i < n;) { const id = V[S * i + 7], u = V[S * i + 12]; let j = i; while (j < n && V[S * j + 7] === id && Math.abs(V[S * j + 12] - u) < 1e-6) j++; const m = Math.max(1, j - i - 1), c = [0, 1, 2].map(k => { let v = 0; for (let q = i; q < i + m; q++) v += V[S * q + k]; return v / m; }); for (let q = i; q < j; q++) mid.set(c, 3 * q); let b = bars[bars.length - 1]; if (!b || b.id !== id) bars.push(b = { id, from: i, line: [] }); b.to = j; if (!b.line.length || u > b.line[b.line.length - 1][3]) b.line.push([...c, u]); i = j; }
    const r = dice(31); bars.forEach((b, i) => { b.long = b.line[b.line.length - 1][3]; const [x, y] = b.line[0]; b.late = r(); b.seed = 9 * r(); b.of = bars[shape.from[i]] || null; b.earth = V[S * b.from + 11] > 8.5; if (b.of) b.start = b.of.line.reduce((a, p) => Math.hypot(p[0] - x, p[1] - y) < Math.hypot(a[0] - x, a[1] - y) ? p : a)[3]; }); // of: the root that this one branches from, or that pushes this piece of earth up
    for (let i = 0; i < n; i++) data.set(V.subarray(S * i, S * i + 4), 4 * i); const own = { ...shape, data: V.slice() }; let was = -1, to = null; return { shape: own, bars, grow(g, R) {
      if (g === was) return; was = g; for (const b of bars) {
        const run = b.of ? b.of.front - b.start : b.long * 1.02 * (x => x * (1.45 - .45 * x))(clamp((g - .13 - .07 * b.late) / .60, 0, 1)), f = b.front = Math.min(run, b.long * 1.02); let k = 1; while (k < b.line.length - 1 && b.line[k][3] < f) k++; const p = b.line[k - 1], q = b.line[k], e = clamp((f - p[3]) / (q[3] - p[3]), 0, 1), tip = [0, 1, 2].map(j => lerp(p[j], q[j], e)), way = Math.atan2(q[1] - p[1], q[0] - p[0]), rise = b.earth ? pop(run / .8) : 0, sway = .16 * Math.sin(g * 46 + b.seed) * (1 - soft(.85, 1, f / b.long)), full = lerp(.5, 1, soft(.3, .9, g));
        for (let i = b.from; i < b.to; i++) { const o = S * i, z = 4 * i, a = f - V[o + 12]; if (b.earth) { const c = 3 * i; data[z] = mid[c] + (V[o] - mid[c]) * rise; data[z + 1] = mid[c + 1] + (V[o + 1] - mid[c + 1]) * rise; data[z + 2] = V[o + 2] - .3 * (1 - rise); continue; } if (a <= 0) { data[z] = tip[0] - Math.sin(way) * sway; data[z + 1] = tip[1] + Math.cos(way) * sway; data[z + 2] = f <= 0 ? -1 : tip[2]; continue; } const w = Math.pow(Math.min(1, a / 1.9), .7) * lerp(full, 1, g), h = sway * Math.max(0, 1 - a / 1.3) ** 2, c = 3 * i; data[z] = mid[c] + (V[o] - mid[c]) * w - Math.sin(way) * h; data[z + 1] = mid[c + 1] + (V[o + 1] - mid[c + 1]) * w + Math.cos(way) * h; data[z + 2] = mid[c + 2] + (V[o + 2] - mid[c + 2]) * w; } // thin at its end, and feeling its way
      }
      const o = R.shapes && R.shapes.get(own), gl = R.gl; if (!o) { for (let i = 0; i < n; i++) own.data.set(data.subarray(4 * i, 4 * i + 3), S * i); return; } // the renderer has not seen this shape yet, and takes it as it is now
      if (!to) { to = gl.createBuffer(); gl.bindVertexArray(o.vao); gl.bindBuffer(gl.ARRAY_BUFFER, to); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); gl.bindVertexArray(null); } // from now on the places come from a list of their own, a quarter as long as everything about the points
      gl.bindBuffer(gl.ARRAY_BUFFER, to); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); // all of it anew: to change what the last picture may still be drawn from would mean to wait for it
    } };
  }

  function stage(R, cv, look, AIR, M, now, once, food, mum) {
    const LINE = Math.tan(13 * Math.PI / 180), r2 = dice(7), away = (x, y) => Math.hypot(x - M.x, y - M.y), HERS = ['threads', 'bud'], STAY = ['log', 'root', 'stone'], n = now.n, HALF = now.half;
    const by = new Map(), add = (t, o) => { let g = by.get(t.shape); if (!g) by.set(t.shape, g = { shape: t.shape, all: [], n: 0, m: 0 }); const e = { x: t.x, y: t.y, z: t.z || 0, s: t.s, yaw: t.yaw || 0, tx: t.tx || 0, ty: t.ty || 0, seed: t.seed || 0, tint: t.tint || [1, 1, 1], moves: !!o, ...o }; g.all.push(e); return e; };
    // what stands there now, and what stood inside Mother's circle before. The latter is blown away
    const web = creeping((now.things.find(t => t.kind === 'threads') || { shape: Flora.threads(M.circle, M.foot * .8, 5) }).shape); for (const t of now.things) { const d = away(t.x, t.y); if (HERS.includes(t.kind)) add(t.kind === 'threads' ? { ...t, shape: web.shape } : t, { hers: t.kind, late: (Math.atan2(t.y - M.y, t.x - M.x) / TAU + 1.3) % 1 }); else if (STAY.includes(t.kind) || d > M.circle + .3) add(t); else add(t, t.kind === 'pebbles' ? { bared: true } : { back: (Math.atan2(t.y - M.y, t.x - M.x) / TAU + 1.6) % 1 }); }
    food.forEach((t, i) => { const d = away(t.x, t.y); add(t, d > M.circle + .3 ? undefined : { food: t.kind, at: AT.grown - 2.6 + .8 * (i % 4) }); }); // berries and mushrooms, which are kept apart from what stands there
    for (const t of once.things) { const d = away(t.x, t.y); if (d <= M.circle + .3 && !HERS.includes(t.kind) && !STAY.includes(t.kind)) add(t, { gone: d, a: Math.atan2(t.y - M.y, t.x - M.x), fast: .7 + .6 * r2() }); }
    const pieces = ROCK.parts.map((s, i) => add({ shape: s, x: M.x, y: M.y, s: 1, yaw: s.yaw, seed: i / 7 }, { piece: i, fast: .8 + .4 * r2() })), core = add({ shape: ROCK.core, x: M.x, y: M.y, s: 1 }, { core: true }), rim = add({ shape: wall(), x: M.x, y: M.y, s: 1 }, { rim: true }), heap = add({ shape: mound(), x: M.x, y: M.y, s: 1 }, { heap: true }), lumps = [clod(2), clod(9)];
    for (let i = 0; i < 46; i++) { const a = r2() * TAU, q = r2(); add({ shape: lumps[i % 2], x: M.x, y: M.y, s: .1 + .2 * q * q, seed: r2(), tint: mix([.8, .8, .8], [1.2, 1.15, 1.1], r2()) }, { clod: a, fast: 2 + 6.4 * r2(), high: 4 + 5 * r2(), spin: 9 * (r2() - .5) }); }
    for (const g of by.values()) { g.f = new Float32Array(12 * g.all.length); g.whole = g.shape; g.thin = g.shape.thin; } const groups = [...by.values()];
    // the land as a picture for the renderer: moss, water, sunlight, dimness. It changes from once to now while the blast runs over it
    const bytes = L => { const d = new Uint8Array(4 * n * n); for (let i = 0; i < n * n; i++) { const x = (i % n + .5) / n * 2 * HALF - HALF, y = (Math.floor(i / n) + .5) / n * 2 * HALF - HALF; d[4 * i] = 255 * L.moss[i]; d[4 * i + 1] = clamp(127.5 + L.water[i] / 8 * 255, 0, 255); d[4 * i + 2] = 255 * L.sun[i]; d[4 * i + 3] = 255 * L.cover[i]; } return d; };
    const A = bytes(now), Z = bytes(once), spots = []; for (let i = 0; i < n * n; i++) { const x = (i % n + .5) / n * 2 * HALF - HALF - M.x, y = (Math.floor(i / n) + .5) / n * 2 * HALF - HALF - M.y, d = Math.hypot(x, y), a = Math.atan2(y, x); if (d < M.circle + 4) spots.push([4 * i, d, d + 2.2 * (noise(Math.cos(a) * 3 + 5, Math.sin(a) * 3 + 5, d * .5) - .5), clamp((noise(Math.cos(a) * 8 + 9, Math.sin(a) * 8 + 9, 1) - .5) * 4, 0, 1) * soft(7.5, 2, d) * .6 + soft(3, 1.5, d) * .9, .44 + .3 * noise(x * .9 + 3, y * .9, 4) + .06 * noise(x * 4, y * 4, 8), soft(M.circle, M.circle + 3, d)]); }
    let x0 = n, y0 = n, x1 = 0, y1 = 0; for (const [o] of spots) { const x = o / 4 % n, y = Math.floor(o / 4 / n); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } // the part of the land that changes
    const wide = x1 - x0 + 1, high = y1 - y0 + 1, D = new Uint8Array(4 * wide * high); for (let y = 0; y < high; y++) D.set(A.subarray(4 * (n * (y0 + y) + x0), 4 * (n * (y0 + y) + x1 + 1)), 4 * wide * y); for (const q of spots) q.push(4 * (wide * (Math.floor(q[0] / 4 / n) - y0) + q[0] / 4 % n - x0)); // the same as a picture of its own, which is all that is sent
    let state = null, tex = null; const seen = R.field(null, new Uint8Array(32).fill(255), 4, true);
    function field(T) { const run = clamp((T - AT.hit) * 15, -2, M.circle + 7), burnt = Math.round(60 * (1 - soft(.05, .7, hers(T)))) / 60, green = Math.round(90 * hers(T)) / 90, key = run + '/' + burnt + '/' + (green > .42 ? green : 0); if (key === state) return tex; state = key; for (const [o, d, e, dark, late, left, z] of spots) { const k = soft(e + 1.2, e + 2.4, run) , j = k * (d < M.circle + 3.4 ? 1 : 0) || +(d >= M.circle + 3.4); const moss = lerp(left, 1, soft(late, late + .2, green)); /* the blast tears it off, and it creeps back while Mother grows */ D[z] = lerp(Z[o], A[o] * moss, j); for (let c = 1; c < 3; c++) D[z + c] = lerp(Z[o + c], A[o + c], j); D[z + 3] = Math.max(lerp(Z[o + 3], A[o + 3], j), 255 * dark * burnt * k); } tex ||= R.field(null, A, n); const gl = R.gl; gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, wide, high, gl.RGBA, gl.UNSIGNED_BYTE, D); return tex; }
    const mumN = 12 * mum.rig.count, bones = new Float32Array(3840), slot = R.slot(); R.load(slot, mum.body);
    function mother(T) { // her rig says how she stands and grows. Here she is put in her place
      const g = hers(T), u = T * .5 % 1, hit = (t, w) => Math.exp(-((u - t) ** 2) / w), calm = soft(AT.grown, AT.grown + .8, T), beat = lerp(heart(T), hit(.12, .004) + .6 * hit(.34, .005), calm);
      const raw = mum.rig.pose({ time: T, shut: .1, fold: .2, beat: lerp(.07, .025, soft(.6, 1, g)) * beat, stir: soft(.6, 1, g), drink: lerp(1.3, .4, soft(.7, 1, g)), flow: T * .7, reach: [0, 0], grown: g }), t = .35 + Math.PI / 2, p = mum.stem.p;
      for (let i = 0; i < mumN; i += 12) { const C = Math.cos(t) * BIG, S = Math.sin(t) * BIG, x0 = M.x - C * p[0] + S * p[1], y0 = M.y - S * p[0] - C * p[1], z0 = -BIG * mum.soil; for (let j = 0; j < 4; j++) { const x = raw[i + j], y = raw[i + 4 + j], z = raw[i + 8 + j], e = j === 3; bones[i + j] = C * x - S * y + (e ? x0 : 0); bones[i + 4 + j] = S * x + C * y + (e ? y0 : 0); bones[i + 8 + j] = BIG * z + (e ? z0 : 0); } } return beat;
    }
    const fall = T => { const u = 1 - clamp((T - AT.full) / (AT.hit - AT.full), 0, 1); return [M.x + 9.5 * u, M.y + 5.5 * u, 26 * u + .3]; };
    // the camera: close behind the falling asteroid, then down to where the biome begins
    function camera(T, s) {
      const W = s.w / s.px, H = s.h / s.px, g = hers(T), close = soft(AT.hit + .7, AT.grow + .6, T), back = soft(.26, .97, g), zoom = lerp(lerp(lerp(HIGH, 1.9, soft(AT.out, AT.hit, T)), .56, close), 1, back), pitch = lerp(lerp(64, 38, soft(AT.hit + .5, AT.grow + .4, T)), 35, back) * Math.PI / 180, /* it goes near to see her sprout, and slowly back while she grows */ cp = Math.cos(pitch), sp = Math.sin(pitch), p = fall(T), q = Math.max(0, T - AT.hit), shake = T < AT.hit ? .05 * soft(AT.out, AT.hit, T) : .55 * Math.exp(-4.5 * q) + .06 * heart(T) * (1 - soft(0, .1, g)), at = [p[0] + shake * Math.sin(T * 61), p[1] + cp / sp * p[2] + lerp(-.6 * soft(AT.out, AT.crack, T), -.6, back) + 1.1 * soft(.12, .4, g) * (1 - soft(.5, .97, g)) + shake * Math.cos(T * 53), 0];
      const asp = W / H, base = Math.min(W, H) / (W < H ? W / WIDE : H / TALL) / 2 / LINE, dist = base * zoom, hx = LINE * Math.max(asp, 1) * dist, hy = hx / asp; return { at, pitch, cp, sp, base, dist, hx, hy, u: s.w / 2 / hx, far: Math.hypot(hx, hy / sp), spot: (x, y, z = 0) => [s.w / 2 + (x - at[0]) * s.w / 2 / hx, s.h / 2 + ((y - at[1]) * sp + (z - at[2]) * cp) * s.w / 2 / hx] };
    }
    function pose(o, T) { // the things that move. Returns how large it is, 0 if it is not there
      const t = T - AT.hit; if (o.gone !== undefined) { const k = t - o.gone / 15; if (k <= 0) return o.s; const e = k * o.fast; if (e > .85) return 0; o.X = o.x + Math.cos(o.a) * 9 * e; o.Y = o.y + Math.sin(o.a) * 9 * e; o.Zz = o.z + 6 * e - 7 * e * e; o.W = o.yaw + 5 * e; o.TX = 1.2 * e; return o.s * (1 - soft(.25, .85, e)); }
      const g = hers(T); if (o.hers) { if (o.hers === 'threads') return g > .13 ? o.s : 0; const k = pop((g - .78 - .16 * o.late) / .055); return k <= .02 ? 0 : o.s * k; } // the lights come up one after another, around her
      if (o.bared) return o.s * soft(.1, .4, t); // the blast lays them open
      if (o.back !== undefined) { const k = soft(0, 1, (g - .50 - .14 * o.back) / .34); o.Zz = o.z - .25 * o.s * (1 - k); return k <= .02 ? 0 : o.s * lerp(.35, 1, k); } // the moss comes back while she grows
      if (o.food) { const q = T - o.at; if (q <= 0) return 0; if (o.food === 'berry') { o.Zz = q < .6 ? 8 * (1 - (q / .6) ** 2) : 2.2 * (q - .6) * Math.max(0, .92 - q) * 4; return o.s; } return o.s * soft(0, 1.4, q); } // a berry falls from the leaves above, a mushroom grows out of the ground, as in trek.js
      if (o.clod !== undefined) { if (t <= 0) return 0; const G = 13, land = 2 * o.high / G, k = Math.min(t, land), d = 1 + o.fast * k, by = g - .13 - .60 * Math.min(1, d / 9) ** 1.3 - .04 * o.seed /* when the roots come by. They nudge it, and it crumbles */; o.X = M.x + Math.cos(o.clod) * d; o.Y = M.y + Math.sin(o.clod) * d; o.Zz = Math.max(.02, .1 + o.high * k - G / 2 * k * k) + (by > 0 && by < .03 ? .14 * Math.sin(by / .03 * Math.PI) : 0); o.W = o.spin * k + 1.5 * soft(0, .04, by); o.own ||= o.tint; const hot = .8 * Math.exp(-(2.6 + 3 * o.seed) * t) * (1 - soft(.8, 1.4, t)); /* it glows for a moment, and cools */ o.tint = hot > .01 ? o.own.map((v, i) => lerp(v, [3.6, 1.2, .35][i], hot)) : o.own; return o.s * (1 - soft(.01, .10, by)); }
      if (o.heap) { const k = soft(.02, .13, g) * (1 - soft(.33, .58, g)); if (k <= .01) return 0; o.Zz = -.5 * (1 - k) + .02 * heart(T) * k; return lerp(1.25, 1, k); }
      if (o.rim) { const k = soft(0, .3, t) * (1 - soft(.08, .40, g)); if (k <= .01) return 0; o.Zz = -.45 * (1 - k); o.tint = mix([.60, .58, .58], [1, 1, 1], soft(.3, .95, k)); return lerp(.8, 1, soft(0, .25, t)); }
      if (t <= 0) return 0; const h = heart(T), open = soft(0, 1, (T - AT.crack) / .8), sink = soft(.10, .42, g); if (o.core) { const k = soft(.02, .20, g); if (k >= 1) return 0; o.tint = mix([1, 1, 1], [.85, .66, .5], soft(AT.crack + .3, AT.grow + 1.2, T)); o.Zz = .26 - .5 * k; return SIZE * (1 + .05 * h) * (1 - .45 * k); } // what was inside the rock goes into the ground, and she comes up there
      if (sink >= 1) return 0; const a = o.yaw, out = .035 + .06 * h * (1 - open) + (.75 * open + .5 * sink) * o.fast; o.X = M.x + Math.cos(a) * out; o.Y = M.y + Math.sin(a) * out; o.tint = mix([1, 1, 1], [.72, .52, .42], soft(AT.crack + .2, AT.grow + 1.6, T)); o.Zz = .26 - .22 * open - 1.1 * sink; o.TX = .75 * open * o.fast + .5 * sink; return SIZE;
    }
    // How fine it is drawn, as a part of 2 dots for each point of the page: once for the fall, where there is more to draw and everything moves fast, and once for what follows. It changes in the flash of the crash, where nobody can see it.
    // It begins with what suits a phone, or with what the last film on this device ended with. Tests before the film (gauge) and the film itself (watch) correct that. Neither is trusted alone, because the graphics card of a phone runs slower when it has little to do or is warm: the same picture can take twice as long a second later
    const KEY = 'genome-land-film', LEAST = .4, GOAL = { fall: 18, grow: 23 } /* ms that one picture may take. There are 33, but the clouds on top and the browser need some */, now2 = T => T < AT.hit ? 'fall' : 'grow', middle = L => [...L].sort((a, b) => a - b)[L.length >> 1], trial = {};
    const page = () => { const d = Math.min(devicePixelRatio || 1, 2); return [Math.round(innerWidth * d), Math.round(innerHeight * d)]; }, dots = f => page().map(v => Math.max(2, Math.round(v * f))), whole = () => page()[0] * page()[1], fine = { fall: clamp(Math.sqrt(4.2e5 / whole()), .5, 1), grow: clamp(Math.sqrt(5.8e5 / whole()), .5, 1) }, SHARE = fine.grow / fine.fall; let known = false, changing = false;
    try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && o.page + '' === page() + '' && ['fall', 'grow'].every(k => o[k] >= LEAST && o[k] <= 1)) { fine.fall = o.fall; fine.grow = o.grow; known = true; } } catch { }
    const room = async f => { const [w, h] = page(); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; await tick(); } await R.make(...dots(f)); }, ready = async all => { for (const k in all) await room(all[k]); };
    const fit = (f, by) => { const to = clamp(f * by, LEAST, 1); return Math.abs(to / f - 1) < .1 ? f : to; }; // a small change is not worth new pictures
    let spent = { fall: [], grow: [] }, less = { fall: 0, grow: 0 }, more = 0, asked = 0, judged = false; const change = next => { if (changing || Object.keys(next).every(k => next[k] === fine[k])) return; changing = true; ready(next).then(() => { Object.assign(fine, next); tidy(); }, () => { }).then(() => { changing = false; }); };
    const tidy = () => R.only(...Object.values(fine).map(f => dots(f).join(' '))); // only the pictures in use are kept
    return {
      camera, fall, fine, gl: R.gl, size: () => [R.W, R.H], rest() { R.only(); cv.width = cv.height = 8; }, // gives back the memory of its pictures
      get trial() { return Object.values(trial).join(', ') || (known ? 'kept' : ''); },
      get known() { return known; },
      async rooms() { spent = { fall: [], grow: [] }; less = { fall: 0, grow: 0 }; more = asked = 0; judged = false; await ready(fine); tidy(); },
      async gauge(few) { // how long does a costly moment of each part take, before anything can be seen of the forest? few: the film waits in the clouds for it, so only the fall is tried, and the rest follows from it
        const s = Title.size(), b0 = on; for (const [k, T] of [['fall', AT.out + .6], ['grow', AT.grown]].slice(0, few ? 1 : 2)) {
          await room(fine[k]); const all = []; for (let i = 0; i < (few ? 4 : 7) && !(all[1] > 150); i++) { await tick(); await Title.took(Title.gl, () => { }); /* what was drawn before is done */ if (on !== b0) return; const was = { ...fine }; fine.fall = fine.grow = was[k]; const t = Title.took(R.gl, () => this.draw(T, 1 / 30, s)); Object.assign(fine, was); all.push(await t); } if (on !== b0) return;
          const ms = middle(all.slice(all.length > 2 ? 2 : 1)); trial[k] = `${k} ${Math.round(ms)} ms at ${fine[k].toFixed(2)}`; if (!ms) continue; const by = Math.sqrt(GOAL[k] / ms); if (few && by > 1 && by < 1.5) continue; /* to wait for sharper pictures only pays if they are much sharper */ fine[k] = fit(fine[k], by); if (few) fine.grow = fit(fine.grow, clamp(fine.fall * SHARE, LEAST, 1) / fine.grow);
        }
        known = true; if (few) { await ready(fine); tidy(); }
      },
      // during the film. gaps: ms from each of the last pictures to the next, show: draws one, and is timed now and then
      watch(T, show) { const k = now2(T); if (asked || spent[k].length && T - spent[k].at < .3) { show(); return; } asked = 1; spent[k].at = T; Title.took(R.gl, show).then(v => { asked = 0; if (v) spent[k].push(v); if (spent[k].length > 5) spent[k].shift(); if (spent[k].length > 2) this.judge(k, middle(spent[k])); }); },
      judge(k, ms) {
        if (k === 'fall') { if (on && on.T > AT.hit - .9 && !changing && !judged && !less.fall) { judged = true; const by = GOAL.fall / ms; if (by < .74 || by > 1.7) change({ ...fine, grow: fit(fine.grow, Math.sqrt(by)) }); } } // the fall is a longer test than the one before it, so it also says how fine the rest can be. There is time to make the pictures before the flash
        else if (ms < 13 && fine.grow < .95 && !less.grow && more < 2 && on && on.T > AT.hit + 1.5 && on.T < AT.grown) { more++; spent.grow.length = 0; change({ ...fine, grow: Math.min(1, fine.grow * 1.15) }); } // far from what it can do
      },
      coarser(T, ms) { // pictures come every ms on average, which is too seldom
        const k = now2(T), v = spent[k].length ? middle(spent[k]) : 99; if (changing || v < 13) return; /* not the graphics card is what takes so long */ less[k]++; spent[k].length = 0; const by = clamp(Math.sqrt(30 / ms), .75, .92), next = { ...fine }; next[k] = Math.max(LEAST, fine[k] * by); if (k === 'fall') next.grow = Math.max(LEAST, fine.grow * by); change(next);
      },
      keep() { const [w, h] = page(), up = spent.fall.length > 2 && !less.fall && middle(spent.fall) < 12 ? 1.1 : 1; known = true; fine.fall = Math.min(1, fine.fall * up); try { localStorage.setItem(KEY, JSON.stringify({ page: [w, h], ...fine })); } catch { } }, // for the next time
      async steps(T) { // for ?debug: what each step of one picture takes, in ms: how much sooner a picture is done without it
        await ready(fine); const { gl } = R, { use } = R, s = Title.size(), KIND = ['drawArrays', 'drawElements', 'drawElementsInstanced', 'drawArraysInstanced'], met = new Set(); let now = null, skip = null; const time = async () => { const L = []; for (let i = 0; i < 5; i++) { await tick(); if (on) return -1; L.push(await Title.took(gl, () => this.draw(T, 1 / 30, s))); } return middle(L); };
        R.use = function (p, ...a) { now = p; met.add(p); return use.call(this, p, ...a); }; for (const k of KIND) { const f = gl[k]; gl[k] = function (...a) { if (now !== skip) f.apply(gl, a); }; }
        try { await time(); const all = await time(), out = [['all', all]]; for (const p of met) { skip = p; const v = await time(); if (v < 0) return null; out.push([Object.keys(R.p).find(k => Object.getOwnPropertyDescriptor(R.p, k).value === p), all - v]); } return out.sort((a, b) => b[1] - a[1]); } finally { delete R.use; for (const k of KIND) delete gl[k]; }
      },
      draw(T, dt, s, tiny) {
        const W = innerWidth, H = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2), w = tiny || Math.round(W * dpr), h = tiny || Math.round(H * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        const c = camera(T, s), { at, cp, sp, hx, hy, far, dist } = c, p = fall(T), t = T - AT.hit, before = t < 0, g1 = hers(T), there = g1 > 0, beat = there ? mother(T) : .8 * heart(T), flora = []; if (g1 > .13) web.grow(g1, R);
        for (const g of groups) { g.n = 0; g.shape = before && g.thin || g.whole; const r0 = Math.max(g.shape.r, .3), high = g.shape.high; for (const o of g.all) { o.X = o.x; o.Y = o.y; o.Zz = o.z; o.W = o.yaw; o.TX = o.tx; const k = o.moves ? pose(o, T) : o.s; if (!k) continue; const r = r0 * k, u = o.X - at[0], v = (o.Y - at[1]) * sp + (o.Zz + high * k / 2) * cp; if (Math.abs(u) > hx + r + 2.5 || Math.abs(v) > hy + r * sp + high * k * cp + 2) continue; g.f.set([o.X, o.Y, o.Zz, k, o.W, o.TX, o.ty, o.seed, ...o.tint, 1], 12 * g.n++); } g.g = g.f; if (g.n) flora.push(g); }
        // the light: of the fire as it comes down, of the blast, and then of Mother
        const flash = before ? 0 : Math.exp(-3.2 * t), her = .30 * soft(AT.crack, AT.grow + 1, T) + .25 * soft(.2, .55, g1) + .45 * soft(.58, .92, g1), ember = before ? 0 : .3 + .9 * heart(T), lamp = before ? [p[0], p[1], p[2] * .5 + 1, 9 + p[2] * .4] : [M.x, M.y, 2.2, lerp(6.4 + 8 * flash, 6.4, her)], glow = before ? mix([0, 0, 0], [1.5, .72, .26], soft(20, 2, p[2])) : AIR.glow.map((v, i) => v * lerp(ember, 1 + lerp(.5, .12, g1) * beat, her) + [3.4, 2, .9][i] * flash);
        const blow = clamp(t * 17, 0, 15) * (1 - soft(.5, 1.3, t)), push = new Float32Array(16); if (blow > .1) push.set([M.x, M.y, blow + 2, 3]); const roots = lerp(-3, M.circle, soft(.2, .85, g1)), ring = !before && t < 1.1 ? [...c.spot(M.x, M.y).map((v, i) => v / [s.w, s.h][i]), .9 * (1 - Math.exp(-1.7 * t)), .013 * (1 - soft(.1, 1.1, t))] : null, up = 9;
        R.draw({ yaw: 0, pitch: c.pitch, dist, at, pan: [0, 0], flat: true }, look, { time: T, dpr, ss: tiny ? 1 : fine[now2(T)], sample: -1, full: c.base * .75, scale: Math.max(12, far * .5), base: at, reach: Math.min(1.35 * far, 60), near: dist - far * cp - up, far: dist + far * cp + up, ripple: ring, clouds: before ? null : cloud(t, M), flora, soil: [at[0], at[1], -.05, 3 * far], cast: there ? [{ slot, bones, airy: true, fade: 1, young: g1 < 1 ? { fresh: 0, look } : undefined /* her parts are not yet as large as each other */ }] : [],
          land: { half: HALF, a: field(T), b: seen, sun: AIR.sun, shade: AIR.shade, mist: AIR.mist, glow, lamp, mum: [M.x, M.y, roots, M.foot], rings: null, push, open: 1, calm: false } });
      },
      // the light of the crash, on the picture on top
      dust(T, s) {
        const c = camera(T, s), t = T - AT.hit; if (t < 0) return; over(true); if (t < GLOW) flat(s, 1, c.spot(M.x, M.y, .5), [9 * c.u, 0], [-1, -1, 1, 1], { age: Math.exp(-5 * t) * (1 - soft(.6 * GLOW, GLOW, t)), a: mix([1, .88, .66], [1, .46, .16], soft(0, .3, t)) });
        if (t < .36) flat(s, 3, c.spot(M.x, M.y), [Math.max(s.w, s.h) / 2, 0], [-2.5, -2.5, 2.5, 2.5], { age: t < .05 ? 1 : (1 - soft(.03, .36, t)) ** 1.3, a: [1, .84, .60] });
      }
    };
  }
  // The dust of the crash, made like the smells on the Senses map: soft puffs that the renderer blurs into one slowly rolling cloud (mist in renderer.js). Some of it rolls outwards over the ground, some rises over the hole, and a little haze stays for a while
  const PUFFS = (() => {
    const r = dice(21), all = [], add = (n, f) => { for (let i = 0; i < n; i++) all.push({ a: (i + r()) / n * TAU, tone: r(), late: 0, ...f(i) }); };
    add(54, () => { const q = r(); return { from: 1, far: 4.5 + 6.5 * Math.sqrt(q), up: 1.6 + 1.9 * r(), r: [1.1, 1.9 + 1.7 * r()], thick: .55 + .4 * q, long: 1.7 + 1.6 * r() }; });
    add(18, i => ({ from: .2, far: .5 + 1.3 * r(), up: 2 + 3.4 * r(), r: [.9, 1.7 + 1.1 * r()], thick: .7 + .3 * r(), late: .035 * i, long: 1.9 + 1.2 * r() }));
    add(12, () => ({ from: 1, far: 1 + 5 * r(), up: 1.2 + 1.4 * r(), r: [2, 3.4 + 1.4 * r()], thick: .17 + .1 * r(), late: .2, long: 3 + 1 * r() })); return all;
  })(), GLOW = .8, CLEAN = AT.hit + GLOW; // when there is nothing left to draw on the picture on top
  function cloud(t, M) { // the dust t seconds after the crash, as the renderer wants it: place, size, colour, how dense, how much of it is seen
    const f = cloud.f ||= new Float32Array(9 * PUFFS.length); let n = 0; for (const p of PUFFS) { const u = t - p.late, k = u / p.long; if (k <= 0 || k >= 1) continue; const e = 1 - Math.exp(-2.6 * u), d = p.from + p.far * e, c = mix(mix([.52, .39, .27], [.82, .67, .49], p.tone), [1, .60, .27], 1 - soft(0, .45, u)); f.set([M.x + Math.cos(p.a) * d + .35 * u, M.y + Math.sin(p.a) * d + .16 * u, .5 + p.up * (1 - Math.exp(-3.2 * u)) + .35 * u, lerp(...p.r, e) * (1 + .12 * u), ...c, p.thick * soft(0, .06, u) * (1 - soft(.25, 1, k)), 1], 9 * n++); }
    return n ? { f, n } : null;
  }

  // ---- the film. T is its time, air that of the clouds, which go on while the film waits
  let on = null;
  const bez = (a, b, c, t) => a.map((v, i) => lerp(lerp(v, b[i], t), lerp(b[i], c[i], t), t));
  function begin(now) { // everything that is chosen once
    const s = Title.size(), t0 = Title.time(now), at = target(t0 + .75), b = on; Object.assign(b, { t0, at, start: [1.12, 1.0], bend: [1.0, 1.25] });
    // where the asteroid comes closest to the letters, and when
    const L = Title.letters; let best = 9; for (let i = 0; i <= 60; i++) { const T = lerp(AT.rock, AT.sky, i / 60), p = path(T, s), x = (p.at[0] - s.cx) / s.S, y = (p.at[1] - s.cy) / s.S; for (const l of L) { const d = Math.hypot(l.x - x, l.y - y); if (l.y > 0 && d < best) { best = d; b.knock = { T, x, y }; } } }
    const r = dice(5); b.fly = new Map(L.map(l => { const d = [l.x - b.knock.x, l.y - b.knock.y], k = Math.hypot(...d) || 1; return [l, { late: b.knock.T + .05 * k, v: [d[0] / k * 1.1 + l.x * .35, d[1] / k * .5 + Math.sign(l.y) * 1.7], spin: [3 * (r() - .5), 3 * (r() - .5), 2.4 * (r() - .5)] }]; }));
  }
  function goal(T, s) { // where on the screen the spot is that it falls to. It moves to the middle while the view comes nearer
    const to = soft(AT.dive + .3, AT.full - .2, T); return [lerp(s.cx + on.at[0] * s.R, s.w / 2, to), lerp(s.cy + on.at[1] * s.R, s.h / 2, to)];
  }
  function path(T, s) { // the way through space: from behind the eye, past the letters, down to the planet. It bends along with the spot it flies to, so that it arrives there without a jump. back: where it comes from, which is where its tail points
    const b = on, m = Math.min(s.w, s.h), k = clamp((T - AT.rock) / (AT.sky - AT.rock), 0, 1), u = 1 - (1 - k) ** 1.7, a = [s.w * b.start[0], Math.min(s.h, s.cy + 2.2 * s.R) * b.start[1]], c = [s.cx + b.at[0] * s.R, s.cy + b.at[1] * s.R], q = [lerp(a[0], c[0], .42), lerp(a[1], c[1], .2)]; const g = goal(T, s), back = a.map((v, i) => (1 - u) * (v - q[i]) + u * (q[i] - c[i])); return { at: bez(a, q, c, u).map((v, i) => v + u * u * (g[i] - c[i])), r: m * lerp(.085, .011, Math.pow(u, .75)), back };
  }
  function letter(l, m, T) { // knocked away by the asteroid, and then past the eye
    const f = on.fly.get(l), t = T - f.late; if (t <= 0) return m; const z = .5 * t + 3.4 * t * t, at = [m[12] + f.v[0] * t * (1 + t), m[13] + f.v[1] * t * (1 + t), m[14] + z], k = z > Title.FAR * .86 ? 0 : 1, o = m.slice(); o[12] = o[13] = o[14] = 0; const q = Title.mul(Title.turn(f.spin[0] * t, f.spin[1] * t, f.spin[2] * t), o); for (let i = 0; i < 11; i++) q[i] *= k; [q[12], q[13], q[14]] = at; return q;
  }
  function space(T, s) { // the planet with the letters, larger and larger
    const e = clamp((T - AT.dive) / (AT.full - AT.dive), 0, 1), zoom = Math.exp(Math.log(17) * Math.pow(e, 1.65)), r = s.R * zoom, p = path(T, s), x = goal(T, s), late = Math.max(...[...on.fly.values()].map(f => f.late)) + 1.4, tau = Math.min(T, 1.5);
    if (T >= AT.full) { const { gl } = Title; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, s.w, s.h); gl.clearColor(.60, .59, .74, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); } // the clouds are closed
    else Title.draw(on.t0 + T, true, { r, x: x[0] - on.at[0] * r, y: x[1] - on.at[1] * r, clock: on.t0 + tau - tau * tau / 3, fly: T > late ? null : (l, m) => letter(l, m, T) }); return { p, x };
  }
  function show(T, dt, air) { // one moment of the film
    const { gl } = Title, s = Title.size(), under = T >= AT.out; if (!on.knock) begin(performance.now()); $('land').hidden = !under;
    if (T >= AT.end) return true;
    if (under && (T > AT.out + .25 || !on.seen || on.held !== undefined)) { on.seen = true; if (on.held === undefined) F.watch(T, () => F.draw(T, dt, s)); else F.draw(T, dt, s); } // at first the clouds still hide nearly all of it, and one picture does
    const bare = T > CLEAN; if (bare !== on.bare) { on.bare = bare; $('view').style.visibility = bare ? 'hidden' : ''; } if (bare) return false; let a; const c = F && T > AT.full - .3 ? F.camera(T, s) : null;
    if (!under) a = space(T, s); else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, s.w, s.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
    // the asteroid on the screen
    const m = Math.min(s.w, s.h), dir = [.48, .877]; let k = null; if (T > AT.rock && T < AT.hit) {
      const h = soft(AT.sky - .1, AT.sky + .95, T) /* it does not catch fire at once, but glows more and more */;
      if (T < AT.sky) { const near = soft(AT.sky - .9, AT.sky, T), w = lerp(Math.atan2(a.p.back[1], a.p.back[0]), Math.atan2(dir[1], dir[0]), near); k = { at: a.p.at, r: a.p.r, dir: [Math.cos(w), Math.sin(w)], heat: h, long: 7 * soft(AT.rock, AT.rock + .5, T) - 2 * near }; } // out in space. At the end its tail turns to where it points during the fall
      else { const e = soft(AT.sky, AT.full, T), w = 1 - soft(AT.full - .6, AT.full, T), r = under ? SIZE * c.u : SIZE * m / (HIGH * (s.w < s.h ? WIDE : TALL)); /* as large as it is when the clouds open, whether the forest is ready by now or not */ k = { at: under ? c.spot(...F.fall(T)) : [a.x[0] + w * e * m * .03 * Math.sin(T * 9), a.x[1] + w * e * m * .02 * Math.cos(T * 11)], r: under ? r : lerp(m * .011, r, e), dir, heat: h, long: lerp(5, 12.5, e) }; }
    }
    const fire = k ? [k.at[0] + dir[0] * m * .06, k.at[1] + dir[1] * m * .06, m * .27, k.heat * soft(AT.sky, AT.full, T)] : [0, 0, 1, 0]; over(true); clouds(s, [0, 4], T, air, fire);
    if (k) rock(s, air, k); /* air goes on while the film waits in the clouds, so the fire keeps burning */ over(true); clouds(s, [4, 6], T, air, fire); if (under) F.dust(T, s); over(false); return false;
  }

  let last = 0, gaps = [], wait = 0, pace = null;
  function frame(now) {
    const b = on; if (!b) return; if (b.held !== undefined) { if (b.drawn !== b.held) { if (b.held > AT.full && !F) return; show(b.held, 1 / 30, b.held); b.drawn = b.held; } return; } // for the tests
    if (!pace(now)) return; const gap = last ? now - last : 33; last = now; const dt = Math.min(gap / 1000, .1); // 30 pictures a second from the start to the end, as in the playground
    // the pictures it draws on are made while the asteroid is in space. In the closed clouds it draws the first ones, which take longer, and tries how fast this device is, unless that is known. If Play came before the forest was ready, it waits there
    if (F && !b.rooms) { b.rooms = 1; F.rooms().catch(e => console.error(e)).then(() => { b.rooms = 2; }); } if (b.rooms === 2 && b.T >= AT.full) { b.rooms = 3; (F.known ? Title.took(F.gl, () => F.draw(AT.out, 1 / 30, Title.size())) : F.gauge(true)).catch(e => console.error(e)).then(() => { b.set = true; }); }
    b.air += dt; if (b.T + dt < AT.full + .1 || b.set) b.T += dt; else if ((wait += dt) > PATIENCE) return stop(); else b.T = AT.full + .1 - 1e-3;
    if (gap < 100 && F && (b.T < AT.full || b.T > AT.out)) { gaps.push(gap); if (gaps.length === 12) { const ms = gaps.sort((x, y) => x - y).slice(0, 9).reduce((x, y) => x + y) / 9; /* without the longest three: a hitch says nothing about its speed */ if (ms > 36) if (b.T > AT.out) F.coarser(b.T, ms); else Title.coarser(); gaps = []; } } // clearly fewer than 30 a second, and not only once: it draws fewer points
    const from = performance.now(); try { if (show(b.T, dt, b.air)) { F.keep(); stop(); } else if (Title.meter) Title.meter.film(b.T, gap, b.T < AT.out ? null : F, from); } catch (e) { console.error(e); stop(); }
  }
  const begun = () => { getting ||= prepare(); getting.catch(e => { console.error(e); getting = null; if (on) stop(); }); };
  function play(done) {
    if (on) return; if (!Title.gl || Title.still.matches || Title.gl.isContextLost()) { on = { done }; return void (on.timer = setTimeout(stop, Title.gl && Title.still.matches ? 0 : 600)); } // no picture, or no movement wanted: only the end
    on = { done, T: 0, air: 0 }; last = wait = 0; gaps = []; pace = Title.beat(); Title.early = null; try { tools(); } catch (e) { console.error(e); return stop(); } $('skip').hidden = false; Title.guest = frame; begun();
  }
  function stop() { const b = on; if (!b) return; clearTimeout(b.timer); on = null; Title.guest = () => { }; $('view').style.visibility = ''; $('land').hidden = true; $('skip').hidden = true; if (F) F.rest(); if (Title.meter) Title.meter.end(); b.done(); }

  if (!(navigator.connection && navigator.connection.saveData)) addEventListener('load', () => setTimeout(() => { if (Title.gl && !Title.still.matches && !getting) begun(); }, 1800)); // once the letters have come up
  return { AT, play, stop, get on() { return !!on; }, get ready() { return !!F; }, get fine() { return F && F.fine; }, get trial() { return F && F.trial; }, async steps() { const all = {}; if (F && !on) { for (const [k, T] of [['fall', AT.out + .6], ['growing', AT.grown]]) { const s = await F.steps(T); if (!s) return null; all[k] = s; } if (!on) F.rest(); } return all; }, get T() { return on ? on.T : -1; }, hold(T) { if (T === undefined) on.T = on.air = on.held; on.held = T; } }; // for the tests: shows one moment, or goes on from there
})();
