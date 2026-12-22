import {createSceneMotion} from './contacts.mjs?v=1'
import * as T from '../three.module.min.js'

const PI=Math.PI, TAU=PI*2
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b))
const frac=x=>x-Math.floor(x)
const uniq=arr=>[...new Set(arr)]

// ---- Playback ---------------------------------------------------------------
// Compile once per selected move. sample(t) overwrites one reusable pose.
// Root distances are fractions of axial length, rotations are radians. Joint
// channels are degrees in development order. No trial frames are replayed.
export function createPlayer(body,move) {
  const bones=body.els??body.elements, a=move.animation, active=new Set(a.chains);
  const [rate,amp,lag,duty]=a.control, mode=a.mode, duration=a.durationS;
  const n=body.chains[0].els?.length??body.chains[0].es.length;
  const hostByChain=body.chains.map(c=>(c.els??c.es)[0]?.ch.host?.id);
  const hosts=uniq(a.chains.map(i=>hostByChain[i])).sort((x,y)=>x-y);
  const rank=new Map(hosts.map((v,i)=>[v,i]));
  const joints=bones.map(e=>{
    const c=e.ch, side=c.side==='left'?-1:c.side==='right'?1:0;
    return {k:e.k,chain:c.id,side,row:rank.get(c.host?.id)??-1,
      active:active.has(c.id),count:c.els.length,flex:e.S.flex,swing:e.S.swing};
  });
  const pose={flex:new Float32Array(bones.length),swing:new Float32Array(bones.length),
    forward:0,up:0,side:0,pitch:0,yaw:0,roll:0,pulse:0};
  const ease=x=>{const t=clamp(x);return t*t*(3-2*t)};
  return function sample(seconds){
    const t=Math.max(0,seconds)/duration, u=a.loop?frac(t):clamp(t);
    const phase=TAU*u, beat=Math.sin(phase), power=.29+.71*amp;
    const walking=mode==='stride'||mode==='sidestep', water=mode==='paddle'||mode==='undulate';
    const wave=mode==='slither'||mode==='undulate', air=mode==='fly'||mode==='glide';
    const holding=move.kind==='defense'||mode==='clamp'||mode==='bind';
    const impact=a.impactS/duration, wind=impact*.65;
    const start=ease(u/Math.max(.001,wind)), release=ease((u-wind)/Math.max(.001,impact-wind));
    const hold=impact+(1-impact)*(holding?.51:.06);
    const back=ease((u-hold)/Math.max(.001,1-hold));
    const cock=start*(1-release), hit=release*(1-back)*power, guard=start*(1-back)*power;
    pose.forward=pose.up=pose.side=pose.pitch=pose.yaw=pose.roll=pose.pulse=0;
    if(walking){
      pose.up=(.009+.023*rate)*power*(1-Math.cos(phase*2))-(move.id==='creep'?.05:0);
      pose.roll=.042*beat*power;pose.pitch=.022*power*Math.sin(phase*2);
      if(mode==='sidestep')pose.side=.047*beat;
    } else if(wave){
      pose.yaw=.15*beat*power;pose.side=.036*Math.cos(phase)*power;
      if(water)pose.up=.027*beat;
    } else if(air){
      pose.pitch=mode==='fly'?.035*beat:-.13+.018*beat;
      pose.up=(mode==='fly'?.038:.026)*beat;pose.roll=.08*Math.cos(phase);
    } else if(water){
      pose.forward=.036*beat;pose.up=.024*Math.cos(phase);pose.pitch=.05*beat;
    } else {
      pose.pulse=hit;
      switch(mode) {
        case 'brace':pose.up=-.085*guard;pose.pitch=-.09*guard;break;
        case 'guard':pose.up=-.048*guard;pose.pitch=.13*guard;pose.yaw=.18*guard;break;
        case 'dodge':pose.side=.24*guard;pose.forward=-.13*guard;pose.roll=-.27*guard;pose.yaw=.24*guard;break;
        case 'coil':pose.roll=.13*guard;pose.up=-.028*guard;pose.yaw=-.55*guard;break;
        case 'lash':pose.yaw=.4*cock-.85*hit;pose.roll=.17*hit;break;
        case 'shock':pose.up=.045*hit;pose.roll=.12*Math.sin(phase*7)*hit;break;
        case 'slam':pose.forward=-.105*cock+.21*hit;pose.up=.08*cock-.04*hit;pose.pitch=.16*cock-.22*hit;break;
        case 'ink':case 'silk':case 'acid':case 'glue':
          pose.forward=.055*cock-.13*hit;pose.pitch=.19*hit-.1*cock;break;
        case 'crush':case 'clamp':case 'bind':
          pose.forward=.086*hit-.055*cock;pose.yaw=.13*(cock-hit);break;
        default:pose.forward=.155*hit-.063*cock;pose.pitch=.17*cock-.14*hit;break;
      }
    }
    for(let i=0;i<joints.length;i++){
      const j=joints[i], k=j.k, sign=j.side||1, root=j.chain===0, pos=k/Math.max(1,n-1);
      let f=0,s=0;
      if(root){
        if(k && wave) {
          const z=phase-TAU*(.48+lag*1.35)*pos, gain=power*Math.min(25,140/n);
          s=gain*Math.sin(z);f=(water?.63:.19)*gain*Math.cos(z);
        }else if(k && walking){
          f=10/n*power*Math.cos(2*phase+pos*2);s=14/n*beat*power*Math.cos(pos*PI);
        }else if(k && air) {
          f=11/n*Math.sin(phase-pos*4);s=6/n*beat;
        }else if(k && water)f=12/n*beat;
        else if(k && !a.loop){
          f=(k===1?1:-1/n)*(.7*cock-hit)*16;
          if(mode==='coil'){s=guard*Math.min(33,230/n);f=4*guard}
          if(mode==='lash'){s=Math.min(33,240/n)*pos*(hit-cock);f=8*hit*pos}
          if(mode==='shock')s=hit*Math.sin(phase*8-k)*9;
          if(mode==='guard'||mode==='brace')f=guard*(k===1?11:-11/n);
          if(mode==='dodge')s=guard*32/n*Math.cos(PI*pos);
        }
      } else if(j.active && walking) {
        const step=frac(u-j.row*lag-(j.side<0?.5:0));
        const stance=.33+.48*duty;
        const stride=step<stance?2*step/stance-1:1-2*ease((step-stance)/(1-stance));
        const lift=step<stance?0:Math.sin(PI*(step-stance)/(1-stance));
        s=sign*power*((mode==='sidestep'?12:31)*stride)/(1+k*.83);
        f=power*((k%2===0?-1:1)*lift*(k?35:19)+
          (mode==='sidestep'?stride*sign*21:stride*6))/(1+.28*k);
      } else if(j.active && air){
        const flap=mode==='fly'?Math.sin(phase-.55*k-lag*j.row)*power:0;
        s=sign*(mode==='fly'?7:3)*Math.cos(phase);
        f=(flap*41-6+3*beat)/(1+k);
      } else if(j.active && water){
        const z=phase-(j.side<0?lag*TAU:0)-.49*k-j.row*.37;
        s=sign*30*power*Math.sin(z)/(1+.28*k);f=20*power*Math.cos(z)/(1+.28*k);
      } else if(!a.loop && j.active){
        const gain=1/(1+.36*k);
        switch(mode) {
          case 'crush':case 'clamp':
            if(j.chain===a.chains[0]) {s=sign*(26*cock-23*hit)*gain;f=-15*hit*gain}
            else {s=(16*cock-51*hit)*gain;f=(-15*cock+29*hit)*gain}
            break;
          case 'bind': f=(23*hit-10*cock)*gain;s=sign*18*hit*gain;break;
          case 'brace':f=(k%2===0?-1:1)*23*guard*gain;s=sign*9*guard;break;
          case 'guard':f=-36*guard*gain;s=-sign*38*guard*gain;break;
          case 'dodge':f=sign*26*guard*gain;s=13*guard;break;
          case 'bite':f=(j.chain===a.chains.at(-1)?1:-1)*(36*cock-12*hit)*gain;break;
          default:f=(24*cock-31*hit)*gain;s=sign*17*(hit-cock)*gain;
        }
      } else if(k===0) {
        f=a.loop?2.8*Math.sin(phase+j.chain*.5):5*(cock-hit);
      }
      pose.flex[i]=clamp(f,...j.flex);pose.swing[i]=clamp(s,...j.swing);
    }
    return pose;
  };
}

