const palmIds=[0,5,9,13,17];
const fingers=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]];

function handPreview(root,readView){
  const panel=document.createElement('section');
  panel.className='ki-hand-preview';
  panel.innerHTML=`<div><strong>识别画面 · 镜像</strong><label><input type="checkbox">全部编号</label></div>
    <canvas aria-label="摄像头识别帧与手部关键点"></canvas>
    <b></b><div data-metrics></div>
    <small>黄点为当前跟踪点 · 青色十字为掌心<br>捏合、抓握或双手靠近缩小，张开放大</small>
    <details><summary>识别详情</summary>
      <div data-pose></div>
      <div class="ki-votes"></div>
      <svg viewBox="0 0 300 30" width="100%" aria-label="最近三秒的缩放与旋转强度" fill="none" stroke-width="1.7">
        <path stroke="currentColor" opacity=".25" d="M0 19H300"/>
        <polyline stroke="#119e92"/><polyline stroke="#9970db"/>
      </svg>
      <small>近 3 秒 · 青线缩放，紫线旋转</small><br>
      <small>1.0 为触发阈值，分数表示动作强度。<br>青线为轨迹，紫线为掌面法向，黄线为食指方向。</small>
    </details>`;
  const details=panel.querySelector('details'),pose=panel.querySelector('[data-pose]');
  const curves=details.querySelectorAll('polyline'),history=[];
  const rows=Object.entries(gestures).map(([id,name])=>{
    const row=document.createElement('div');
    row.innerHTML=`<span>${name}</span><meter min="0" max="3" value="0"></meter><output></output>`;
    panel.querySelector('.ki-votes').append(row);
    return {id,row,meter:row.querySelector('meter'),value:row.querySelector('output')};
  });
  let trails=[],lastUpdate=-Infinity;
  const canvas=panel.querySelector('canvas'),ctx=canvas.getContext('2d');
  const all=panel.querySelector('input'),state=panel.querySelector('b'),metrics=panel.querySelector('[data-metrics]');
  const toggle=document.createElement('button');
  toggle.type='button';
  toggle.textContent='隐藏画面';
  toggle.onclick=()=>{
    panel.hidden=!panel.hidden;
    toggle.textContent=panel.hidden?'显示画面':'隐藏画面';
    if(panel.hidden)ctx.clearRect(0,0,canvas.width,canvas.height);
  };
  root.querySelector('.ki-diagram').after(panel);
  root.querySelector('[data-hand]').after(toggle);
  function draw(frame,trace,m){
    if(panel.hidden)return;
    const w=frame.width,h=frame.height;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    ctx.save();ctx.translate(w,0);ctx.scale(-1,1);ctx.drawImage(frame,0,0);ctx.restore();
    const xy=p=>[(1-p.x)*w,p.y*h];
    const unit=Math.max(1,w/400);
    const yellow='#ffda53',cyan='#47ffed';
    function line(points,color){
      ctx.beginPath();
      points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));
      ctx.lineWidth=3*unit;ctx.strokeStyle='#00131bcc';ctx.stroke();
      ctx.lineWidth=1.5*unit;ctx.strokeStyle=color;ctx.stroke();
    }
    ctx.font='bold '+(12*unit)+'px sans-serif';
    ctx.lineJoin='round';
    const hand=trace.hands[trace.index];
    if(trails.length!==trace.hands.length||trace.reset)trails=trace.hands.map(()=>[]);
    const centers=trace.hands.map(h=>xy(h.center));
    if(centers.length===2){
      ctx.setLineDash([5*unit,4*unit]);
      line(centers,trace.id==='pair'?yellow:cyan);ctx.setLineDash([]);
    }
    for(const [index,current] of trace.hands.entries()){
      const {points,active,normal}=current;
      const [x,y]=centers[index],r=7*unit,color=active?cyan:'#ff866e';
      const trail=trails[index];
      trail.push([x,y]);if(trail.length>14)trail.shift();
      if(details.open){
        line(trail,cyan);
        line([[x,y],[x-normal[0]*h*.14,y+normal[1]*h*.14]],'#cc96ff');
      }
      for(const ids of fingers)line(ids.map(i=>xy(points[i])),active?'#fff':'#ff866e');
      const id=current===hand?trace.id:null;
      if(id==='point'||current.pointing){
        const [u,v]=xy(points[8]);
        line([xy(points[5]),[u-current.px*current.size*h*.65,v+current.py*current.size*h*.65]],yellow);
      }else if(centers.length===1||id==='pinch'){
        ctx.setLineDash([5*unit,4*unit]);
        line([xy(points[4]),xy(points[8])],color);
        ctx.setLineDash([]);
      }
      const ids=trace.id==='pair'||['palm','side','wrist'].includes(id)?palmIds:
        id==='grip'?[4,8,12,16,20]:current.pointing?[5,8]:[4,8];
      points.forEach((p,i)=>{
        const [x,y]=xy(p),key=ids.includes(i);
        ctx.beginPath();ctx.arc(x,y,(key?3.6:2.2)*unit,0,Math.PI*2);
        ctx.strokeStyle='#00131b';ctx.lineWidth=2*unit;ctx.stroke();
        ctx.fillStyle=key?yellow:'#fff';ctx.fill();
        if(all.checked||key&&(i===4||i===8)){
          const tx=Math.max(1,Math.min(w-15*unit,x+(i===4?-13:4)*unit)),ty=Math.max(13*unit,y-3*unit);
          ctx.lineWidth=2.8*unit;ctx.strokeText(i,tx,ty);ctx.fillText(i,tx,ty);
        }
      });
      line([[x-r,y],[x+r,y]],color);line([[x,y-r],[x,y+r]],color);
    }
    const {zoom,dragging}=readView();
    const label=dragging?'鼠标拖动中':trace.recovering?'跟踪中断，保持视角':trace.inertia?'惯性旋转':
      m.factor?(m.factor>1?'放大':'缩小'):m.dx!==undefined?'旋转':
      !hand?'未检测到手':m.mode==='idle'?'握拳暂停':'待命';
    state.textContent=[label,trace.id&&gestures[trace.id],trace.hands.length+' 只手',trace.fps+' FPS'].filter(Boolean).join(' · ');
    const pair=trace.id==='pair'||centers.length===2&&!trace.id;
    const distance=pair?span(trace.hands[0].center,trace.hands[1].center,w/h):hand?.gap;
    metrics.textContent=(pair?'掌距 ':'指距 ')+(hand?Math.round(distance*h)+' px':'—')+'  ·  图谱 '+Math.round(zoom*100)+'%';
    if(zoom===3||zoom===.45)metrics.textContent+=zoom===3?'（上限）':'（下限）';
    const now=performance.now();
    const scores=Object.entries(trace.scores);
    const peak=isZoom=>Math.max(0,...scores.map(([id,s])=>zoomIds.has(id)===isZoom?s:0));
    history.push([now,peak(true),peak(false)]);
    while(history[0][0]<now-3000)history.shift();
    if(details.open&&now-lastUpdate>=90){
      lastUpdate=now;
      curves.forEach((curve,i)=>curve.setAttribute('points',history.map(sample=>
        (300-(now-sample[0])/10).toFixed(1)+','+(28-9*Math.min(3,sample[i+1])).toFixed(1)).join(' ')));
      pose.textContent=hand?'展开度 '+Math.round(hand.grip*100)+'% · 腕角 '+Math.round(hand.roll*180/Math.PI)+'° · 相对指距 '+hand.aperture.toFixed(2):'等待手部入镜';
      for(const {id,row,meter,value} of rows){
        const score=trace.scores[id]||0;
        meter.value=score;value.textContent=score.toFixed(1);
        row.classList.toggle('ki-winner',trace.id===id);
      }
    }
  }
  return {draw,remove(){panel.remove();toggle.remove();}};
}

