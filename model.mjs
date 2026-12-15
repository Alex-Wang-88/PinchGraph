import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';

const path=new URL('./public/vendor/hand/hand_landmarker.task',import.meta.url);
const url='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const expected='fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1';
function verify(bytes){
  if(createHash('sha256').update(bytes).digest('hex')!==expected)throw Error('Hand model SHA-256 mismatch. Check '+path.href);
}
try {
  verify(await readFile(path));
} catch(error) {
  if(error.code!=='ENOENT')throw error;
  console.log('Downloading hand model from Google (7.8 MB)…');
  const response=await fetch(url,{signal:AbortSignal.timeout(120000)});
  if(!response.ok)throw Error('Model download HTTP '+response.status);
  const bytes=Buffer.from(await response.arrayBuffer());
  verify(bytes);
  await writeFile(path,bytes,{flag:'wx'});
}
console.log('Hand model verified.');
