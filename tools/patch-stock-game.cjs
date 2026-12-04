const fs=require('node:fs');
const path=require('node:path');
const game=path.join(__dirname,'../docs/game');
const read=file=>fs.readFileSync(path.join(game,file),'utf8');
const write=(file,text)=>fs.writeFileSync(path.join(game,file),text);
function replaceOnce(source,from,to) {
  if(source.split(from).length!==2)throw Error('Unexpected stock game build: '+from.slice(0,90));
  return source.replace(from,()=>to);
}
let main=read('main.bundle.js');
if(!main.includes('window.PolyTrackAI.mount')){
  const hook='ee=0;d.setAnimationLoop';
  main=replaceOnce(main,hook,`ee=0;window.PolyTrackAI.mount({
    race(code,model,watch,solo){
      const track=Ul.A.fromExportString(code);
      if(!track)throw Error("Unsupported course");
      if(solo){J(track.trackMetadata,track.trackData,"custom",[],null,false);return;}
      const recording=new ie.A();
      recording.polyTrackWeights=model.weights;
      const entry={recording,time:new xt.A(model.frames),carStyle:Zt.A.default(),nickname:model.name,isSelf:false};
      r.updateSettings([[2,"true"]]);
      if(watch)X(track.trackMetadata,track.trackData,"custom",[entry]);
      else J(track.trackMetadata,track.trackData,"custom",[entry],null,false);
    }
  });d.setAnimationLoop`);
  main=replaceOnce(main,'carRecording:s?.serialize()??null};','carRecording:s?.serialize()??null,polyTrackWeights:s?.polyTrackWeights};');
  main=replaceOnce(main,'t.car.setOpacity(i)','t.car.setOpacity(Math.max(.24,Math.min(.5,i)))');
  write('main.bundle.js',main);
}
let worker=read('simulation_worker.bundle.js');
if(!worker.includes('PolyTrackController(t.polyTrackWeights)')){
  worker='importScripts("../controller.js");\n'+worker;
  worker=replaceOnce(worker,'isPaused:!1})}(r);break;case Ki.DeleteCar',
    'isPaused:!1,ai:t.polyTrackWeights?PolyTrackController(t.polyTrackWeights):null,aiFrame:0,aiPosition:{x:o.position.x,y:o.position.y,z:o.position.z}})}(r);break;case Ki.DeleteCar');
  worker=replaceOnce(worker,'function n(e,r){t.ccall("updateCarModel"',
    'function n(e,r){if(e.ai)r=e.ai.act(e.aiFrame++,e.aiPosition);t.ccall("updateCarModel"');
  worker=replaceOnce(worker,'return new Uint8Array(t.HEAPU8.buffer,i,227).slice().buffer}',
    'if(e.ai&&!(t.HEAPU8[i+11]&2)){const b=new DataView(t.HEAPU8.buffer,i,227);e.aiPosition.x=b.getFloat32(14,true);e.aiPosition.y=b.getFloat32(18,true);e.aiPosition.z=b.getFloat32(22,true)}return new Uint8Array(t.HEAPU8.buffer,i,227).slice().buffer}');
  write('simulation_worker.bundle.js',worker);
}
let html=read('index.html');
if(!html.includes('ai-race.js')){
  html=replaceOnce(html,'<head>',`<head><title>Summer Ghost Race · Unofficial mod</title>
<meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'">
<link rel="stylesheet" href="ai-race.css"><script src="ai-race.js"></script>`);
  html=replaceOnce(html,'<body>',`<body><aside id="ai-controls">
<a href="../">AI race menu</a>
<span id="ai-status" role="status">Loading actual PolyTrack…</span>
<span id="ai-credits">Unofficial Summer Ghost Race mod by kendehecker. For the original version please visit: <a href="https://www.crazygames.com/game/polytrack">https://www.crazygames.com/game/polytrack</a></span>
</aside>`);
  write('index.html',html);
}
