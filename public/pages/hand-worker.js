// Classic worker. MediaPipe's local WASM loader uses importScripts.
self.exports={};
const assets=new URL('../vendor/hand/',self.location.href).href;
importScripts(assets+'vision.js');
let handTracker;
self.onmessage=async ({data})=>{
  try {
    if(data.kind==='init'){
      handTracker=await self.exports.HandLandmarker.createFromOptions({
        wasmLoaderPath:assets+'vision_wasm_internal.js',
        wasmBinaryPath:assets+'vision_wasm_internal.wasm',
      },{
        baseOptions:{modelAssetPath:assets+'hand_landmarker.task',delegate:'CPU'},
        runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.6,minTrackingConfidence:.6,
      });
      self.postMessage({kind:'ready'});
    }else if(data.frame){
      const hands=handTracker.detectForVideo(data.frame,data.time).landmarks;
      // Return the exact inference frame so fast movements cannot skew the overlay.
      self.postMessage({kind:'hands',hands,time:data.time,frame:data.frame},[data.frame]);
    }
  }catch{
    self.postMessage({kind:'failed'});
  }finally{data.frame?.close();}
};
