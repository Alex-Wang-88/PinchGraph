import {forceSimulation,forceLink,forceManyBody,forceCenter,forceX,forceY,forceZ} from '../vendor/d3-force-3d.js';
import {handControls} from './hand-controls.js';

const tau=2*Math.PI;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

// D3 mutates link endpoints. Preserve the original graph for the node inspector.
export function layout(graph) {
  const nodes=graph.nodes.map((n,i)=>{
    const z=1-(2*i+1)/graph.nodes.length, r=95*Math.sqrt(1-z*z), a=i*2.39996;
    return {...n,x:r*Math.cos(a),y:r*Math.sin(a),z:z*95,
      degree:0};
  });
  const links=graph.edges.map(e=>({source:e.from,target:e.to,predicate:e.predicate,conflict:graph.conflicts?.includes(e.id)}));
  const simulation=forceSimulation(nodes,3).stop()
    .force('links',forceLink(links).id(n=>n.key).distance(115).strength(.7))
    .force('charge',forceManyBody().strength(-290))
    .force('center',forceCenter())
    .force('x',forceX().strength(.025)).force('y',forceY().strength(.065)).force('z',forceZ().strength(.055));
  simulation.tick(nodes.length>120?40:85);
  for(const e of links){e.source.degree++;e.target.degree++;}
  // Choose a starting view with separated nodes and visible link lengths.
  let score=-Infinity,home={yaw:-.35,pitch:.21,zoom:1};
  const sample=nodes.slice(0,70);
  const extent=Math.max(1,...nodes.map(n=>Math.hypot(n.x,n.y,n.z)));
  for(let i=0;i<112;i++){
    const yaw=i*2.4,pitch=Math.asin((i+.5)/56-1);
    const points=sample.map(n=>{
      const z=n.z*Math.cos(yaw)-n.x*Math.sin(yaw);
      const scale=3.8/(3.8*extent-z*Math.cos(pitch)-n.y*Math.sin(pitch));
      return [(n.x*Math.cos(yaw)+n.z*Math.sin(yaw))*scale*390,
        (n.y*Math.cos(pitch)-z*Math.sin(pitch))*scale*160];
    });
    let quality=0;
    for(let j=0;j<points.length;j++){
      const [x,y]=points[j];
      for(let k=0;k<j;k++){
        const dx=x-points[k][0],dy=y-points[k][1];
        const d=Math.hypot(dx,dy);
        quality+=Math.log(1+d)-Math.max(0,38-d)*.55;
      }
    }
    if(quality>score){score=quality;home={yaw,pitch,zoom:1};}
  }
  return {nodes,links,home,extent};
}

