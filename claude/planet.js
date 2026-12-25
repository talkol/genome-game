'use strict';
// Everything behind the letters, in one pass over the whole screen: space, stars, the two moons and the planet.
// Lengths are in device pixels, y points up.
const PLANET_FS = `#version 300 es
precision highp float;
uniform vec2 uRes, uC, uM0, uM1;   // screen, centre of the planet, centres of the moons
uniform float uR, uT, uPx, uMr;    // radius of the planet, time, pixels per CSS pixel, radius of the moons
uniform vec3 uL;                   // towards the sun
uniform vec4 uQuiet;               // centre and half the size of the menu, where no star may sit
uniform sampler2D uMask;           // where the letters are, for the shadow they cast
out vec4 o;

const vec3 INK = vec3(.165, .118, .172);

vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx) * 2. - 1.; }
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float gn(vec3 p){
  vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.);
  #define G(a) dot(h33(i + a), f - a)
  return mix(mix(mix(G(vec3(0,0,0)), G(vec3(1,0,0)), u.x), mix(G(vec3(0,1,0)), G(vec3(1,1,0)), u.x), u.y),
             mix(mix(G(vec3(0,0,1)), G(vec3(1,0,1)), u.x), mix(G(vec3(0,1,1)), G(vec3(1,1,1)), u.x), u.y), u.z);
}
float fbm(vec3 p, int n){ float a = .5, s = 0.; for (int i = 0; i < n; i++){ s += a * gn(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
// a line of even width where d is 0; the limits keep it whole where the ground is nearly level or very rough
float ink(float d, float w){ float g = 1. / uR; return 1. - smoothstep(w - .6, w + .6, abs(d) / clamp(length(vec2(dFdx(d), dFdy(d))), .35 * g, 1.5 * g)); }
float cut(float a, float x){ float w = min(fwidth(x) * .75, 4. / uR) + 1e-5; return smoothstep(a - w, a + w, x); }  // a clean edge

float cloud(vec3 p){
  p.xz *= rot(uT * .012);
  float w = gn(p * 1.7 + 4.);
  return fbm(vec3(p.x * 1.5, p.y * 3.6 + w * 1.3, p.z * 1.5) + 11., 4);
}

vec3 space(vec2 f){
  vec2 q = (f - .5 * uRes) / min(uRes.x, uRes.y);
  // bands of dust, in flat tones
  float d = fbm(vec3(q * 1.25 * rot(.5) * vec2(.75, 1.7), 3.7), 4) - .22 * abs(dot(q, vec2(.45, .9)) + .02);
  vec3 c = vec3(.110, .086, .161);
  c = mix(c, vec3(.145, .108, .196), cut(-.12, d));
  c = mix(c, vec3(.196, .137, .231), cut(-.01, d));
  c = mix(c, vec3(.263, .173, .263), cut(.09, d));
  // stars, one try in each cell
  for (int k = 0; k < 2; k++){
    float size = (k == 0 ? 26. : 74.) * uPx;
    vec2 cell = floor(f / size), r = vec2(h12(cell + 3.1), h12(cell + 71.7));
    float on = h12(cell + 19.3);
    if (all(lessThan(abs((cell + .15 + .7 * r) * size - uQuiet.xy), uQuiet.zw))) on = 0.;
    vec2 g = (fract(f / size) - .15 - .7 * r) * size / uPx;
    float tw = .75 + .25 * sin(uT * (.6 + r.x) + r.y * 40.);
    vec3 tint = on > .9 ? vec3(.95, .55, .43) : on > .8 ? vec3(.62, .84, .82) : vec3(.984, .945, .882);
    if (k == 0){ if (on > .45) c = mix(c, tint, (1. - smoothstep(.45, 1.1, length(g))) * tw * (.35 + .5 * r.x)); }
    else if (on > .62){ // the larger ones have four points
      vec2 a = abs(g); float s = 3.5 + 4. * r.y;
      float p = pow(a.x / s, .5) + pow(a.y / s, .5);
      c = mix(c, tint, (1. - smoothstep(.85, 1.15, p)) * tw);
    }
  }
  return c;
}

void moon(inout vec3 c, vec2 f, vec2 m, float r){
  vec2 q = (f - m) / r; float d = length(q);
  if (d > 1.1) return;
  float e = 1.2 / r, in1 = 1. - smoothstep(1. - e, 1. + e, d);
  float lit = smoothstep(.86 - e, .86 + e, length(q + vec2(-.34, .20)));
  vec3 dark = vec3(.215, .150, .245);
  c = mix(c, mix(dark, vec3(.925, .447, .341), lit), in1);
}

vec3 planet(vec2 q, float r2){
  vec3 n = vec3(q, sqrt(max(0., 1. - r2)));
  vec3 p = n; p.xy *= rot(.36); p.yz *= rot(-.28); p.xz *= rot(-uT * .035 + 1.9);
  vec3 l = uL;                                     // the sun in the frame of the ground, for the shadows of clouds
  l.xy *= rot(.36); l.yz *= rot(-.28); l.xz *= rot(-uT * .035 + 1.9);

  vec3 s = p * 1.45 + vec3(2.3, .4, 5.2);
  s += .55 * vec3(gn(s * 1.2), gn(s * 1.2 + 17.), gn(s * 1.2 + 31.));
  float h = fbm(s, 4) - .015, wet = gn(p * 2.6 + 9.);

  vec3 c = vec3(.196, .388, .455);                  // deep sea
  c = mix(c, vec3(.290, .510, .537), cut(-.135, h));
  c = mix(c, vec3(.427, .663, .639), cut(-.040, h));
  vec3 land = mix(vec3(.843, .635, .310), vec3(.557, .647, .443), cut(.03, wet + h * .4)); // ochre plains, sage where it rains
  land = mix(land, vec3(.788, .420, .322), cut(.095, h + wet * .10));                      // coral forests
  land = mix(land, vec3(.459, .322, .451), cut(.185, h));                                   // plum highlands
  land = mix(land, vec3(.953, .886, .808), cut(.255, h));
  float shore = cut(0., h);
  c = mix(c, land, shore);
  float ice = cut(.0, abs(p.y) - .87 + .35 * gn(p * 4.));
  c = mix(c, vec3(.965, .925, .863), ice);
  float line = ink(h, 1.0 * uPx) * (1. - ice) + ink(abs(p.y) - .87 + .35 * gn(p * 4.), .8 * uPx);
  line = max(line, .55 * shore * (1. - ice) * max(ink(h + wet * .10 - .095, .55 * uPx), ink(h - .185, .55 * uPx)));
  c = mix(c, INK, clamp(line, 0., 1.) * .85);

  float over = cloud(p), under = cloud(normalize(p + l * .045));
  c = mix(c, c * vec3(.62, .60, .72), cut(.085, under));
  float puff = cut(.085, over);
  c = mix(c, mix(vec3(.890, .820, .800), vec3(.992, .961, .910), cut(.135, over)), puff);
  c = mix(c, INK, ink(over - .085, .55 * uPx) * .6);

  // the shadow of the letters
  float m = texture(uMask, (gl_FragCoord.xy + uL.xy * vec2(1., 1.) * uR * .085) / uRes).r;
  c = mix(c, c * vec3(.50, .44, .58), smoothstep(.35, .65, m) * smoothstep(.0, .25, n.z));

  // three flat steps from day to night, with a line of hatching between them
  float lit = dot(n, uL) + .05 * gn(p * 5.);
  float night = 1. - cut(.02, lit), dusk = 1. - cut(.27, lit);
  float a = dot(n.xy, vec2(-uL.y, uL.x)) * uR / (5.2 * uPx);
  float hatch = 1. - smoothstep(.0, .22, abs(fract(a) - .5) - .32 * smoothstep(.36, .05, lit) + .02);
  c = mix(c, c * vec3(.74, .64, .74), dusk);
  c = mix(c, INK, hatch * dusk * (1. - night) * .38);
  c = mix(c, c * vec3(.26, .24, .40) + vec3(.030, .020, .055), night);

  // what glows in the dark: life on the land
  vec3 g = p * 34., gi = floor(g), gr = h33(gi);
  float spot = length(g - gi - .5 - .25 * gr) + .25 * gr.x;
  float glow = (1. - smoothstep(.10, .26, spot)) * step(-.35, gr.y) * step(.02, h) * (1. - puff) * smoothstep(-.02, -.12, lit);
  c = mix(c, vec3(1., .77, .40), glow * (.7 + .3 * sin(uT * .8 + gr.z * 30.)));

  // the air at the edge
  float rim = 1. - n.z;
  c = mix(c, vec3(.725, .886, .839), .55 * cut(.62, rim) * cut(.10, lit) + .35 * cut(.80, rim) * cut(-.08, lit));
  return c;
}

void main(){
  vec2 f = gl_FragCoord.xy, q = (f - uC) / uR;
  float r2 = dot(q, q), r = sqrt(r2), e = .75 / uR;
  vec3 c = vec3(0.);
  if (r > 1. - 2. * e){
    c = space(f);
    moon(c, f, uM0, uMr); moon(c, f, uM1, uMr * .82);
    float side = .5 + .5 * dot(q / max(r, 1e-4), normalize(uL.xy));   // the air is bright towards the sun
    vec3 air = vec3(.553, .796, .769);
    c = mix(c, air, .13 * side * (1. - cut(1.150, r)) + .20 * side * (1. - cut(1.075, r)) + .42 * side * (1. - cut(1.026, r)));
  }
  float in1 = 1. - smoothstep(1. - e, 1. + e, r);
  if (in1 > 0.) c = mix(c, planet(q * min(1., .9995 / max(r, 1e-4)), min(r2, .999)), in1);
  o = vec4(c, 1.);
}`;
