const palmIds=[0,5,9,13,17];
const fingers=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]];

function handPreview(root,readView){
  const panel=document.createElement('section');
  panel.className='ki-hand-preview';
  panel.innerHTML=`<div><strong>识别画面 · 镜像</strong><label><input type="checkbox">全部编号</label></div>
    <canvas aria-label="摄像头识别帧与手部关键点"></canvas>
    <b></b><div data-metrics></div>
    <small>黄点 4 拇指尖、8 食指尖，虚线为指距<br>青色十字为掌心，移动张开的手掌旋转</small>`;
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
    for(const {points,active} of trace.hands){
      for(const ids of fingers)line(ids.map(i=>xy(points[i])),active?'#fff':'#ff866e');
      ctx.setLineDash([5*unit,4*unit]);
      line([xy(points[4]),xy(points[8])],active?cyan:'#ff866e');
      ctx.setLineDash([]);
      points.forEach((p,i)=>{
        const [x,y]=xy(p),key=i===4||i===8;
        ctx.beginPath();ctx.arc(x,y,(key?3.6:2.2)*unit,0,Math.PI*2);
        ctx.strokeStyle='#00131b';ctx.lineWidth=2*unit;ctx.stroke();
        ctx.fillStyle=key?yellow:'#fff';ctx.fill();
        if(key||all.checked){
          const tx=Math.max(1,Math.min(w-15*unit,x+(i===4?-13:4)*unit)),ty=Math.max(13*unit,y-3*unit);
          ctx.lineWidth=2.8*unit;ctx.strokeText(i,tx,ty);ctx.fillText(i,tx,ty);
        }
      });
    }
    const hand=trace.hands[0];
    if(hand){
      const [x,y]=xy(hand.center),r=7*unit,color=hand.active?cyan:'#ff866e';
      line([[x-r,y],[x+r,y]],color);line([[x,y-r],[x,y+r]],color);
    }
    const {zoom,dragging}=readView();
    const label=dragging?'鼠标拖动中':m.mode==='zoom'?(m.factor?(m.factor>1?'放大':'缩小'):'缩放待命'):
      m.mode==='rotate'?'单手旋转':'暂停';
    state.textContent=label+' · '+(!hand?'未检测到手':hand.active?'相对指距 '+hand.aperture.toFixed(2):'请张开手掌');
    metrics.textContent='指距 '+(hand?Math.round(hand.gap*h)+' px':'—')+'  ·  图谱 '+Math.round(zoom*100)+'%';
    if(zoom===3||zoom===.45)metrics.textContent+=zoom===3?'（上限）':'（下限）';
  }
  return {draw,remove(){panel.remove();toggle.remove();}};
}

// Measure aperture in palm units so moving closer to the camera has little effect.
export function gestureMotion(){
  let anchor,filtered,stamp=0,lastZoom=0;
  return (hands,time,aspect=4/3,trace={})=>{
    const distance=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
    trace.hands=hands.slice(0,1).filter(p=>p.length===21).map(points=>{
      const count=[8,12,16,20].filter(i=>
        distance(points[i],points[0])>distance(points[i-2],points[0])*1.16).length;
      const center=palmIds.reduce((v,i)=>({x:v.x+points[i].x/5,y:v.y+points[i].y/5}),{x:0,y:0});
      const size=(distance(points[0],points[9])+distance(points[5],points[17]))/2;
      const gap=distance(points[4],points[8]);
      const active=size>.03&&(count>0||distance(points[8],points[0])>size*1.12);
      return {points,center,count,active,gap,aperture:active?Math.min(1.7,gap/size):0};
    });
    const hand=trace.hands[0],dt=time-stamp;
    stamp=time;
    if(!hand?.active){
      anchor=filtered=null;
      return {mode:'idle'};
    }
    const {center,aperture,count}=hand;
    const rest=count>=3&&aperture>.65?'rotate':'zoom';
    if(!anchor||dt>230||dt<=0||distance(center,filtered)>.32){
      anchor={...center,aperture,mode:rest};
      filtered={...center,aperture};
      lastZoom=time;
      return {mode:rest};
    }
    const alpha=1-Math.exp(-dt/58);
    filtered.x+=(center.x-filtered.x)*alpha;
    filtered.y+=(center.y-filtered.y)*alpha;
    filtered.aperture+=(aperture-filtered.aperture)*alpha;
    const change=filtered.aperture-anchor.aperture;
    // A larger entry threshold rejects jitter while rotating. Keep rotation
    // locked out until the pinch settles, then rebase the palm position.
    if(Math.abs(change)>(anchor.mode==='zoom'?.035:.095)){
      lastZoom=time;
      anchor={...filtered,mode:'zoom'};
      return {mode:'zoom',factor:Math.exp(change*1.25)};
    }
    if(rest==='zoom'||anchor.mode==='zoom'){
      const mode=time-lastZoom<260?'zoom':rest;
      anchor={...filtered,aperture:anchor.aperture,mode};
      return {mode};
    }
    const dx=filtered.x-anchor.x,dy=filtered.y-anchor.y;
    if(Math.hypot(dx,dy)<.009)return {mode:'rotate'};
    anchor.x=filtered.x;anchor.y=filtered.y;
    return {mode:'rotate',dx:-dx*4.8,dy:-dy*3.6};
  };
}

const hints={
  idle:'单手张掌移动旋转，拇指与食指捏合缩小、分开放大',
  rotate:'旋转中 · 拇指与食指捏合缩小，分开放大',
  zoom:'缩放中 · 捏合缩小，分开放大，保持张掌后移动旋转',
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
    const motion=gestureMotion();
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
            if(m.dx!==undefined)rotate(m.dx,m.dy);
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