export function mountSpace(root,scene,selected,select) {
  const canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d');
  if(!ctx){root.hidden=true;return;}
  const {nodes,links}=scene;
  let center,flight,focused=false;
  const near=new Set();
  function focus(key,move=true){
    center=nodes.find(n=>n.key===key);
    near.clear();
    for(const e of links){
      if(e.source===center)near.add(e.target);
      if(e.target===center)near.add(e.source);
    }
    if(move){
      // Fit the immediate neighbourhood in the current orientation. Keep
      // distant branches out of the framing calculation.
      const destination={x:center.x,y:center.y,z:center.z};
      const safeX=Math.max(.32,.5-48/(width||canvas.clientWidth||1));
      const safeY=Math.max(.32,.5-34/(height||canvas.clientHeight||1));
      let fit=1.55;
      for(const n of near){
        const p=project(n,destination,target);
        if(p.x)fit=Math.min(fit,safeX/Math.abs(p.x));
        if(p.y)fit=Math.min(fit,safeY/Math.abs(p.y));
      }
      focused=true;
      fly(destination,Math.max(.6,fit));
    }
    request();
  }
  let colors;
  function theme(){
    const style=getComputedStyle(root);
    const token=name=>style.getPropertyValue('--'+name).trim();
    colors={paper:style.backgroundColor,ink:style.color,secondary:token('text-2'),
      muted:token('muted'),accent:token('accent'),danger:token('danger')};
    request();
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const view=scene.view??={...scene.home};
  const {extent}=scene;
  let width,height,raf,drag,hover,spinning=false,previous=0,visible=true;
  const target={...view};
  const themeWatch=new MutationObserver(theme);
  themeWatch.observe(document.documentElement,{attributes:true,attributeFilter:['class','style','data-theme']});
  const origin={x:0,y:0,z:0},pivot={...origin};
  theme();focus(selected,false);
  function fly(to,zoom){
    hover=null;canvas.title='';canvas.style.cursor='grab';
    flight={start:performance.now(),from:{...pivot},to,zoom:view.zoom,frameZoom:true};
    target.zoom=zoom;
    request();
  }
  // Translate in world space before applying yaw, pitch and perspective.
  // This keeps the pivot under the centre pixel at every zoom and aspect ratio.
  function project(node,origin,camera){
    const x=(node.x-origin.x)/extent,y=(node.y-origin.y)/extent,z=(node.z-origin.z)/extent;
    const a=Math.cos(camera.yaw),b=Math.sin(camera.yaw),c=Math.cos(camera.pitch),d=Math.sin(camera.pitch);
    const u=x*a+z*b,v=z*a-x*b,depth=v*c+y*d;
    const scale=3.8/(3.8-depth);
    return {x:u*.38*scale,y:(y*c-v*d)*.387*scale,scale};
  }
  function circle(x,y,r,paint){
    ctx.fillStyle=paint;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
  }
  const occupied=[],metrics=new Map();
  function caption(text,x,y,color,bold=false) {
    const limit=width<500?9:16;
    const chars=Array.from(text);
    const title=chars.length>limit?chars.slice(0,limit-1).join('')+'…':text;
    ctx.font=(bold?'500 13px':'12px')+' "Microsoft YaHei",sans-serif';
    const key=bold+title;
    if(!metrics.has(key))metrics.set(key,ctx.measureText(title).width+10);
    const w=metrics.get(key),h=bold?21:18;
    x=clamp(x,w/2+3,width-w/2-3);y=clamp(y,h/2+2,height-h/2-3);
    if(occupied.some(b=>Math.abs(b.x-x)<(b.w+w)/2+3&&Math.abs(b.y-y)<(b.h+h)/2+2))return false;
    occupied.push({x,y,w,h});
    ctx.fillStyle=colors.paper;
    ctx.fillRect(x-w/2,y-h/2,w,h);
    ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(title,x,y+1);
    return true;
  }
  function render(now) {
    raf=0;
    if(!root.isConnected||!visible||!width||!height)return;
    const dt=Math.min(now-previous,40);previous=now;
    if(spinning&&!drag&&!hover&&!flight)target.yaw+=dt*.00022;
    const ease=reduced.matches||drag?1:1-Math.exp(-dt/68);
    let moving=false;
    if(flight){
      const t=reduced.matches?1:clamp((now-flight.start)/420,0,1);
      const k=t*t*(3-2*t);
      for(const axis of ['x','y','z'])pivot[axis]=flight.from[axis]+(flight.to[axis]-flight.from[axis])*k;
      if(flight.frameZoom)view.zoom=flight.zoom+(target.zoom-flight.zoom)*k;
      if(t===1){Object.assign(pivot,flight.to);flight=null;}
      else moving=true;
    }
    for(const axis of ['yaw','pitch','zoom']){
      if(axis==='zoom'&&flight?.frameZoom)continue;
      const diff=target[axis]-view[axis];
      if(Math.abs(diff)<.0005||ease===1)view[axis]=target[axis];
      else {view[axis]+=ease*diff;moving=true;}
    }
    ctx.clearRect(0,0,width,height);
    const zoom=Math.sqrt(view.zoom);
    for(const n of nodes){
      const p=project(n,pivot,view);
      n.screen={x:width*(.5+p.x*view.zoom),y:height*(.5+p.y*view.zoom),scale:p.scale};
      n.radius=clamp((n===center?11:n===hover?10:nodes.length>50?4:nodes.length>18?6:8)*zoom*n.screen.scale,3,30);
    }
    const labels=[];
    for(const e of links){
      const a=e.source.screen,b=e.target.screen;
      const active=e.source===(hover||center)||e.target===(hover||center);
      const showLabel=active||(!focused&&links.length<=8);
      const color=e.conflict?colors.danger:active?colors.accent:colors.muted;
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
      if(len<1){
        if(e.source===e.target){
          ctx.strokeStyle=color;ctx.beginPath();ctx.arc(a.x+16,a.y-16,21,0,tau);ctx.stroke();
          if(showLabel)labels.push([e.predicate,a.x+32,a.y-43,color]);
        }
        continue;
      }
      const bend=Math.min(22,len*.10),mx=(a.x+b.x)/2-dy/len*bend,my=(a.y+b.y)/2+dx/len*bend;
      ctx.lineWidth=active?1.6:1;ctx.strokeStyle=color;
      ctx.globalAlpha=active ? .85 : focused&&!e.conflict ? .23 : .48;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(mx,my,b.x,b.y);ctx.stroke();
      ctx.globalAlpha=focused&&!active&&!e.conflict ? .4 : 1;
      const t=.68,x=a.x*(1-t)**2+2*t*(1-t)*mx+b.x*t*t,y=a.y*(1-t)**2+2*t*(1-t)*my+b.y*t*t;
      ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2((my-a.y)*(1-t)+(b.y-my)*t,(mx-a.x)*(1-t)+(b.x-mx)*t));
      ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(5,0);ctx.lineTo(-4,3.5);ctx.lineTo(-4,-3.5);ctx.fill();ctx.restore();
      ctx.globalAlpha=1;
      if(showLabel)labels.push([e.predicate,(a.x+2*mx+b.x)/4,(a.y+2*my+b.y)/4,active?color:colors.secondary,dx,dy]);
    }
    occupied.length=0;
    const sorted=nodes.slice().sort((a,b)=>Number(a===center)-Number(b===center)||a.screen.scale-b.screen.scale);
    for(const n of sorted){
      const {x,y}=n.screen,r=n.radius,focus=n===center||n===hover;
      const c=focus||near.has(n)?colors.accent:colors.secondary;
      circle(x,y,r+1.5,colors.paper);
      ctx.globalAlpha=focus ? 1 : focused&&!near.has(n) ? .34 : clamp(n.screen.scale*.72,.46,.92);
      circle(x,y,r,c);
      ctx.globalAlpha=1;
      if(focus){
        ctx.strokeStyle=c;ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(x,y,r+4,0,tau);ctx.stroke();
      }
      occupied.push({x,y,w:2*r,h:2*r});
    }
    const hit=[];
    const shortlist=new Set([center,hover,...[...near].slice(0,24),...sorted.reverse().slice(0,18)]);
    for(const n of shortlist){
      if(!n||focused&&n!==center&&n!==hover&&!near.has(n))continue;
      const {x,y}=n.screen;
      if(x<0||x>width||y<0||y>height)continue;
      const text=n.name+(n.identifier?' · '+n.identifier:'');
      for(const sign of [n.side||1,-(n.side||1)]){
        if(caption(text,x,y+sign*(n.radius+16),n===center?colors.accent:colors.ink,true)){
          n.side=sign;
          hit.push({...occupied.at(-1),n});break;
        }
      }
    }
    for(const [text,x,y,color,dx=0,dy=0] of labels){
      if(x<0||x>width||y<0||y>height)continue;
      for(const fraction of [0,-.13,.13,-.22,.22]){
        if(caption(text,x+dx*fraction,y+dy*fraction,color))break;
      }
    }
    targets=hit;
    if(moving||(spinning&&!hover&&!drag))request();
  }
  let targets=[];
  function request(){if(!raf&&visible)raf=requestAnimationFrame(render);}
  const resize=new ResizeObserver(()=>{
    width=canvas.clientWidth;height=canvas.clientHeight;
    const scale=Math.min(devicePixelRatio,2);
    canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
    ctx.setTransform(scale,0,0,scale,0,0);request();
  });
  resize.observe(canvas);
  const visibility=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible)request();});
  visibility.observe(canvas);
  function pick(e){
    const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
    const label=targets.find(t=>Math.abs(t.x-x)<t.w/2&&Math.abs(t.y-y)<t.h/2);
    if(label)return label.n;
    let hit,best=Infinity;
    for(const n of nodes){
      if(!n.screen)continue;
      const d=Math.hypot(n.screen.x-x,n.screen.y-y);
      if(n===center&&d<=n.radius)return n;
      if(d<Math.max(n.radius+6,e.pointerType==='touch'?20:0)&&d<best){hit=n;best=d;}
    }
    return hit;
  }
  function rotate(dx,dy){
    target.yaw+=dx;target.pitch=clamp(target.pitch+dy,-1.55,1.55);request();
  }
  function zoom(factor){
    if(flight?.frameZoom){flight.frameZoom=false;target.zoom=view.zoom;}
    target.zoom=clamp(target.zoom*factor,.45,3);request();
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    target.yaw=view.yaw;target.pitch=view.pitch;canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,moved:false,node:pick(e)};hover=null;
  };
  canvas.onpointermove=e=>{
    if(!e.isPrimary)return;
    if(drag){
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved&&Math.hypot(dx,dy)<4)return;
      drag={x:e.clientX,y:e.clientY,moved:true};rotate(dx*.008,-dy*.008);
    }else{
      const n=pick(e);
      if(n!==hover){hover=n;canvas.style.cursor=n?'pointer':'grab';canvas.title=n?[n.name,n.type].filter(Boolean).join(' · '):'';request();}
    }
  };
  canvas.onpointerup=e=>{
    if(!e.isPrimary)return;
    const n=drag&&!drag.moved&&drag.node;
    drag=null;request();
    if(n===center)focus(n.key);
    else if(n)select(n.key);
  };
  canvas.onpointercancel=()=>{drag=null;request();};
  canvas.onpointerleave=()=>{hover=null;request();};
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0013));},{passive:false});
  const spin=root.querySelector('[data-orbit]');
  const disposeHands=handControls(root,{
    readView:()=>({zoom:target.zoom,dragging:!!drag}),
    rotate:(dx,dy)=>{if(!drag)rotate(dx,dy);},
    zoom:factor=>{if(!drag)zoom(factor);},
    pauseSpin:()=>{if(spinning)spin.click();spin.disabled=true;},
  });
  spin.onclick=()=>{spinning=!spinning;spin.setAttribute('aria-pressed',String(spinning));spin.textContent=spinning?'暂停旋转':'自动旋转';request();};
  root.querySelector('[data-in]').onclick=()=>zoom(1.2);
  root.querySelector('[data-out]').onclick=()=>zoom(1/1.2);
  function reset(){
    focused=false;
    const turn=Math.round((view.yaw-scene.home.yaw)/tau);
    Object.assign(target,scene.home,{yaw:scene.home.yaw+turn*tau});
    fly(origin,scene.home.zoom);
  }
  root.querySelector('[data-reset]').onclick=reset;
  canvas.onkeydown=e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();reset();return;}
    const commands={ArrowLeft:()=>rotate(-.15,0),ArrowRight:()=>rotate(.15,0),ArrowUp:()=>rotate(0,.15),ArrowDown:()=>rotate(0,-.15),'+':()=>zoom(1.2),'-':()=>zoom(1/1.2)};
    if(Object.hasOwn(commands,e.key)){e.preventDefault();commands[e.key]();}
  };
  return {focus,dispose(){disposeHands();visible=false;themeWatch.disconnect();resize.disconnect();visibility.disconnect();cancelAnimationFrame(raf);}};
}
