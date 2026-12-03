const zlib=require('node:zlib');
const {channels,controller}=require('./docs/controller.js');
function decode(recording){
  const bytes=zlib.inflateSync(Buffer.from(recording,'base64url'));let offset=0;
  const read=()=>{const n=bytes.readUIntLE(offset,3);offset+=3;return n;};
  const rows=channels.map(()=>{const count=read();let time=0;return Array.from({length:count},()=>time+=read());});
  if(offset!==bytes.length)throw Error('Invalid replay length');
  return rows;
}
function encode(rows){
  const words=[];
  for(const row of rows){words.push(row.length);let last=0;for(const frame of row){words.push(frame-last);last=frame;}}
  const bytes=Buffer.alloc(3*words.length);words.forEach((v,i)=>bytes.writeUIntLE(v,i*3,3));
  return zlib.deflateSync(bytes).toString('base64url');
}
// Fit a local track-progress estimate (ticks per metre) from two demonstration positions.
// Each event has a time intercept and a bounded position correction on its channel.
function fitPolicy(rows,lap,frames){
  const samples=[];
  const demo=controller(rows.map(row=>row.map(at=>({at}))));
  const finish=lap((f,p)=>{samples.push([p.x,p.y,p.z]);return demo.act(f,p);},frames+1);
  if(finish!==frames)throw Error('Stock simulator did not reproduce the demonstration: '+finish+' vs '+frames);
  return rows.map(row=>row.filter(at=>at<frames).map(at=>{
    const sampleTick=at-at%10;
    const anchor=samples[sampleTick],prev=samples[Math.max(0,sampleTick-20)];
    const delta=anchor.map((x,i)=>x-prev[i]);
    const norm=delta.reduce((v,x)=>v+x*x,0);
    const projection=delta.map(x=>norm>1e-5?x*Math.min(20,sampleTick)/norm:0);
    return {at,bias:0,anchor,projection,gain:.3,sampleTick};
  }));
}
module.exports={decode,encode,controller,fitPolicy};