// Root displacement stays in the creature's local frame. The surrounding
// stage remains available for the user's camera orbit and framing.
export function previewMotion(model, grown, move, options) {
  const sample=createPlayer(grown,move);
  const scene=createSceneMotion(model,grown,move,options);
  const obj=model.pivot, root=obj.children[0];
  const a=move.animation;
  function pose(progress,bonesOnly=false) {
    const p=sample(progress*a.durationS);
    scene.prepare(p,progress);
    model.animate(p,0,0,bonesOnly,scene.place);
    if(!bonesOnly)scene.settle();
    return p;
  }
  if(scene.state.medium==='air'){
    for(let i=0;i<=16;i++){pose(i/16,true);scene.measureAir()}
  }
  // Include a few transient poses and the contact instant in the camera fit.
  // Update just the skeleton here. Deform the mesh once at the playhead.
  function fit(stage,aspect,heightFraction=.785) {
    const view=new T.Box3(), point=new T.Vector3(), delta=new T.Vector3(), matrix=new T.Matrix4();
    stage.position.set(0,0,0);
    const times=a.loop?[0,.125,.25,.375,.5,.625,.75,.875]:
      [0,a.impactS/a.durationS*.65,a.impactS/a.durationS,.7,.87];
    for(const t of times){
      pose(t,true);
      root.updateWorldMatrix(true,false);
      for(const e of grown.elements){
        matrix.multiplyMatrices(root.matrixWorld,e.bone);
        const M=matrix.elements;
        const dx=(axis,i)=>M[i]*axis.x+M[4+i]*axis.y+M[8+i]*axis.z;
        const extent=i=>Math.hypot(e.W*dx(e.z,i),e.H*dx(e.y,i));
        delta.set(extent(0),extent(1),0);
        for(const pos of [e.p,e.end]){
          point.copy(pos).applyMatrix4(matrix);
          view.expandByPoint(point.add(delta));
          view.expandByPoint(point.addScaledVector(delta,-2));
        }
      }
    }
    // Frame both the animal and its floor projection. Keep the texture
    // completely outside the framing bounds, irrespective of travel distance.
    if(scene.state.medium!=='water'){
      const ground=scene.state.ground
      for(const e of grown.elements){
        point.copy(e.end).add(root.position).multiplyScalar(obj.scale.x)
        point.y=ground-.075
        view.expandByPoint(point.applyMatrix4(stage.matrixWorld))
      }
    }
    const box=view.getSize(new T.Vector3());
    stage.position.copy(view.getCenter(new T.Vector3())).negate();
    stage.position.z=0;
    return Math.min(1.68*aspect/box.x,2*heightFraction/box.y,2.55);
  }
  return {pose,fit,scene:scene.state};
}

