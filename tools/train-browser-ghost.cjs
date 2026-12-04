const fs = require('node:fs');
const path = require('node:path');
const race = require('../docs/race-physics.js');
const dt = 1/60;
function evaluate(weights) {
  const car = race.fresh();
  let offRoad = false;
  for (let tick=1; tick<=3600; tick++) {
    const {steer, throttle, brake} = race.pilot(car, weights);
    race.advance(car, steer, throttle, brake, dt);
    offRoad ||= Math.abs(car.offset) >= race.halfRoad;
    if (car.s >= race.length) return offRoad ? Infinity : tick;
  }
  return Infinity;
}
let seed=19;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
let weights={speed:27,corner:15,feed:2,heading:3.5,center:.14};
let best=evaluate(weights);
for(let i=0;i<600;i++){
  const candidate={
    speed: Math.max(22,Math.min(44,weights.speed+(random()-.46)*6)),
    corner: Math.max(3,weights.corner+(random()-.5)*10),
    feed: Math.max(0,weights.feed+(random()-.5)*3),
    heading: Math.max(1,weights.heading+(random()-.5)*3),
    center: Math.max(.02,weights.center+(random()-.5)*.22)
  };
  const score=evaluate(candidate);
  if(score<best){best=score;weights=candidate;}
}
if(!Number.isFinite(best))throw Error('No clean ghost lap');
if(evaluate(weights)!==best)throw Error('Ghost lap was not deterministic');
const result={weights,frames:best,fps:60,trials:600};
fs.writeFileSync(path.join(__dirname,'../docs/browser-ghost.json'),JSON.stringify(result)+'\n');
console.log('Verified clean ghost lap:',(best*dt).toFixed(3)+' s');