const gestures={
  pinch:'捏合',grip:'抓握',pair:'双手开合',palm:'张掌',point:'食指指向',side:'侧掌',wrist:'翻腕',
};
const bound=(x,min,max)=>Math.min(max,Math.max(min,x));
const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const span=(a,b,aspect)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
const zoomIds=new Set(['pinch','grip','pair']);
const gripGain=1.15,maxZoomStep=.24;
// A reversible log-zoom curve. Keep the useful wide-finger range responsive
// and soften the last part of a pinch where the two tips occlude each other.
const pinchScale=gap=>.42*Math.min(.7,gap)+1.16*bound(gap-.7,0,.58);

// MediaPipe depth is relative to each wrist, in image-width units.
// Only compare depth within the same hand, never across two wrists.
function features(points,aspect){
  if(points.length!==21||points.some(p=>![p.x,p.y,p.z??0].every(Number.isFinite)))return;
  const vector=(i,j)=>[(points[i].x-points[j].x)*aspect,points[i].y-points[j].y,
    ((points[i].z??0)-(points[j].z??0))*aspect];
  const length=(i,j)=>Math.hypot(...vector(i,j));
  const long=length(9,0),wide=length(5,17);
  const size=(long+wide)/2;
  if(size<.03||long<.015)return;
  const center=palmIds.reduce((v,i)=>({x:v.x+points[i].x/5,y:v.y+points[i].y/5}),{x:0,y:0});
  const [ax,ay,az]=vector(9,0),[bx,by,bz]=vector(5,17);
  const normal=[ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx];
  const norm=Math.hypot(...normal)||1;
  const side=Math.abs(normal[2])/norm<.48||Math.hypot(bx,by)<long*.4;
  const roll=Math.atan2(ax,-ay);
  const turn=Math.atan2(bz,Math.hypot(bx,by));
  const tips=[8,12,16,20];
  const extension=tips.map(i=>length(i,0)/size);
  const raised=tips.map((i,k)=>extension[k]>1.1&&length(i,0)>length(i-2,0)*1.13);
  const count=raised.filter(Boolean).length;
  // The median ignores one curling index finger during a pinch.
  const folded=extension.slice(1).filter(value=>value<1.38).length>=2;
  const sorted=extension.sort((a,b)=>a-b);
  const grip=bound(((sorted[1]+sorted[2])/2-.62)/1.25,0,1);
  const [ix,iy,iz]=vector(8,5);
  const pointing=folded&&!raised.slice(1).some(Boolean)&&(raised[0]||iz<-.58*size)&&length(8,5)>.52*size;
  const active=pointing||count>0||grip>.31;
  const gap=span(points[4],points[8],aspect);
  // Projected fingertip distance collapses when a straight palm turns sideways.
  // Use depth for control, keeping the 2D measurement for the preview ruler.
  const aperture=Math.min(1.8,length(4,8)/size);
  const indexSpread=length(8,12)/size;
  const [tx,ty]=vector(4,5);
  // An extended index can travel towards the thumb mostly in depth. Use
  // its separation from the middle finger to retain this part of the stroke.
  const opening=pinchScale(aperture)-.16*bound(indexSpread-.7,0,.75);
  return {points,center,active,size,grip,gap,side,pointing,roll,turn,tx:tx/size,ty:ty/size,pinchScale:opening,
    normal:normal.map(n=>n/norm),aperture,indexSpread,
    x:center.x*aspect,y:center.y,px:ix/size,py:iy/size};
}

