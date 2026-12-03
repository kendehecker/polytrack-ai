// Run the pinned game's native stock physics step on the same exported collision geometry.
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'.runtime');
async function createSimulator(geometry){
  let markReady;
  const ready=new Promise(resolve=>markReady=resolve);
  const ctx=vm.createContext({console,performance,URL,WebAssembly,TextEncoder,TextDecoder,atob,btoa,
    onmessage:null,setTimeout,clearTimeout,setInterval:()=>0,addEventListener:()=>{},location:{href:'http://localhost/'},
    binary:fs.readFileSync(path.join(root,'polytrack_physics.wasm')),
    postMessage:m=>{if(m.labReady)markReady();}});
  ctx.self=ctx;
  ctx.importScripts=()=>vm.runInContext(fs.readFileSync(path.join(root,'lib/polytrack_physics.js'),'utf8')+
    '\nconst stockEngine=PolyTrackPhysics;PolyTrackPhysics=()=>stockEngine({wasmBinary:binary});',ctx);
  const marker='$o.length=0,onmessage=r;';
  const source=fs.readFileSync(path.join(root,'simulation_worker.bundle.js'),'utf8');
  if(source.split(marker).length!==2)throw Error('Unexpected worker version');
  // The adapter lives in the native verifier's scope to share its track loader and step.
  const adapter=`
    globalThis.makeLapRunner=(packet)=>{
      const track=Ko.fromSaveString(packet.trackData),start=track.getStartTransform();
      const offset=new R(packet.mountainOffset.x,packet.mountainOffset.y,packet.mountainOffset.z);
      return (decide,limit)=>{
        const car={id:31}, pos={x:start.position.x,y:start.position.y,z:start.position.z};
        s(car.id,packet.mountainVertices,offset,track,start);
        try {
          let view;
          for(let frame=0;frame<limit;frame++){
            const controls=decide(frame,pos);
            t.ccall("updateCarModel","void",["number","boolean","boolean","boolean","boolean","boolean","number"],
              [car.id,controls.up,controls.right,controls.down,controls.left,controls.reset,i]);
            if(!view || view.buffer!==t.HEAPU8.buffer)view=new DataView(t.HEAPU8.buffer,i,227);
            if(view.getUint8(11)&2)return frame+1;
            pos.x=view.getFloat32(14,true);pos.y=view.getFloat32(18,true);pos.z=view.getFloat32(22,true);
          }
          return null;
        } finally {t.ccall("deleteCarModel","void",["number"],[car.id]);}
      };
    };
  `;
  vm.runInContext(source.replace(marker,adapter+marker),ctx);
  await ready;
  const init=geometry.init;
  for(const part of init.trackParts)part.vertices=new Float32Array(part.vertices);
  init.carCollisionShapeVertices=new Float32Array(init.carCollisionShapeVertices);
  ctx.onmessage({data:{...init,isRealtime:false}});
  return ctx.makeLapRunner(geometry.car);
}
module.exports={createSimulator};
