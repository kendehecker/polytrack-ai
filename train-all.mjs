import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import tracks from './tracks.cjs';

process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const stateFile='.training-targets.json';
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const trials=track=>existsSync(track.checkpoint)?read(track.checkpoint).trials:0;
const args=process.argv.slice(2);
const resume=args.includes('--resume');
const keys=args.filter(arg=>arg!=='--resume');
const selected=tracks.filter(track=>!keys.length||keys.includes(track.key));
if(keys.some(key=>!selected.some(track=>track.key===key)))throw Error('Unknown official track');
const targets=resume?read(stateFile):Object.fromEntries(selected.map(track=>[track.key,trials(track)+333]));
if(!resume)writeFileSync(stateFile,JSON.stringify(targets));
const queue=selected.filter(track=>track.key in targets && trials(track)<targets[track.key]);
let seed=19;
for(let i=queue.length-1;i>0;i--){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const j=Math.floor(seed/4294967296*(i+1));
  [queue[i],queue[j]]=[queue[j],queue[i]];
}
console.log('Shuffled track order (seed 19): '+queue.map(t=>t.name).join(', '));
const run=(script,...args)=>new Promise(resolve=>{
  const child=spawn(process.execPath,[script,...args],{stdio:'inherit'});
  child.once('error',error=>{console.error(error.message);resolve(false);});
  child.once('exit',code=>resolve(code===0));
});
const failed=[];
async function worker(){
  while(queue.length){
    const track=queue.shift();
    console.log('Preparing '+track.name);
    if(!existsSync(track.physics)&&!await run('capture.mjs','solo',track.key)){
      failed.push(track.name);continue;
    }
    while(existsSync(track.checkpoint+".lock"))await new Promise(resolve=>setTimeout(resolve,1000));
    const remaining=targets[track.key]-trials(track);
    if(remaining>0&&!await run('train.cjs',String(remaining),track.key))failed.push(track.name);
  }
}
await Promise.all(Array.from({length:3},worker));
if(failed.length){console.error('Incomplete: '+failed.join(', '));process.exitCode=1;}