function candidates(hand,track,alpha,held,dt){
  const {smooth,base}=track;
  for(const key of ['x','y','px','py','tx','ty','grip','pinchScale','indexSpread','roll','turn']){
    const d=key==='roll'?angleDelta(hand[key],smooth[key]):hand[key]-smooth[key];
    smooth[key]+=alpha*d;
  }
  const dx=smooth.x-base.x,dy=smooth.y-base.y;
  const scale=bound(.16/hand.size,.65,1.65);
  const distance=Math.hypot(dx,dy)*scale;
  const gain=bound(.72+distance*500/dt,.76,1.65)*scale;
  const x=-dx*3.6*gain,y=-dy*3.6*gain;
  const roll=angleDelta(smooth.roll,base.roll),turn=smooth.turn-base.turn;
  const twist=Math.abs(roll)>Math.abs(turn)?roll:turn;
  const pinch=smooth.pinchScale-base.pinchScale,grip=smooth.grip-base.grip;
  const list=[];
  function add(id,score,a,b=0){
    if(held===id)score*=1.7;
    list.push({id,score,a,b,track});
  }
  // Pointing depends on the projected finger direction as well as translation.
  // Rebase on pose changes so curling the other fingers won't pan the scene.
  const turning=hand.side||Math.abs(hand.normal[2])<.8||
    Math.abs(hand.turn-track.previous.turn)>.16||Math.abs(angleDelta(hand.roll,track.previous.roll))>.17;
  track.guard=turning?170:Math.max(0,track.guard-dt);
  if(hand.pointing){
    if(track.previous.pointing){
      const u=smooth.px-base.px,v=smooth.py-base.py;
      const aim=Math.hypot(u,v),thumb=Math.hypot(smooth.tx-base.tx,smooth.ty-base.ty);
      if(thumb>aim*.7&&!hand.side&&!track.guard)add('pinch',Math.abs(pinch)/.055,pinch);
      add('point',Math.max(distance/.014,aim/.085),x-u*1.5,y-v*1.5);
    }
    return list;
  }
  if(track.previous.pointing)return list;
  if(!track.guard&&!track.previous.side){
    // Only start a pinch near contact or when the index moves away from
    // the middle finger towards the thumb. Let a release finish at full span.
    const scissor=(smooth.indexSpread-base.indexSpread)*Math.sign(-pinch)>.12;
    const deliberate=held==='pinch'||Math.min(base.aperture,hand.aperture)<.54||scissor||hand.grip<.84;
    if(hand.active&&track.previous.active&&deliberate&&(hand.grip>.7||track.previous.grip>.7||held==='pinch'))
      add('pinch',Math.abs(pinch)/.082,pinch);
    // A fist appearing in the frame is a brake. A gradual closing is a grab.
    if((hand.active||held==='grip')&&Math.abs(hand.grip-track.previous.grip)<.6)
      add('grip',Math.abs(grip)/.095,grip*gripGain);
  }else{
    for(const k of ['grip','pinchScale','aperture','indexSpread'])base[k]=smooth[k]=hand[k];
  }
  if(hand.active&&track.previous.active&&hand.grip>.7){
    if(hand.side)add('side',Math.max(distance/.014,Math.abs(roll)/.07),x-roll*1.65,y);
    else {
      add('palm',distance/.015,x,y);
      if(!track.previous.side)add('wrist',Math.abs(twist)/.095,-twist*1.8);
    }
  }
  return list;
}

