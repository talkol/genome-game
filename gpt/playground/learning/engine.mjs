import Genome from '../develop.mjs?v=58'

// ---- Public input boundary --------------------------------------------------
export function develop(text) {
  if (typeof text !== 'string' || text.length > 150000 || !/^genome\s+\S+\s+lang\s+3\s*(?:#.*)?$/m.test(text))
    throw Error('Expected a v3 genome of at most 150,000 characters.');
  const genome = Genome.parse(text);
  if (genome.ins.length > 256) throw Error('Too many instructions (maximum 256).');
  return Genome.develop(genome); // Rest anatomy, without the optional display curl.
}

const PI = Math.PI, TAU = 2*PI, g = 9.81;
const clamp = (x, a=0, b=1) => Math.max(a, Math.min(x, b));
const sum = (arr, f) => arr.reduce((a,b) => a+f(b),0);
const mean = (arr,f) => sum(arr,f)/Math.max(1,arr.length);
const peak = (arr,f) => arr.reduce((a,b) => Math.max(a,f(b)),0);
const best = (arr,f) => arr.reduce((a,b) => !a || f(b)>f(a) ? b:a,null);
const round = x => Number(x.toPrecision(5));
const uniq = arr => [...new Set(arr)];
const frac = x => x-Math.floor(x);
const width = pair => pair[1]-pair[0];
const lerp = (a,b,x) => a.map((t,i)=>t+(b[i]-t)*x);
const add = (a,b,x) => a.map((t,i)=>t+b[i]*x);

function random(seed) {
  let s = seed|0;
  return () => {
    s = (s + 0x6D2B79F5)|0;
    let x = Math.imul(s ^ s>>>15, 1|s);
    x ^= x + Math.imul(x ^ x>>>7, 61|x);
    return ((x ^ x>>>14)>>>0)/4294967296;
  };
}
function seedFor(s,label) {
  for (const ch of label) s = Math.imul(s ^ ch.charCodeAt(0),16777619);
  return s;
}

// Web rails are sampled only once. Each strip contributes two triangles.
function rail(c,t) {
  const s = c.len*t;
  const e = c.els.find(e => s <= e.s0+e.L) || c.els.at(-1);
  return lerp(e.p,e.q,clamp((s-e.s0)/e.L));
}
function triangle(a,b,c) {
  const [x,y,z] = b.map((v,i)=>v-a[i]), [u,v,w] = c.map((v,i)=>v-a[i]);
  return .5*Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u);
}
function sheet({a,b,w}) {
  const point = t => {
    const p = rail(a,t);
    if (b) return [p,rail(b,t)];
    if (w.to==='host') return [p, add(a.els[0].p,a.host.F.slice(0,3),t*w.reach*a.len)];
    const e = a.els[Math.min(a.els.length-1, Math.floor(t*a.els.length))], r = w.around*PI/180;
    return [p,add(add(p,e.F.slice(6),w.reach*a.len*Math.cos(r)),e.F.slice(3,6),w.reach*a.len*Math.sin(r))];
  };
  let [p,q]=point(w.from), area=0;
  for(let i=1;i<=5;i++) {
    const [r,s]=point(w.from+(w.upto-w.from)*i/5);
    area+=triangle(p,q,r)+triangle(q,s,r);
    p=r; q=s;
  }
  return area;
}

// ---- Analyse the mature body. No species, module or bud names are interpreted.
function analyse(d) {
  if (!d?.els?.length || d.els.length>256 || d.panels.length>512 || d.orgs.length>2048)
    throw Error('Expected a mature v3 body within the anatomy limits.');
  if (d.notes?.length) throw Error(d.notes.join(' '));
  const organs = type => d.orgs.filter(v=>v.type===type && v.o.eff>0);
  const brain = organs('brain')[0];
  if (!brain || !['skinx','lung','gill'].some(t=>organs(t).length))
    throw Error('Learning needs a functioning brain and respiratory organ.');
  const axis=d.chains[0], L=axis.len;
  const muscles=new Map();
  for (const m of d.G.ins) if (m.kind==='mus' && !m.off) {
    const key=m.args[0];
    if (!muscles.has(key)) muscles.set(key,[]);
    muscles.get(key).push(m);
  }
  const parts=d.els.map(e=>{
    const {tis:t,flex,swing}=e.S, ms=muscles.get(e.mod)||[];
    const w=mean(e.w,x=>x), h=mean(e.h,x=>x);
    if (![e.L,w,h,...e.w,...e.h].every(x=>Number.isFinite(x)&&x>0) ||
        ![...e.p,...e.q,width(flex),width(swing)].every(Number.isFinite))
      throw Error('Invalid shape or joint limits on '+e.mod);
    const section=PI*mean(e.w.map((x,i)=>x*e.h[i]),x=>x);
    const volume=section*e.L, hard=clamp(t.bone+t.shell);
    const kg=volume*(1000+550*hard-130*clamp(t.fat)-260*clamp(t.cavity));
    const active=ms.filter(m=>width(e.S[m.args[1]]||[0,0])>0);
    const drive=ms.length?clamp(sum(active,m=>m.share??.45),0,1):.73;
    const muscle=clamp(t.muscle)*drive;
    const arc=clamp(Math.max(width(flex),width(swing))/90);
    const twitch=active.length?clamp(mean(active,m=>m.twitch??.5)):.5;
    const spring=mean(active,m=>clamp(m.tendon??.2));
    const support=clamp(hard*2+clamp(t.turgor)*.55+.14);
    const fibre=active.length?mean(active,m=>clamp(m.length??.5)):.5;
    const motor=muscle*arc*(.75+.5*twitch)*(.78+.44*fibre);
    return {e,kg,w,h,hard,section,arc,motor,muscle,spring,twitch,support,
      area:2*e.L*Math.max(w,h), flat:Math.max(w/h,h/w)};
  });
  const bulk=sum(parts,p=>p.kg);
  const core=axis.els.map(e=>parts[e.id]);
  const belly=Math.min(...core.map(p=>Math.min(p.e.p[2],p.e.q[2])-p.h));
  const radius=peak(core,p=>Math.max(p.w,p.h));
  const com=parts.reduce((a,p)=>add(a,lerp(p.e.p,p.e.q,.5),p.kg/bulk),[0,0,0]);
  const branches=d.chains.slice(1).map(c=>{
    const ps=c.els.map(e=>parts[e.id]), first=ps[0], tip=ps.at(-1);
    const base=first.e.p, end=tip.e.q, len=c.len;
    const strength=first.section*first.muscle*first.support*135000*clamp(.04+3.7*first.w/len,.06,.65);
    const motor=mean(ps,p=>p.motor);
    const range=mean(ps,p=>p.arc);
    const side=c.side==='left'?-1:c.side==='right'?1:Math.sign(base[1]);
    const low=Math.min(...ps.map(p=>Math.min(p.e.q[2],p.e.p[2])-Math.min(p.w,p.h)*.6));
    const reach=belly-low+.22*len*range;
    const lateral=Math.abs(end[1]-base[1]);
    const blade=sum(ps,p=>p.flat>=2.8?p.area*clamp((p.flat-2.8)/3.8):0);
    return {c,id:c.id,ps,first,tip,base,end,len,side,low,reach,strength,motor,range,lateral,
      kg:sum(ps,p=>p.kg), blade, web:0, area:sum(ps,p=>p.area), children:[]};
  });
  const byId=[null,...branches];
  for(const b of branches) byId[b.c.host.ch.id]?.children.push(b);
  let kg=bulk;
  for(const panel of d.panels) {
    const area=sheet(panel), w=panel.w;
    const useful=area*(1-.42*clamp(w.slack))*(1-.6*clamp(w.perm??0));
    kg+=area*(.018+.55*clamp(w.thick));
    for(const c of panel.b?[panel.a,panel.b]:[panel.a]) {
      let b=byId[c.id];
      while(b.c.host.ch.id) b=byId[b.c.host.ch.id];
      b.web+=useful/(panel.b?2:1);
    }
  }
  if(!Number.isFinite(kg) || kg<=0 || !Number.isFinite(L)) throw Error('Invalid body mass or length.');
  const main=branches.filter(b=>b.c.host.ch===axis);
  const pincers=main.filter(b=>{
    const digits=b.children.filter(x=>x.len>.18*b.len && x.len<1.2*b.len && x.first.hard>.12 && x.first.w>.32*b.first.w && x.c.host===b.tip.e);
    return b.motor>.025 && digits.length===2 && digits.some(a=>a.motor>.02 && digits.some(y=>y!==a && y.side*a.side<0));
  });
  // A shared stalk can carry several independent legs. A trailing, thin
  // tail below the chest should not hide the legs from the contact test.
  const chest=Math.min(...core.filter(p=>p.w>.54*peak(core,v=>v.w)).map(p=>Math.min(p.e.p[2],p.e.q[2])-p.h));
  const candidates=main.flatMap(b=>{
    const long=b.children.filter(a=>a.len>b.len*1.4 && a.len>.14*L);
    return long.length>=2?long:[b];
  });
  for(const b of candidates) {
    const toe=peak(b.children,a=>clamp(b.low-a.low,0,b.len*.33));
    b.reach+=toe+.8*(chest-belly);
  }
  const legs=candidates.filter(b=>b.reach>0 && b.end[2]<b.base[2]-.035*b.len &&
    b.len>L*.055 && b.motor>.02 && b.strength>.013*kg*g && !pincers.includes(b));
  const wings=main.filter(b=>b.lateral>.075*L && (b.web+b.blade)>.003*L*L);
  const paddles=main.filter(b=>b.motor>.015 && b.len>.085*L && b.lateral>.04*L && !pincers.includes(b));
  const lift=sum(wings,b=>b.web+b.blade);
  const balance=lift?1-Math.abs(sum(wings,b=>b.side*(b.web+b.blade)))/lift:0;
  const span=peak(wings,b=>Math.abs(b.end[1]))*2;
  const support=sum(legs,b=>b.strength)/(kg*g);
  const axisPower=mean(core.slice(1),p=>p.motor);
  const muscle=sum(parts,p=>p.kg*p.muscle)/kg;
  const mobility=sum(parts,p=>p.kg*p.motor)/kg;
  const shell=sum(parts,p=>p.kg*clamp(p.e.S.tis.shell))/kg;
  const sense=peak(d.orgs,x=>['eye','chemo','touch','ear','vibro','electro'].includes(x.type)?
    clamp(x.o.eff)*(.5+.5*clamp(x.o.spec.acuity??.4)):0);
  const heart=peak(organs('heart'),x=>x.o.eff*(.6+.4*clamp(x.o.spec.rate??.5)));
  const gills=!!organs('gill').length, lungs=!!organs('lung').length, skin=!!organs('skinx').length;
  const breath=lungs||(skin && (shell>.05 || mean(parts,p=>p.hard)>.18));
  const scale=clamp(kg**.23,.14,5), speed=Math.sqrt(g*L);
  const active=parts[brain.e.id], protection=clamp(brain.o.depth*.33+active.hard*.52+shell);
  const precision=clamp(.32+.31*brain.o.eff+.48*sense);
  const endurance=clamp(.25+.55*heart+.2*mean(parts,p=>1-p.twitch));
  return {d,organs,axis,L,kg,core,parts,branches,main,legs,pincers,wings,paddles,lift,span,balance,
    com,radius,support,axisPower,muscle,mobility,shell,sense,precision,endurance,breath,skin,lungs,gills,
    scale,speed,protection,brain,byId};
}

// ---- Accelerated trials -----------------------------------------------------
// All search variables are normalized. Rate and excursion drive work, offset
// coordinates neighbours and duty controls contact time, camber or wind-up.
// Three increasingly difficult conditions are shared by all candidates.
function gaitTrial(B,mode) {
  const legs=B.legs, count=legs.length, L=B.L;
  const sideways=mode==='sidestep', depth=mean(legs,b=>b.base[2]-b.low);
  const stride=mean(legs,b=>b.len*b.range*(sideways?.28+.86*b.lateral/b.len:.52+.59*(b.base[2]-b.low)/b.len));
  const freq=clamp(.59*Math.sqrt(g/Math.max(depth,.12*L))*(.65+mean(legs,b=>b.first.twitch)),.35,9);
  const spring=mean(legs,b=>b.first.spring);
  const rows=uniq(legs.map(b=>b.c.host.id)).sort((a,b)=>a-b);
  const feet=legs.map(b=>({
    row:rows.indexOf(b.c.host.id),side:b.side,jitter:.026*Math.sin(legs.indexOf(b)*11+1), x:(b.end[0]-B.com[0])/L,y:(b.end[1]-B.com[1])/L,
    // Approximate the portion of ground reaction carried by the skeleton.
    capacity:Math.min(1.7,b.strength*8/(B.kg*g))*clamp(b.reach/(.13*b.len)),
  }));
  return ([rate,amp,lag,duty],test)=>{
    const hz=freq*(.29+1.04*rate), stance=.33+.48*duty, slope=test*.065;
    const step=stride*(.24+1.33*amp)*clamp(1.42-.72*stance);
    const target=step*hz, traction=[.94,.8,.6][test];
    const inertia=target*target/(g*L);
    let v=0,x=0,slip=0,stability=0,fall=0;
    const dt=1/(hz*12);
    for(let i=0;i<36;i++){
      let load=0,dx=0,dy=0;
      for(let j=0;j<count;j++){
        const f=feet[j], t=frac(i/12-f.row*lag-(f.side<0?.5:0)+test*f.jitter);
        if(t>=stance) continue;
        const w=f.capacity*(.69+.31*Math.sin(PI*t/stance))*(test===2 && j===0?.52:1);
        const sweep=(t/stance-.5)*step/L;
        dx+=w*(f.x+(sideways?0:sweep));dy+=w*(f.y+(sideways?sweep:0));load+=w;
      }
      const error=load?Math.hypot(dx,dy)/load:1;
      const supported=clamp(load/(1+.24*inertia));
      const stable=supported/(1+error*(1.18+.6*test)/(1+inertia));
      stability+=stable;
      fall=load<.08?fall+dt:Math.max(0,fall-dt*1.5);
      if(fall>Math.sqrt(2*depth/g)*1.3) return null;
      const limit=g*traction*Math.min(load,1.7);
      const demand=(target-v)*hz*2.4;
      const drive=clamp(demand,-limit,limit);
      slip+=Math.abs(demand-drive)/(g+Math.abs(demand));
      v=Math.max(0,v+dt*(drive-g*slope*.4-v*.22));
      if(i>=12) x+=v*dt;
    }
    stability=clamp(stability/36-.22*slip/36+.065*Math.min(1,inertia));
    const speed=x*hz*.5;
    if(stability<.21 || speed<.034*B.speed) return null;
    const work=.32+hz*(.085+(.2+amp**2)*(rate**2*2.4+.17))*(1-.23*spring)+slip*.055;
    return {speed,work,stability,hz,noise:clamp((.11+.62*rate+.23*amp)*(1.2-.55*stance)),stance};
  };
}

function fluidTrial(B,mode) {
  const paddle=mode==='paddle', land=mode==='slither', L=B.L;
  const ns=B.core.length, reach=paddle?mean(B.paddles,b=>b.len):L;
  const motor=paddle?mean(B.paddles,b=>b.motor):B.axisPower;
  const wetArea=paddle?sum(B.paddles,b=>b.area+b.web):2*B.radius*L+sum(B.main,b=>b.web*.32);
  const frontal=PI*B.radius**2+.095*sum(B.main,b=>b.area);
  const freq=clamp(.58*Math.sqrt(g/reach),.35,7);
  const slender=clamp(L/(11*B.radius),.18,1.65);
  return ([rate,amp,lag,duty],test)=>{
    const hz=freq*(.36+.95*rate), amplitude=.22+.77*amp;
    const phase=.48+lag*1.35, wave=Math.sin(PI*phase/2);
    const transfer=paddle?(.7+.3*Math.cos(TAU*lag))*(.68+.32*Math.sin(PI*duty)):
      wave*clamp((ns-1)/4)*(.61+.39*Math.sin(PI*duty));
    const stroke=hz*reach*amplitude*(paddle?1.37:.86);
    const areaRatio=wetArea/Math.max(1e-9,frontal);
    const thrust=land?g*motor*amplitude*transfer*slender*1.65:
      Math.min(290*motor*wetArea*stroke**2/B.kg,6*g*motor/Math.max(.21,stroke));
    const drag=land?g*(.026+.011*test):120*frontal/B.kg;
    let v=0, x=0;
    const dt=1/(hz*10), loss=.09*test;
    // Semi-implicit drag prevents tiny animals exploding at a long time step.
    for(let i=0;i<30;i++){
      const ripple=.76+.24*Math.sin(TAU*i/10+phase);
      const force=thrust*ripple*(1-loss)*(land?1:transfer);
      const u=land?Math.max(0,v+dt*(force-drag)):(v+dt*force)/(1+dt*drag*(v+dt*force*.5));
      v=Math.min(u,stroke*(land?.43:.88)*transfer*(paddle?1:slender));
      if(i>=10)x+=v*dt;
    }
    const speed=Math.max(0,x*hz/2-.018*test*B.speed);
    const stability=clamp(.54+.42*transfer-.13*rate*amp-loss+.1*B.precision);
    if(speed<.026*B.speed || stability<.42 || (!land && areaRatio<.38))return null;
    const work=.34+hz*(.1+.89*amplitude**2*(.25+rate**2*2.3))*(land?1.3:1);
    return {speed,work,stability,hz,noise:clamp(.08+rate*amp*.7),phase};
  };
}

function airTrial(B,powered) {
  const loading=B.kg*g/B.lift, aspect=clamp(B.span**2/B.lift,.2,12);
  const motor=mean(B.wings,b=>b.first.motor), arc=mean(B.wings,b=>b.first.arc);
  const drive=clamp((motor+B.muscle*.4)*4);
  return ([rate,amp,lag,duty],test)=>{
    const camber=.5+.88*duty, speed=(.74+rate*.79)*Math.sqrt(loading/.69);
    const hz=powered?clamp(6.2/Math.sqrt(B.span),1,42)*(.45+.65*rate):.74;
    const area=(.68+.32*amp)*B.balance*(1-.07*test);
    const coherence=.75+.25*Math.cos(TAU*lag);
    const lift=.612*speed**2*area*camber/loading;
    const beat=powered?((B.span*hz*amp*arc)**2*.68*drive*coherence/loading):0;
    const glideRatio=clamp(1.9*Math.sqrt(aspect)*area/(.71+.24*camber**2),.38,10);
    const available=drive*B.endurance*11.5*amp*coherence*arc/Math.sqrt(loading);
    const sink=speed/glideRatio+Math.max(0,1-lift)*speed;
    const stability=clamp(B.balance*(.95-.12*test-.2*Math.abs(lift+beat-1.2))+.05*coherence);
    // One-dimensional vertical force balance and energy budget, evaluated
    // analytically at trim. A flap has to supply its own induced and drag power.
    if(stability<.48 || lift+beat<.84 || loading>135 || !B.breath) return null;
    if(powered && (available<.78 || beat<.075 || motor<.02 || lift+beat<1.02))return null;
    if(!powered && sink>6.2)return null;
    const work=powered?1.1+hz*.49*amp**2+.64*rate**2:.18+.21*amp+.19*rate**2;
    return {speed,work,stability,hz,noise:powered?.33+.58*amp:.05+.08*rate,
      descent:powered?0:sink,ratio:powered?0:speed/sink,reserve:powered?available:0};
  };
}

// Simulate a single turn against a close target, a retreating target and an
// armoured target. Defensive trials instead intercept strikes at three times.
function battleTrial(B,p) {
  const attack=p.kind==='attack', mass=clamp(B.kg**.16,.36,3.4);
  return ([rate,amp,lag,duty],test)=>{
    const effort=.22+.78*amp, wind=.1+.32*duty, snap=.08+.23*(1-rate);
    const impact=wind+snap, recovery=(.14+.3*effort+.1*rate)*(1.28-.44*B.endurance);
    const duration=impact+recovery, control=clamp(.5+.44*B.precision+.1*lag-.17*rate**2);
    const work=(.32+effort**2*1.62+.83*rate**2+.23*wind)*(p.cost??1);
    const stance=clamp(.48+.47*control-.14*effort*rate+.09*B.protection-.07*test);
    if(attack) {
      const sweep=p.reach*(.51+.43*effort+.16*duty), extension=(.1+.26*lag)*B.L;
      const reach=sweep+extension;
      const away=[0,.4,.15][test], targetDistance=p.reach*(.6+.11*test)+B.L*(.06+away*impact);
      const miss=Math.max(0,targetDistance-reach)/B.L;
      const leadError=Math.abs(away*impact-.24*lag);
      const accuracy=clamp(control-.24*leadError-.9*miss-.04*test-.09*effort+.09*duty,.03,.99);
      const velocity=Math.min((sweep*.37+extension)/snap,B.speed*3)*(.64+.65*effort);
      const penetration=clamp((p.pierce||0)*(.32+.63*effort+.21*rate));
      const armour=[.07,.12,.62][test];
      const energy=mass*(.35+effort)*(.5+.51*velocity/B.speed+.26*duty);
      const damage=p.damage*energy*(1-armour*(1-penetration));
      const restraint=clamp((p.hold||0)*effort*(.66+.38*duty)*stance);
      return {accuracy,reach,damage,penetration,restraint,velocity,work,stability:stance,duration,impact,recovery};
    }
    const hitTime=[.26,.47,.63][test], angle=[0,.45,-.22][test];
    const timing=clamp(1-Math.max(0,impact-.13-hitTime)*2.3-Math.max(0,hitTime-impact-recovery)*2);
    const coverage=clamp(p.cover*(.52+.61*effort)*(.75+.26*control)*
      (1-.22*Math.abs(angle-(lag-.5)))*timing);
    const evasion=clamp((p.evade||0)*effort*(.49+.55*rate)*timing*control);
    const reduction=clamp(coverage*(.85+.15*B.protection),0,.94);
    return {reduction,evasion,stability:stance,work,duration,impact,recovery,
      protected:clamp(reduction+evasion*(1-reduction))};
  };
}

// Search a bounded population for multiple objectives. A candidate is only
// admitted if all three trials succeed. The archive is retained across rounds.
function optimise(proposal, settings, counter) {
  const rng=random(seedFor(settings.seed,proposal.mode)), results=[];
  const travel=proposal.kind==='traversal', attack=proposal.kind==='attack';
  const key=proposal.mode;
  const scores=travel?[
    r=>r.speed*(.48+.52*r.stability),
    r=>r.speed*r.stability/r.work,
    r=>r.speed**.36*r.stability/(.09+r.noise)**1.4
  ]:attack?[
    r=>(r.damage+16*r.restraint)*r.accuracy*r.stability/(.65+r.duration+.12*r.work)
  ]:[r=>r.protected*r.stability/(.67+.095*r.work+.22*r.duration)];
  let metrics;
  function evaluate(x,inherited=false) {
    const trials=[];
    counter.candidates++;
    for(let test=0;test<3;test++) {
      counter.trials++;
      const m=proposal.trial(x,test);
      if(!m)return;
      trials.push(m);
    }
    const [r,b,c]=trials;
    metrics??=Object.keys(r);
    for(const k of metrics) {
      const low=k==='stability'||k==='reserve'||k==='ratio';
      r[k]=low?Math.min(r[k],b[k],c[k]):k==='descent'?Math.max(r[k],b[k],c[k]):(r[k]+b[k]+c[k])/3;
      if(!Number.isFinite(r[k]))throw Error('Non-finite trial result for '+key);
    }
    r.x=x;r.inherited=inherited;results.push(r);
  }
  for(const m of settings.parents.filter(m=>m.animation?.mode===key).slice(0,3)){
    const x=m.animation.control;
    if(Array.isArray(x) && x.length===4 && x.every(t=>Number.isFinite(t)&&t>=0&&t<=1)){
      evaluate(x.slice(),true);counter.inherited++;
    }
  }
  for(const x of [[.43,.68,.5,.71],[.94,.94,.5,.38],[.21,.43,.33,.9],[.67,.93,.02,.6]])evaluate(x);
  for(let j=0;j<settings.population;j++)evaluate(Array.from({length:4},rng));
  const initial=results.length?Math.max(...results.map(scores[0])):0;
  for(let round=0;round<settings.rounds;round++) {
    const elite=scores.map(score=>best(results,score));
    for(let j=0;j<settings.population;j++){
      const ancestor=elite[j%elite.length], radius=.32*Math.pow(.59,round);
      const x=ancestor && j%7!==6?ancestor.x.map(k=>clamp(k+radius*(rng()+rng()-1))):Array.from({length:4},rng);
      evaluate(x,ancestor?.inherited && j%7!==6);
    }
  }
  const winners=results.length?scores.map(score=>best(results,score)):[];
  counter.inheritedWinners+=Number(winners.some(w=>w.inherited));
  counter.refined+=+(winners.length>0 && scores[0](winners[0])>initial+1e-7);
  return {winners,accepted:results.length,improvement:winners.length?round(scores[0](winners[0])-initial):0};
}

// ---- Propose actions and retain a compact catalogue -------------------------
const ids = branches => branches.map(b=>b.id);
const media = list => Object.fromEntries(['land','water','air'].map(k=>[k,list.includes(k)]));
function locomotion(B,rejected) {
  const list=[];
  const add=(pass,mode,medium,limbs,trial,reason)=>{
    if(!pass) { rejected.push({mode,reason});return; }
    list.push({mode,kind:'traversal',medium,chains:ids(limbs),trial});
  };
  const step=B.breath && B.legs.length>=2 && B.support>.095;
  add(step,'stride','land',B.legs,gaitTrial(B,'stride'),'Insufficient weight-bearing contacts or air exchange.');
  if(step && mean(B.legs,b=>b.lateral/b.len)>.39)
    add(true,'sidestep','land',B.legs,gaitTrial(B,'sidestep'));
  const long=B.core.length>=3 && B.axisPower>.032 && B.L/B.radius>4.5;
  if(!step) add(long && B.breath && B.L/B.radius>7 && B.kg/B.L**2<55 && (B.lungs || B.parts.some(p=>p.support>.6)),
    'slither','land',[],fluidTrial(B,'slither'),'No supported travelling wave on land.');
  const aquatic=B.gills || B.skin || (B.lungs && ((B.L/B.radius>8 && B.legs.length<2) || B.paddles.some(b=>b.web>0 || b.blade>0)));
  add(long && aquatic,'undulate','water',[],fluidTrial(B,'undulate'),'Insufficient axial propulsion in water.');
  const paddling=B.paddles.length>=2 && (B.gills || B.skin ||
    sum(B.paddles,b=>b.web+b.blade+.4*b.area)>.085*B.L**2);
  add(paddling,'paddle','water',B.paddles,fluidTrial(B,'paddle'),'Too little usable paddle area.');
  const lift=B.breath && B.lift>0 && B.span>.18*B.L && B.balance>.44 && B.wings.some(b=>b.side!==0);
  const reason='No balanced lifting surfaces with air exchange.';
  add(lift,'glide','air',B.wings,lift?airTrial(B,false):null,reason);
  add(lift,'fly','air',B.wings,lift?airTrial(B,true):null,reason);
  return list;
}

// Follow actual expressed organ connections, including multi-stage reservoirs.
// A broken or dormant route cannot fire. Search each organ ID at most once.
function delivery(B,source) {
  const seen=new Set(), queue=[[source]];
  const live=new Map(B.d.orgs.filter(x=>x.o.eff>0).map(x=>[x.o.id,x]));
  for(let i=0;i<queue.length;i++) {
    const path=queue[i], end=path.at(-1);
    if(end.type==='port') return path;
    for(const id of end.o.feeds) {
      const next=live.get(id);
      if(!seen.has(id) && next && ['sac','duct','port'].includes(next.type)){
        queue.push([...path,next]);seen.add(id);
      }
    }
  }
  return null;
}

function combat(B,travel,rejected) {
  const list=new Map(), L=B.L;
  const env=uniq(travel.map(m=>m.medium));
  if(!env.length)env.push(B.gills || (B.skin && !B.lungs)?'water':'land');
  const canFly=travel.some(m=>m.id==='fly' || m.id==='burst-flight');
  if(!canFly && env.includes('air')) env.splice(env.indexOf('air'),1);
  if(!env.length)env.push(B.gills?'water':'land');
  const add=p=>{
    const e=p.only?env.filter(x=>p.only.includes(x)):env.slice();
    if(!e.length || list.has(p.mode))return;
    p.environment=e;p.chains??=[];p.organs??=[];p.kind??='attack';
    p.trial=battleTrial(B,p);
    list.set(p.mode,p);
  };
  const force=clamp(Math.sqrt(B.mobility/.17),0,1.6);
  const mouth=best(B.organs('mouth'),x=>x.o.eff*(.4+(x.o.spec.tooth??0)+x.o.vol));
  if(mouth && B.muscle>.005) {
    const o=mouth.o, tooth=clamp(o.spec.tooth??0), gape=clamp(o.spec.gape??.3);
    const head=mouth.e.ch.id, jaws=B.main.filter(b=>b.c.host===mouth.e && b.end[0]<-.015*L);
    add({name:tooth>.25?'Bite':'Nip',mode:'bite',chains:uniq([head,...ids(jaws)]),organs:[o.id],
      damage:(2+10*tooth+4*gape)*o.eff*(.5+.6*force),pierce:tooth,hold:gape*tooth*.55,
      reach:L*(.085+.2*gape)+peak(jaws,b=>b.len)+(head?B.byId[head].len:0),cost:.69});
  }
  if(force>.22 && (B.legs.length || B.axisPower>.055 || B.paddles.length))
    add({name:'Body Slam',mode:'slam',chains:ids(B.legs),reach:L*.45,
      damage:(4+4.5*B.protection)*force,pierce:.06,cost:1.4});
  const pincer=best(B.pincers,b=>b.kg*b.motor);
  if(pincer) {
    const claws=pincer.children.filter(c=>c.len>.18*pincer.len && c.first.hard>.12);
    const digits=ids(claws), grip={chains:[pincer.id,...digits],reach:pincer.len+peak(claws,c=>c.len)};
    add({...grip,name:'Crush',mode:'crush',damage:9+12*pincer.first.hard,pierce:.46,hold:.36});
    add({...grip,name:'Clamp',mode:'clamp',damage:3,pierce:.12,hold:1.2,cost:.88});
  }else {
    const arms=B.main.filter(b=>b.ps.length>=5 && b.first.w>.08*b.len/Math.sqrt(b.ps.length) && b.range>.51 && b.len>.52*L && b.motor>.09 && b.first.hard<.3 && !B.legs.includes(b));
    if(arms.length>=2)add({name:'Entangle',mode:'bind',chains:ids(arms),reach:peak(arms,b=>b.len)*.72,
      damage:3.6,hold:1.12,pierce:0});
  }
  const spike=best(B.main.filter(b=>b.len>L*.13 && b.tip.hard>.38 &&
    b.tip.e.w.at(-1)<.42*b.first.w && b.end[0]<.08*L && b.c.host.k<.4*B.core.length &&
    !B.pincers.includes(b) && !B.legs.includes(b)),b=>b.len*b.tip.hard);
  if(spike && force>.15)add({name:'Gore',mode:'gore',chains:[spike.id],damage:7+6*spike.tip.hard,pierce:.95,reach:spike.len});
  if(B.core.length>=8 && B.axisPower>.085 && B.core.slice(-3).every(p=>p.w<B.radius*.68) && B.core.at(-1).w<.7*B.radius)
    add({name:'Tail Lash',mode:'lash',chains:[0],reach:L*.61,damage:6.5*force,pierce:.15,cost:1.16});
  const zap=best(B.organs('zap'),x=>x.o.vol*x.o.eff*(x.o.spec.power??0));
  if(zap && zap.o.spec.power>0 && zap.o.vol>0) add({name:'Shock',mode:'shock',chains:[zap.e.ch.id],
    organs:[zap.o.id],damage:12*zap.o.spec.power*zap.o.eff,pierce:.78,reach:L*(.28+zap.o.vol),
    effect:'stun',cost:1.55,only:['land','water']});
  const labels={ink:'Ink Cloud',silk:'Silk Snare',glue:'Glue Spit',venom:'Venom Strike',acid:'Acid Spray'};
  for(const src of uniq(B.organs('gland').map(x=>x.o.id))) {
    const source=B.organs('gland').find(x=>x.o.id===src);
    const path=delivery(B,source), spec=source.o.spec, type=spec.stuff;
    if(!path || !Object.hasOwn(labels,type) || !(spec.potency>0) || !(spec.rate>0)) {
      rejected.push({mode:'secretion',reason:'No active delivery route or usable secretion for '+src+'.'});continue;
    }
    const port=path.at(-1), range=clamp(port.o.spec.throw??0), potency=clamp(spec.potency)*source.o.eff;
    const p={name:labels[type],mode:type,chains:uniq(path.map(x=>x.e.ch.id)),organs:path.map(x=>x.o.id),
      effect:type,cost:1.25,recharge:Math.ceil(1/spec.rate),potency};
    if(type==='ink')add({...p,kind:'defense',cover:.46,evade:.98,only:['water']});
    else if(type==='venom' && !range)add({...p,kind:'defense',name:'Toxic Skin',cover:.48,evade:.22});
    else add({...p,reach:L*(.17+2.2*range)+(port.e.ch.id?port.e.ch.len*.52:0),
      damage:['silk','glue'].includes(type)?1.4:6+10*potency,pierce:.65,
      hold:['silk','glue'].includes(type)?1.35*potency:0});
  }
  if(B.muscle>.01)add({name:'Brace',kind:'defense',mode:'brace',chains:ids(B.legs),cover:.37+.4*B.protection+.21*force,cost:.56});
  if(travel.length && force>.22)add({name:'Dodge',kind:'defense',mode:'dodge',chains:ids(B.legs.length?B.legs:B.paddles),
    cover:.08,evade:.8+.41*force,cost:1.06});
  if(B.shell>.095 || B.pincers.length)
    add({name:'Shell Guard',mode:'guard',kind:'defense',chains:ids(B.pincers),cover:.75+.49*B.shell,cost:1.08});
  if(B.core.length>=6 && B.axisPower>.11 && B.L/B.radius>7 && B.legs.length<2 && B.kg/L**2<50)
    add({name:'Coil',mode:'coil',kind:'defense',chains:[0],cover:.64+.22*force,cost:.81});
  return [...list.values()];
}

function makeMove(B,p,r,id,name) {
  const traversal=p.kind==='traversal', mode=p.mode;
  const duration=traversal?1/r.hz:r.duration;
  const animation={mode,control:r.x.map(round),chains:p.chains,loop:traversal,
    durationS:round(duration),impactS:round(r.impact??0)};
  const base={id,name,kind:p.kind,environment:media(p.environment??[p.medium]),
    energy:round(r.work*B.scale),energyUnit:traversal?'perSecond':'perUse',
    stability:round(r.stability),requires:{chains:p.chains,organs:p.organs??[]},animation};
  if(traversal) {
    const m={...base,medium:p.medium,speedMps:round(r.speed),energyPerM:round(base.energy/r.speed),
      noise:round(r.noise),direction:mode==='sidestep'?'sideways':'forward',
      surfaceOnly:p.medium==='water' && !B.gills && !B.skin,
      maxDurationS:id==='burst-flight'?round(2.4*r.reserve):null};
    if(p.medium==='air'){
      m.needsHeight=mode==='glide';m.sinkMps=round(r.descent);m.glideRatio=mode==='glide'?round(r.ratio):null;
    }
    return m;
  }
  const m={...base,windupS:round(r.impact),recoveryS:round(r.recovery),cooldownTurns:p.recharge??0};
  if(p.effect) m.effect={type:p.effect,potency:round(p.potency??1)};
  if(p.kind==='attack') Object.assign(m,{reachM:round(r.reach),speedMps:round(r.velocity),accuracy:round(r.accuracy),
    damage:round(r.damage),penetration:round(r.penetration),restraint:round(r.restraint)});
  else Object.assign(m,{damageReduction:round(r.reduction),evasion:round(r.evasion),durationTurns:1});
  return m;
}
function select(B,p,winners) {
  const [fast,eco,quiet]=winners, mode=p.mode;
  if(p.kind!=='traversal')return [makeMove(B,p,fast,mode,p.name)];
  if(mode==='stride'){
    const walk=makeMove(B,p,eco,'walk','Walk'), list=[walk];
    if(fast.speed>1.21*eco.speed && fast.work/fast.speed>1.03*eco.work/eco.speed)
      list.push(makeMove(B,p,fast,'sprint','Sprint'));
    if(quiet.noise<.81*eco.noise && quiet.speed<.85*eco.speed && quiet.speed>.18*eco.speed)
      list.push(makeMove(B,p,quiet,'creep','Creep'));
    return list;
  }
  if(mode==='fly')return [fast.reserve>=1.1?makeMove(B,p,fast,'fly','Fly'):
    makeMove(B,p,fast,'burst-flight','Burst Flight')];
  if(mode==='glide') {
    const m=best(winners,r=>r.ratio*r.stability);
    return [m.ratio<1.55?makeMove(B,p,m,'slow-fall','Slow Fall'):makeMove(B,p,m,mode,'Glide')];
  }
  const name={slither:'Slither',undulate:'Undulate',paddle:'Paddle',sidestep:'Sidestep'}[mode];
  return [makeMove(B,p,eco,mode,name)];
}
function filterSimilar(list) {
  // Reject near-equivalent or dominated swims. Direction, stealth, effects and
  // flight from a height are distinct tactical options even at the same speed.
  return list.filter(a=>a.medium!=='water'||!list.some(b=>b!==a && b.medium==='water' &&
    b.speedMps>=a.speedMps && b.energyPerM<=a.energyPerM && b.noise<=a.noise+.08 &&
    b.stability>=a.stability-.05 && (b.speedMps>a.speedMps||b.id<a.id)));
}

export function learn(input,{seed=41,population=16,rounds=3,parents=[]}={}) {
  if(!Number.isInteger(seed) || !Number.isInteger(population) || population<4 || population>128 ||
    !Number.isInteger(rounds) || rounds<0 || rounds>12 || !Array.isArray(parents))
    throw Error('Use an integer seed, population 4–128, rounds 0–12 and an array of parent moves.');
  const B=analyse(typeof input==='string'?develop(input):input);
  const rejected=[],report=[], stats={candidates:0,trials:0,refined:0,inherited:0,inheritedWinners:0};
  function run(proposals){
    return proposals.flatMap(p=>{
      const {winners,accepted,improvement}=optimise(p,{seed,population,rounds,parents},stats);
      report.push({mode:p.mode,accepted,improvement});
      if(!winners.length) {
        const reason=({glide:'Too much weight or sink for the available lifting area.',
          fly:'Flapping could not sustain lift and power under gusts.',
          stride:'Footing or propulsion failed on disturbed terrain.',
          sidestep:'Insufficient stable sideways traction.'})[p.mode]??'Insufficient propulsion or stability under disturbance.';
        rejected.push({mode:p.mode,reason});return [];
      }
      return select(B,p,winners);
    });
  }
  const travel=filterSimilar(run(locomotion(B,rejected)));
  const battle=run(combat(B,travel,rejected));
  return {version:1,genome:B.d.G.name,seed,anatomy:{segments:B.parts.length,massKg:round(B.kg),lengthM:round(B.L),
    contacts:B.legs.length,liftAreaM2:round(B.lift),wingLoading:B.lift?round(B.kg*g/B.lift):null,
    brainSegment:B.brain.e.id,brainProtection:round(B.protection)},
    moves:[...travel,...battle],rejected,stats,report};
}

// Runtime check for the selected medium, resources and known disabling injuries.
// Segment IDs are stable only within the same mature anatomy.
export function canUse(move,{medium,energy=Infinity,seconds=1,heightM=0,submerged=false,
  disabledChains=[],disabledOrgans=[],cooldown=0}={}) {
  return move.environment[medium]===true && cooldown<=0 && seconds>=0 &&
    energy>=move.energy*(move.energyUnit==='perSecond'?seconds:1) &&
    !(move.surfaceOnly && submerged) && (!move.needsHeight || heightM>=seconds*move.sinkMps) &&
    (move.maxDurationS==null || seconds<=move.maxDurationS) &&
    !move.requires.chains.some(x=>disabledChains.includes(x)) &&
    !move.requires.organs.some(x=>disabledOrgans.includes(x));
}
