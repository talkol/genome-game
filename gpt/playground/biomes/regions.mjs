// ground, sunlit ground, shore, deep water, shallows, sky, pollen
export const regions = [
 ['Crimson Canopy','Scarlet crowns above winding forest streams','498974 99c466 d6cd86 20788a 65ddd0 f0dbad ffd65a'],
 ['Fungal Kingdom','Spore meadows and luminous gills','423868 95679b c280af 25275b 4db3b7 292343 ffe982'],
 ['Luminous Reef','Coral fans on a shallow ocean floor','138998 68d4c3 b8ecbf 163879 177aae 082d4f b9fffd'],
 ['Amber Dunes','Wind-cut mesas and turquoise oases','da893f ffda84 f9cc6d 127587 40d7bc ffe8bf fff1b4'],
 ['Frozen Bloom','Glacial lakes and towering winter flowers','99c6e2 f8ffff b5fafd 3567a7 66cbea dce8ff ffffff'],
 ['Obsidian Fields','Basalt columns above rivers of lava','393142 7c5860 e37d3b e33315 ffd442 351d30 ffbd35'],
 ['Bone Valley','Ancient rib cages in a dry riverbed','ac7055 e2b47d ecc594 693c37 bd7852 f3d5ac ffe8a0'],
 ['Sky Archipelago','Hanging islands joined by wooden bridges','43896a bfdc70 e6cd85 75a7dc bde7ff 9fdbfa ffffea'],
 ['Acid Wetlands','Sulphur pools and waxy pitcher plants','426044 96ab4e d2d545 79ac16 ecff51 263e43 eaff65'],
 ['Crystal Spires','Faceted quartz and indigo springs','514587 9880c7 d4a6ee 352980 5978cc 322558 92ffff'],
 ['The Living Ground','Folded tissue, branching veins and breathing pores','a23956 ed8d81 f78576 591437 b33056 541c36 ffb9a1'],
 ['Genesis Tree','Golden sap and colossal buttress roots','386d51 adc253 dcb24b af5823 ffcb43 e8cb8f ffdb64']
].map(([name,detail,palette],i)=>({name,detail,i,id:name.toLowerCase().replaceAll(' ','-'),colors:palette.split(' ').map(x=>parseInt(x,16))}))
export const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v))
export function rng(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
export function mix(a,b,t){
 t=clamp(t)
 return ((a>>16)*(1-t)+(b>>16)*t)<<16 | (((a>>8)&255)*(1-t)+((b>>8)&255)*t)<<8 | ((a&255)*(1-t)+(b&255)*t)
}
const {sin:S,cos:C,hypot:D,abs:A,min,max}=Math
const islands=[[0,0,6.1],[-11,0,4.9],[11,0,5.2],[0,-11,4.7],[0,11,5.1],[-10,-11,4],[11,-10,4.4],[-11,10,4.4],[10,11,4.5]]
export function landscape(id){
 const {colors:c}=regions[id],phase=id*4.76
 function field(x,z){
  const u=x+.85*S(z*.7+phase),v=z+.94*C(x*.56-phase)
  const hills=S(u*.41+phase)+C(v*.5)+S(.32*(u+v))+C(u*.82-v*.48)*.55
  const r=D(x,z)
  let edge=4+hills, y=.48+.17*hills
  switch(id){
   case 0:edge=A(u-5*S(z*.25)-5)-1.12;y+=.22*S(z*.74);break
   case 1:edge=hills+1.35;break
   case 2:edge=hills+1;y=.32+.1*hills;break
   case 3:edge=min(D(u+5,v-4)-3.4,D(u-10,v+6)-4,D(u+10,v+11)-2.7);y=.78+.63*S(.75*x+.4*z+S(z*.55))+.22*C(x*1.6+v);break
   case 4:edge=min(D(u+6,v+4)-4.4,D(u-7,v-7)-5.3,D(u+8,v-12)-4);break
   case 5:edge=min(A(x+5+2.8*C(z*.48)+.38*S(2*z))-.83,A(v-6+.3*u+1.4*S(u))-.58,A(v+8-.5*u)-.75);break
   case 6:edge=5;y=.32+.095*hills+.8*clamp(A(u+3*S(z*.4))*.27-1);break
   case 7:{
    edge=-20
    for(const [a,b,r] of islands)edge=max(edge,r-D(x-a,z-b)+.24*S(x*2+z)*C(z))
    // Lower both approaches just below the deck so ramp triangles never
    // poke through the planks on bridges between nearby islands.
    const lane=min(A(x),A(z),A(A(x)-10.6),A(A(z)-10.6))
    const landing=clamp((1.85-lane)*2)*clamp((2.5-edge)*1.3)
    return [edge<0?-3.8:1+.12*hills*(1-landing),edge]
   }
   case 8:edge=hills+.64;break
   case 9:edge=A(z-6*S(.28*x)-4)-1.35;break
   case 10:edge=A(S(u*.32)+C(v*.38)+.45*S(z*.8))-.23;y=.62+.18*hills+.13*S(3*D(u,v));break
   case 11:edge=min(3.5+hills,A(v+6+.14*u)-.81);y=.38+.13*hills+.34*S(.78*u+S(v*.69));break
  }
  edge=max(edge,3.1-r)
  // Wind narrow fords through the channels so each bank can be explored.
  if([0,5,8,9,10,11].includes(id)){
   const ford=min(A(z+8+.95*S(x*.54)),A(z-8+.94*C(x*.55)),A(x+10+.88*S(z*.61)),A(x-9+.66*C(z*.71)))
   edge=max(edge,1.07-ford)
  }
  return [edge<=0?0:.05+clamp(edge*1.3)*max(.06,y),edge]
 }
 function bridge(x,z){
  return id===7&&((A(x)<1.04&&A(z)<11)||(A(z)<1.04&&A(x)<11)||(A(A(z)-10.6)<1.04&&A(x)<11)||(A(A(x)-10.6)<1.04&&A(z)<11))
 }
 function height(x,z){
  const [y,e]=field(x,z)
  return bridge(x,z)&&e<1.3?1.12:y
 }
 function color(x,z,e){
  if(e<=0)return mix(c[4],c[3],-e*(id===7?.16:.74))
  let light=.49+.19*S(x*.67+phase)+.14*C(z*1.25)+.13*C(x*.6+z*.67)+.086*S(3*z-x)
  if(id===3)light+=.12*S(6*x+2*z+S(z))
  if(id===11)light+=.12*S(5*x+1.7*S(z))
  const path=min(A(x-1.6*S(z*.48)),A(z-1.6*S(x*.48)))
  return mix(mix(mix(c[0],c[1],light),c[2],.38*clamp(1.16-path)),c[2],clamp(1-e*2))
 }
 return {field,height,color,bridge,islands}
}