// The moving organ supplies the projected origin for secretions.
export function paintEffect(canvas, grown, model, move, pulse, zoom) {
  const ctx=canvas.getContext('2d');
  const w=canvas.width, h=canvas.height;
  ctx.clearRect(0,0,w,h);
  if(!move?.effect || pulse<.02)return;
  const id=move.requires.organs.at(-1);
  const host=grown.organs.find(x=>x.o.id===id);

  const point=host?host.pos.clone().applyMatrix4(host.e.bone):new T.Vector3();
  const origin=point.applyMatrix4(model.pivot.children[0].matrixWorld);
  const x=w*.5+origin.x*h*zoom*.5, y=h*.5-origin.y*h*zoom*.5;
  ctx.save();
  ctx.strokeStyle=ctx.fillStyle=({venom:'#62953e',shock:'#28afce',acid:'#94b42b',ink:'#232543',glue:'#bd823a',silk:'#688c88'})[move.id];
  ctx.globalAlpha=pulse*.7;
  for(let i=0;i<12;i++){
    const z=i*2.4, r=(.035+.015*i)*h*pulse;
    ctx.beginPath();
    if(move.id==='shock'){
      ctx.moveTo(w/2,h/2);
      for(let j=1;j<8;j++)ctx.lineTo(w/2+h*(j*.052*Math.cos(z)+.025*Math.cos(j*4)),h/2+h*(j*.04*Math.sin(z)+.033*Math.sin(j*3)));
      ctx.lineWidth=1.7;ctx.stroke();
    }else{
      ctx.arc(x+r*Math.cos(z),y+r*.64*Math.sin(z),h*(move.id==='ink'?.09:.009)*pulse,0,TAU);ctx.fill();
    }
  }
  ctx.restore();
}
