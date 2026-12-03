const fs=require('node:fs');
const path=require('node:path');
const {createSimulator}=require('./simulation.cjs');
const {decode,encode,controller,fitPolicy}=require('./policy.cjs');
const track=require('./tracks.cjs').find(t=>t.key===(process.argv[3]||'summer1'));
if(!track)throw Error('Unknown official track');
const trackId=track.id;
const trials=Number(process.argv[2]||64);
if(!Number.isSafeInteger(trials)||trials<1)throw Error('Enter a positive trial count');
process.chdir(__dirname);
const temperature=Number(process.env.POLYTRACK_TEMPERATURE??0);
if(!Number.isFinite(temperature)||temperature<0||temperature>2)throw Error('Temperature must be between 0 and 2');
const calibrate=process.argv.includes('--calibrate-only');
const file=track.checkpoint, lock=file+'.lock';
fs.mkdirSync(path.dirname(file),{recursive:true});
const read=file=>JSON.parse(fs.readFileSync(file));
function save(model){
  fs.writeFileSync(file+'.tmp',JSON.stringify(model));
  fs.renameSync(file+'.tmp',file);
}
async function main(){
  const lap=await createSimulator(read(track.physics));
  const corpus=read(path.join('.runtime/snapshots/replays',trackId+'.json'));
  const candidates=corpus.entries.filter(r=>r.status==='available' && r.verifiedState===1)
    .map(r=>({row:r,events:decode(r.recording).reduce((s,r)=>s+r.length,0)}));
  const fastest=Math.min(...candidates.map(c=>c.row.frames));
  // Prefer sparse input inside a 1% time budget, reducing the optimization dimension.
  const preferred=candidates.filter(c=>c.row.frames<=fastest*1.01)
    .sort((a,b)=>a.events-b.events || a.row.frames-b.row.frames);
  if(!preferred.length)throw Error('No verified replays for '+track.name);
  function evaluate(weights,limit){
    const driver=controller(weights),frames=lap(driver.act,limit);
    return {frames,recording:encode(driver.recording)};
  }
  let model;
  if(fs.existsSync(file)){
    model=read(file);
    if(model.trackId!==trackId||model.version!==1)throw Error('Incompatible checkpoint');
  }else{
    for(const {row,events} of [...preferred,...candidates.filter(c=>!preferred.includes(c))]){
      try{
        const weights=fitPolicy(decode(row.recording),lap,row.frames);
        const first=evaluate(weights,row.frames+1);
        if(first.frames!==row.frames)continue;
        model={version:1,trackId,source:{recordingId:row.recordingId,nickname:row.nickname,frames:row.frames,events,verifiedCandidates:candidates.length},
          seed:19,rng:19,trials:0,improvements:0,weights,ghost:{status:'available',nickname:'PolyTrack Driver',carStyle:'AAAAACw4RP___xMTE2ZmZg',...first}};
        break;
      }catch(error){
        if(!error.message.startsWith('Stock simulator did not reproduce'))throw error;
      }
    }
    if(!model)throw Error('No demonstration reproduced in stock physics for '+track.name);
    save(model);
  }
  if(model.observationHz!==100){
    model.weights=fitPolicy(decode(model.ghost.recording),lap,model.ghost.frames);
    const calibrated=evaluate(model.weights,model.ghost.frames+1);
    if(calibrated.frames!==model.ghost.frames)throw Error('100 Hz calibration changed the lap time');
    model.observationHz=100;
    Object.assign(model.ghost,calibrated);
    save(model);
  }
  if(calibrate){console.log(track.name+' · 100 Hz controller verified at '+model.ghost.frames+' ms');return;}
  console.log('Starting at '+model.ghost.frames+' ms on '+track.name+', '+model.source.events+' control events.');
  const random=()=>{model.rng=(Math.imul(model.rng,1664525)+1013904223)>>>0;return model.rng/4294967296;};
  const coordinates=model.weights.flatMap((channel,k)=>channel.flatMap((w,i)=>w.at>32?[[k,i]]:[]));
  for(let i=0;i<trials;i++){
    const weights=structuredClone(model.weights);
    const [k,j]=coordinates[Math.floor(random()*coordinates.length)];
    const w=weights[k][j],sign=random()<.5?-1:1;
    if(random()<.85)w.bias=Math.max(-24,Math.min(24,w.bias+sign*Math.max(1,Math.round(temperature*(1+Math.floor(random()*8))))));
    else w.gain=Math.max(0,Math.min(.85,w.gain+sign*.1*Math.max(.05,temperature)));
    const trial=evaluate(weights,model.ghost.frames-1);
    model.trials++;
    if(trial.frames!==null){
      model.weights=weights;Object.assign(model.ghost,trial);model.improvements++;
      console.log('Trial '+model.trials+' improved to '+trial.frames+' ms');
    }
    save(model);
  }
  const replay=controller(decode(model.ghost.recording).map(row=>row.map(at=>({at}))));
  if(lap(replay.act,model.ghost.frames)!==model.ghost.frames)throw Error('Saved ghost replay diverged from policy');
  console.log('Verified checkpoint '+model.ghost.frames+' ms after '+model.trials+' trials.');
}
try{fs.mkdirSync(lock);}catch{throw Error('Trainer lock exists. Check for a running trainer before removing '+lock+'.');}
process.on('exit',()=>fs.rmdirSync(lock));
process.on('SIGINT',()=>process.exit(130));process.on('SIGTERM',()=>process.exit(143));
main().catch(e=>{console.error(e);process.exitCode=1;});
