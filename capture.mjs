// Export the stock geometry packets from an isolated browser profile for offline training.
import {spawn} from 'node:child_process';
import tracks from './tracks.cjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const track=tracks.find(t=>t.key===(process.argv[3]||'summer1'));
if(!track)throw Error('Unknown track');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'poly-driver-'));
const chrome=spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless=new','--remote-debugging-pipe','--disable-background-networking','--no-first-run','--disable-sync',
  '--enable-unsafe-swiftshader','--use-angle=swiftshader','--user-data-dir='+profile,'about:blank'],
  {stdio:['ignore','ignore','ignore','pipe','pipe']});
let sequence=0, buffer='';const pending=new Map();
chrome.stdio[4].setEncoding('utf8').on('data',part=>{
  buffer+=part;let end;
  while((end=buffer.indexOf('\0'))!==-1){const msg=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);
    if(msg.method==='Runtime.exceptionThrown'){const d=msg.params.exceptionDetails;console.error(d.exception?.description||d.text);}
    if(pending.has(msg.id)){const {resolve,reject}=pending.get(msg.id);pending.delete(msg.id);
      if(msg.error)reject(Error(msg.error.message));else resolve(msg.result);}}
});
chrome.once('exit',()=>{for(const p of pending.values())p.reject(Error('Chrome exited'));});
function call(method,params={},sessionId){
  return new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});
    chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');});
}
const mode=process.argv[2]||'solo';
try {
  const {targetId}=await call('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const tab=(m,p)=>call(m,p,sessionId);
  await tab('Page.enable');
  await tab('Runtime.enable');
  await tab('Page.addScriptToEvaluateOnNewDocument',{source:`
    if(location.hostname==='127.0.0.1' && ${JSON.stringify(process.env.POLYTRACK_CHECK_INPUTS==='1')})localStorage.setItem('driver-show-inputs','true');
    window.packets={};const monitored=new WeakSet();
    const post=Worker.prototype.postMessage;
    Worker.prototype.postMessage=function(m,...rest){
      if(!monitored.has(this)){
        monitored.add(this);
        this.addEventListener('message',({data})=>{
          const last=data?.carStateBuffers?.at(-1);
          if(last){const b=new Uint8Array(last);packets.head=Array.from(b.slice(0,12));if((b[4]+256*b[5])>50)packets.moving=true;}
        });
      }
      if(m?.trackParts&&!packets.init)packets.init=structuredClone(m);
      if(m?.messageType===3 && m.trackData){
        if(m.carRecording){packets.ghost=true;packets.physicsMode=m._labPhysicsMode;}else packets.player=true;
        if(!packets.car)packets.car=structuredClone(m);
      }
      return post.call(this,m,...rest);
    };`});
  await tab('Page.navigate',{url:'http://127.0.0.1:8179/index.html?drive='+mode+'&track='+track.key});
  for(let i=0;i<90;i++){
    await new Promise(r=>setTimeout(r,1000));
    if(mode==='race' && i%3===2)await tab('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowUp',code:'ArrowUp',windowsVirtualKeyCode:38});
    const expr=mode==='solo'?'packets.init && packets.car':mode==='watch'?'packets.ghost && packets.moving':'packets.ghost && packets.player && packets.moving';
    const display=process.env.POLYTRACK_CHECK_INPUTS==='1'?" && [...document.querySelectorAll('#driver-inputs span')].some(tile=>tile.style.backgroundColor==='rgb(168, 239, 204)')":'';
    const {result}=await tab('Runtime.evaluate',{expression:'Boolean('+expr+display+')'});
    if(result.value){
      if(mode==='solo'){
        const {result:data}=await tab('Runtime.evaluate',{expression:'JSON.stringify(packets,(k,v)=>ArrayBuffer.isView(v)?Array.from(v):v)',returnByValue:true});
        fs.mkdirSync(new URL('.',new URL(track.physics,import.meta.url)),{recursive:true});
        const temporary=new URL(track.physics+'.tmp',import.meta.url);
        fs.writeFileSync(temporary,data.value);
        fs.renameSync(temporary,new URL(track.physics,import.meta.url));
      }
      console.log(mode+' ready in native engine');break;
    }
    if(i===89 || i===14){const {result}=await tab('Runtime.evaluate',{expression:'[JSON.stringify([packets.physicsMode,packets.head,document.getElementById(\"driver-inputs\")?.outerHTML]),document.body.innerText.slice(-700)].join()'});console.log(result.value);}
    if(i===89)throw Error(mode+' did not load');
  }
} finally {chrome.kill();chrome.once('exit',()=>{try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:200});}catch{}});}
