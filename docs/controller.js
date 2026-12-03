(() => {
const channels=['up','right','down','left','reset'];
function controller(weights){
  const indices=channels.map(()=>0), actions=Object.fromEntries(channels.map(k=>[k,false]));
  const recording=channels.map(()=>[]);
  let observed;
  return {recording,act(frame,p){
    const tick=frame-frame%10;
    if(frame===tick)observed={...p};
    for(let k=0;k<channels.length;k++){
      const w=weights[k][indices[k]];
      if(!w || frame<w.at-64)continue;
      let phase=frame-w.at;
      if(w.anchor){
        const [x,y,z]=w.anchor,[a,b,c]=w.projection;
        const sampled=w.sampleTick!==undefined;
        const position=sampled?observed:p;
        const progress=(position.x-x)*a+(position.y-y)*b+(position.z-z)*c;
        const expected=sampled?tick-w.sampleTick:phase;
        phase+=w.gain*Math.max(-32,Math.min(32,progress-expected));
      }
      if(phase+1e-8<(w.bias||0))continue;
      indices[k]++;actions[channels[k]]=!actions[channels[k]];recording[k].push(frame);
    }
    return actions;
  }};
}
if (typeof module === 'object') module.exports = {channels, controller};
else globalThis.PolyTrackController = controller;
})();
