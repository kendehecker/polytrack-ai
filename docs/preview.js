const tracks = document.getElementById('tracks');
const slider = document.getElementById('tick');
const canvas = document.getElementById('route');
const ctx = canvas.getContext('2d');
const score = document.getElementById('score');
const outputs = document.getElementById('controls');
const name = key => key.replace(/^([a-z]+)(\d+)$/, (_, s, n) => s[0].toUpperCase()+s.slice(1)+' '+n);
let timeline = [];
function draw() {
  if (!timeline.length) return;
  const tick = Number(slider.value);
  const [x,z,keys] = timeline[tick];
  outputs.textContent = (tick/1000).toFixed(3)+' s · '+(keys.join(' · ')||'Coast');
  const points = timeline.filter((_,i) => i%20===0);
  const xs=points.map(p=>p[0]), zs=points.map(p=>p[1]);
  const minX=Math.min(...xs),minZ=Math.min(...zs);
  const ratio=Math.min(660/Math.max(1,Math.max(...xs)-minX),260/Math.max(1,Math.max(...zs)-minZ));
  const point=(a,b)=>[20+(a-minX)*ratio,20+(b-minZ)*ratio];
  ctx.clearRect(0,0,700,300);
  ctx.strokeStyle='#7794ab';
  ctx.beginPath();
  points.forEach(([a,b],i)=>i?ctx.lineTo(...point(a,b)):ctx.moveTo(...point(a,b)));
  ctx.stroke();
  const [u,v]=point(x,z);
  ctx.fillStyle='#a8efcc';
  ctx.beginPath();
  ctx.arc(u,v,5,0,2*Math.PI);
  ctx.fill();
}
async function load() {
  const key=tracks.value;
  score.textContent='Loading checkpoint…';
  const url='./weights/'+key+'.json';
  const response=await fetch(url);
  if(!response.ok)throw Error('Checkpoint unavailable');
  const model=await response.json();
  if(tracks.value!==key)return;
  document.getElementById('weights').href=url;
  score.textContent=(model.frames/1000).toFixed(3)+' s verified lap · '+model.trials+' training trials';
  const anchor=[...new Map(model.weights.flat().map(w=>[w.sampleTick,w.anchor])).entries()].sort((a,b)=>a[0]-b[0]);
  const driver=PolyTrackController(model.weights);
  let j=0;
  timeline=Array.from({length:model.frames},(_,tick)=>{
    while(j+1<anchor.length&&anchor[j+1][0]<=tick)j++;
    const [t,a]=anchor[j], [end,b]=anchor[j+1]||anchor[j];
    const weight=end===t?0:Math.max(0,(tick-t)/(end-t));
    const [x,y,z]=a.map((value,i)=>value+(b[i]-value)*weight);
    const labels={up:'Gas',down:'Brake',left:'Left',right:'Right',reset:'Reset'};
    const actions=driver.act(tick,{x,y,z});
    return [x,z,Object.keys(labels).filter(k=>actions[k]).map(k=>labels[k])];
  });
  slider.max=timeline.length-1; slider.value=0; draw();
}
function error(message) { score.textContent=message.message; }
tracks.onchange=()=>load().catch(error);
slider.oninput=draw;
fetch('./tracks.json').then(r=>r.json()).then(list=>{
  for(const track of list)tracks.add(new Option(name(track.key),track.key));
  return load();
}).catch(error);