const newTrack=hand=>({previous:hand,base:{...hand},smooth:{...hand},guard:0});

// Each detector votes in multiples of its noise threshold. Only the winner
// moves the view. All other baselines advance too, preventing delayed jumps.
export function gestureMotion(){
  let tracks=[],stamp=0,lock=null,pairBase=[],velocity=[0,0],fps=0,lastSeen=-Infinity;
  return (hands,time,aspect=4/3,trace={})=>{
    const dt=time-stamp;
    stamp=time;
    if(dt>0&&dt<250)fps=fps?fps*.85+150/dt:1000/dt;
    const seen=hands.slice(0,2).map(p=>features(p,aspect)).filter(Boolean);
    // A partly occluded hand can produce two nearly identical palm tracks.
    const separation=tracks.length===2 ? .55 : 1;
    if(seen.length===2&&span(seen[0].center,seen[1].center,aspect)<separation*Math.max(seen[0].size,seen[1].size)){
      seen.sort((a,b)=>b.size-a.size);
      seen.pop();
    }
    const delta=(i,j)=>span(seen[i].center,tracks[j].previous.center,aspect);
    if(seen.length===2&&tracks.length===2&&delta(0,1)+delta(1,0)<delta(0,0)+delta(1,1))seen.reverse();
    Object.assign(trace,{hands:seen,fps:Math.round(fps),scores:{},id:null,index:0,locked:false,inertia:false,reset:false});
    const missed=time-lastSeen;
    trace.recovering=!seen.length&&missed<200;
    if(seen.length)lastSeen=time;
    const rest=seen.some(h=>h.active)?(seen.length===2||seen[0].aperture<.5&&!seen[0].pointing&&!seen[0].side?'zoom':'rotate'):'idle';
    if(!seen.length||seen.length!==tracks.length||dt>230||dt<=0||
      seen.some((h,i)=>delta(i,i)>.34||Math.abs(Math.log(h.size/tracks[i].previous.size))>.62)){
      trace.reset=true;
      tracks=seen.map(newTrack);pairBase=seen.map(h=>h.center);lock=null;velocity=[0,0];
      if(missed>dt&&missed<300)for(const t of tracks)if(t.previous.aperture>.35)t.guard=180;
      return {mode:rest};
    }
    const alpha=1-Math.exp(-dt/66);
    // Keep the same scale source through a short pause with closed fingers.
    const closing=lock?.id==='pinch'&&(lock.track.previous.aperture<.55||lock.track.previous.indexSpread>.85)||
      lock?.id==='grip'&&lock.track.previous.grip<.7;
    if(lock&&time-lock.time>(closing?550:240))lock=null;
    const all=seen.flatMap((h,i)=>candidates(h,tracks[i],alpha,lock?.track===tracks[i]?lock.id:null,dt));
    if(seen.length===2&&seen.every(h=>h.active)){
      const [a,b]=seen.map(h=>h.center),[p,q]=pairBase;
      const gap=span(a,b,aspect),before=span(p,q,aspect);
      const da=span(a,p,aspect),db=span(b,q,aspect);
      // Both hands must contribute opposite radial motion. Ignore a bystander.
      const opposing=Math.abs(gap-before)>Math.max(da,db)*1.12;
      if(gap>.09&&before>.09&&opposing&&Math.min(da,db)>.004){
        const change=Math.log(gap/before);
        all.push({id:'pair',score:Math.abs(change)/(lock?.id==='pair'?.024:.045),a:change*1.35});
        if(Math.abs(change)>.012)for(const c of all)if(!zoomIds.has(c.id))c.score=0;
      }
    }
    for(const c of all)trace.scores[c.id]=Math.max(trace.scores[c.id]||0,c.score);
    const pair=all.find(c=>c.id==='pair'&&c.score>=1);
    const best=all.sort((a,b)=>b.score-a.score)[0];
    const grip=all.find(c=>c.id==='grip'&&c.score>=1&&c.track===best.track);
    let winner=pair||best;
    if(!pair&&grip&&best.id==='pinch'&&grip.score>=best.score*.45)winner=grip;
    if(lock&&!pair){
      const current=all.find(c=>c.id===lock.id&&c.track===lock.track);
      const clearZoom=winner&&zoomIds.has(winner.id)&&winner.score>=2.5&&!zoomIds.has(lock.id);
      if(current&&winner.track===lock.track&&zoomIds.has(lock.id)&&zoomIds.has(winner.id))winner=current;
      else if(!clearZoom&&current?.score>=1&&winner.score<current.score*2)winner=current;
      else if(winner&&winner.id!==lock.id&&winner.score<2&&time-lock.time<150)winner=null;
    }
    if(winner?.score<1)winner=null;
    const paused=seen.every(h=>!h.active);
    if(paused&&winner?.id!=='grip'){winner=null;lock=null;}
    if(winner)lock={id:winner.id,track:winner.track,time};
    for(const [i,t] of tracks.entries()){
      const h=seen[i];
      if(t.previous.pointing!==h.pointing||t.previous.side!==h.side||!h.active||!t.previous.active||winner?.id==='pair'){
        t.smooth={...h};t.base={...h};
      }else if(winner){
        t.smooth.aperture=h.aperture;
        t.base={...t.smooth};
        // Carry unused log scale forward instead of losing most of a fast
        // closing motion, which otherwise makes the release overshoot.
        if(winner.track===t&&zoomIds.has(winner.id)){
          const residual=winner.a-bound(winner.a,-maxZoomStep,maxZoomStep);
          if(winner.id==='grip')t.base.grip-=residual/gripGain;
          else t.base.pinchScale-=residual;
        }
      }
      t.previous=h;
    }
    if(winner||!seen.every(h=>h.active))pairBase=seen.map(h=>h.center);
    trace.id=lock?.id;trace.locked=!!lock;
    trace.index=Math.max(0,tracks.indexOf(lock?.track));
    if(winner){
      const {id,a,b}=winner;
      if(zoomIds.has(id)){
        velocity=[0,0];
        return {mode:'zoom',factor:Math.exp(bound(a,-maxZoomStep,maxZoomStep))};
      }
      const dx=bound(a,-.32,.32),dy=bound(b,-.32,.32);
      // Retain a little of a fast flick through the low-pass filter's tail.
      velocity=[dx,dy].map((d,i)=>{
        const v=d/dt,old=velocity[i];
        return old*v>0&&Math.abs(old)>Math.abs(v)?old*.65+v*.35:v;
      });
      return {mode:'rotate',dx,dy};
    }
    if(!paused&&lock&&!zoomIds.has(lock.id)&&Math.hypot(...velocity)>.0015){
      const decay=Math.exp(-dt/75);
      const [dx,dy]=velocity.map(v=>v*75*(1-decay));
      velocity=velocity.map(v=>v*decay);
      trace.inertia=true;
      return {mode:'rotate',dx,dy};
    }
    velocity=[0,0];
    return {mode:lock?(zoomIds.has(lock.id)?'zoom':'rotate'):rest};
  };
}

