import assert from 'node:assert/strict';

import {gestureMotion} from '../public/pages/hand-controls.js';

const motion=gestureMotion();
const palm=(gap=1,x=.5,scale=.15,open=true)=>{
  const p=Array.from({length:21},()=>({x,y:.65-scale}));
  p[0].y=.65;
  p[5].x-=scale*.375;p[17].x+=scale*.375;
  for(const i of [8,12,16,20])p[i].y=.65-scale*(open?1.8:.7);
  p[4]={x:x+gap*scale*.75,y:p[8].y};
  return p;
};
let time=0;
const frame=(...hands)=>motion(hands,time+=50);
assert.deepEqual(frame(palm()),{mode:'rotate'});
assert.equal(frame(palm(1.01,.501)).dx,undefined);
assert.ok(frame(palm(1,.44)).dx>0);
assert.equal(frame(palm(1,.44,.2)).factor,undefined);
const pinch=frame(palm(.2,.49));
assert.ok(pinch.factor<1&&pinch.dx===undefined);
for(let i=0;i<8;i++)frame(palm(.2));
assert.deepEqual(frame(palm(.2)),{mode:'zoom'});
assert.ok(frame(palm(1)).factor>1);
for(let i=0;i<12;i++)frame(palm());
assert.ok(frame(palm(1,.6)).dx<0);
assert.equal(frame(palm(.1,.6,.15,false)).mode,'idle');
assert.equal(frame(palm(.12)).factor,undefined);
assert.equal(frame().mode,'idle');
assert.equal(frame(palm(.1)).factor,undefined);
assert.ok(frame(palm(.9)).factor>1);
time+=500;
assert.equal(frame(palm(.1)).factor,undefined);
console.log('PASS one-hand pinch, release, scale invariance, jitter, rotation lock and reacquisition');

// Inputs here exercise relative motion, including reordered detector results.
function session(){
  const sample=gestureMotion();
  let t=0;
  return (...hands)=>{
    const trace={};
    const result=sample(hands,t+=50,4/3,trace);
    assert.ok(!(result.factor&&result.dx!==undefined),'only one intent per frame');
    return {...result,...trace};
  };
}
const grab=openness=>{
  const p=palm();
  for(const i of [8,12,16,20])p[i].y=.65-.15*(.7+1.1*openness);
  p[4].x=.5+.1125*openness;p[4].y=p[8].y;
  return p;
};
const grabFrame=session();
grabFrame(grab(1));
const closing=grabFrame(grab(.67));
assert.ok(closing.factor<1&&closing.id==='grip'&&closing.scores.pinch>=1);
grabFrame(grab(.45));
assert.ok(grabFrame(grab(.85)).factor>1);
const brake=session();
brake(grab(0));
assert.equal(brake(grab(0)).mode,'idle');
assert.equal(brake(grab(1)).factor,undefined);

const pair=session();
pair(palm());
assert.equal(pair(palm(1,.35),palm(1,.65)).factor,undefined);
const spread=pair(palm(1,.72),palm(1,.28));
assert.equal(spread.id,'pair');
assert.ok(spread.factor>1);
assert.equal(pair(palm(1,.28),palm(1,.72)).dx,undefined);
assert.ok(pair(palm(1,.35),palm(1,.65)).factor<1);
assert.equal(pair(palm(1,.65)).dx,undefined);
const bystander=session();
bystander(palm(1,.2),palm(1,.7));
assert.equal(bystander(palm(1,.2),palm(1,.78)).id,'palm');

const pointer=offset=>{
  const p=grab(0);
  p[8]={x:.5+offset,y:.5,z:-.13};
  return p;
};
const aim=session();
aim(pointer(0));
const directed=aim(pointer(-.035));
assert.ok(directed.id==='point'&&directed.dx>0);
const folded=session();
const openPoint=pointer(0);
openPoint[4]={x:.6,y:.5};
folded(openPoint);
const pinchPoint=pointer(0);
pinchPoint[4]={x:.525,y:.5};
assert.equal(folded(pinchPoint).id,'pinch');
const side=x=>palm(1,x).map(p=>({...p,x:x+(p.x-x)*.18}));
const wave=session();
wave(side(.4));
assert.equal(wave(side(.48)).id,'side');
const twist=angle=>palm().map(p=>{
  const x=(p.x-.5)*4/3,y=p.y-.53;
  return {x:.5+(x*Math.cos(angle)-y*Math.sin(angle))*.75,y:.53+x*Math.sin(angle)+y*Math.cos(angle)};
});
const wrist=session();
wrist(twist(0));
assert.equal(wrist(twist(.32)).id,'wrist');
const flip=session();
flip(palm());
const turned=palm();
turned[5].z=.038;turned[17].z=-.038;
assert.equal(flip(turned).id,'wrist');
const wrap=session();
wrap(twist(Math.PI-.01));
assert.equal(wrap(twist(-Math.PI+.01)).dx,undefined);
const flick=session();
flick(palm());
flick(palm(1,.43));
const tail=Array.from({length:12},()=>flick(palm(1,.43)));
assert.ok(tail.some(m=>m.inertia));
assert.equal(tail.at(-1).dx,undefined);
assert.equal(flick().mode,'idle');
assert.equal(flick([{x:NaN}]).mode,'idle');
console.log('PASS grip arbitration, dual hands, pointing, edge-on palm, wrist, inertia and braking');

// A rigid turn shortens the projected pinch even though neither finger bends.
const swivel=session();
for(const angle of [0,.12,.26,.48,.67,.92,1.2,1.45,1.18,.88,.56,.32,.12,0]){
  const pose=palm(1).map(p=>({...p,x:.5+(p.x-.5)*Math.cos(angle),z:(p.x-.5)*Math.sin(angle)}));
  assert.equal(swivel(pose).factor,undefined,'turning the palm must not zoom');
}
const waveOpen=session();
for(const gap of [1.25,1.15,.96,.86,.74,.82,1.01,1.24]){
  assert.equal(waveOpen(palm(gap,.4+gap*.1)).factor,undefined,'open-hand sweep must not pinch');
}
const recover=session();
recover(palm(1,.45));
assert.equal(recover(palm(1,.45),palm(1,.47,.13)).hands.length,1);
assert.ok(recover().recovering);
assert.equal(recover(palm(1,.7)).factor,undefined);
assert.equal(recover(palm(.43,.7)).factor,undefined,'guard a transient fingertip jump after loss');
const cycle=session();
let ratio=1;
for(const gap of [1,...Array(12).fill(.1),...Array(12).fill(1)]){
  const {factor=1}=cycle(palm(gap));
  assert.ok(Math.abs(Math.log(factor))<=.241);
  ratio*=factor;
}
assert.ok(Math.abs(ratio-1)<.075,'fast pinch and release should return near the initial scale');
const delayed=session();
let magnification=1;
for(let n=0;n<5;n++){
  for(const shift of [0,.01,.02,.03,...Array(24).fill(.035),.025,.015,.005,...Array(22).fill(0)]){
    const p=palm();
    p[4].x=.36;p[8].x=.5-shift;p[12].x=.565;
    magnification*=delayed(p).factor||1;
    if(shift===.025)assert.ok(magnification<.9,'index moving toward the thumb must zoom out');
  }
  assert.ok(Math.abs(magnification-1)<.08,'release must still work after an extended hold');
}
console.log('PASS turn rejection, occlusion recovery, duplicate suppression and bounded zoom');