const hints={
  idle:'张掌或食指移动旋转 · 捏合、抓握或双手开合缩放',
  rotate:'旋转控制 · 张掌、食指、侧掌或翻腕 · 握拳暂停',
  zoom:'缩放控制 · 捏合、抓握或双手靠近缩小，张开放大',
};
export function handControls(root,{rotate,zoom,readView,pauseSpin}){
  const button=root.querySelector('[data-hand]');
  const hint=root.querySelector('[data-hand-hint]');
  const normal=hint.textContent;
  const events=new AbortController();
  let current;
  const tracksOff=stream=>stream?.getTracks().forEach(track=>track.stop());
  const status=text=>{if(hint.textContent!==text)hint.textContent=text;};
  function stop(message=normal){
    const session=current;
    current=null;
    if(session){
      clearTimeout(session.timer);
      clearTimeout(session.timeout);
      session.worker?.terminate();
      session.preview?.remove();
      tracksOff(session.stream);
      session.video.srcObject=null;
    }
    button.setAttribute('aria-pressed','false');
    root.querySelector('[data-orbit]').disabled=false;
    button.textContent='手势操控';
    root.classList.toggle('ki-hand-message',message!==normal);
    status(message);
  }
  async function start(){
    if(!isSecureContext||!navigator.mediaDevices?.getUserMedia)
      return stop('摄像头需要 HTTPS 或本机 localhost 地址。');
    if(!window.Worker||!window.OffscreenCanvas||!window.createImageBitmap)
      return stop('当前浏览器不支持本地手势识别，请使用新版 Chrome 或 Edge。');
    const video=document.createElement('video');
    video.muted=true;video.playsInline=true;
    const session=current={video};
    const active=()=>current===session;
    const fail=()=>{if(active())stop('手势识别未能启动，请检查浏览器图形支持或重新加载后重试。');};
    const motion=gestureMotion(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
    button.setAttribute('aria-pressed','true');
    button.textContent='取消开启';
    root.classList.add('ki-hand-message');
    status('请允许使用摄像头，画面仅在本机处理。');
    try{
      const stream=await navigator.mediaDevices.getUserMedia({
        audio:false,video:{facingMode:'user',width:{ideal:480},height:{ideal:360},frameRate:{ideal:24,max:30}},
      });
      if(!active()){tracksOff(stream);return;}
      session.stream=stream;
      const track=stream.getVideoTracks()[0];
      track.onended=()=>{if(active())stop('摄像头已断开，手势操控已关闭。');};
      status('正在加载本地手势识别…');
      session.timeout=setTimeout(fail,30000);
      video.srcObject=stream;
      await video.play();
      if(!active())return;
      const worker=session.worker=new Worker(new URL('./hand-worker.js',import.meta.url));
      worker.onerror=fail;
      // Keep at most one video frame in flight. Drop stale frames on slow devices.
      async function send(){
        if(!active())return;
        if(document.hidden||!root.isConnected){stop();return;}
        try{
          const time=performance.now();
          const frame=await createImageBitmap(video);
          if(!active()){frame.close();return;}
          session.timeout=setTimeout(fail,6000);
          worker.postMessage({frame,time},[frame]);
        }catch{fail();}
      }
      worker.onmessage=({data})=>{
        if(!active()){data.frame?.close();return;}
        clearTimeout(session.timeout);
        if(data.kind==='ready'){
          session.preview=handPreview(root,readView);
          pauseSpin();
          button.textContent='关闭手势';
          status(hints.idle);
          send();
        }else if(data.kind==='hands'){
          try{
            const trace={};
            const m=motion(data.hands,data.time,data.frame.width/data.frame.height,trace);
            status(hints[m.mode]);
            if(m.factor)zoom(m.factor);
            if(m.dx!==undefined&&(!trace.inertia||!reduced.matches))rotate(m.dx,m.dy);
            session.preview.draw(data.frame,trace,m);
          }catch{fail();return;}finally{data.frame?.close();}
          session.timer=setTimeout(send,Math.max(0,50-(performance.now()-data.time)));
        }else fail();
      };
      worker.postMessage({kind:'init'});
    }catch(error){
      if(active())stop(error.name==='NotAllowedError'?'未获得摄像头权限，请在浏览器中允许后重试。':
        error.name==='NotFoundError'?'没有找到摄像头。':'摄像头无法启动，请检查设备或是否被其他应用占用。');
    }
  }
  const options={signal:events.signal};
  button.addEventListener('click',()=>current?stop():start(),options);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&current)stop();},options);
  window.addEventListener('pagehide',()=>stop(),options);
  return ()=>{events.abort();stop();};
}
