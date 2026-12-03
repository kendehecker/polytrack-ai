const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {parseExport}=require('./.runtime/scripts/lab-track-codec.cjs');
const root=path.join(__dirname,'.runtime','tracks','official');
module.exports=fs.readdirSync(root).filter(file=>file.endsWith('.track')).map(file=>{
  const {name,canonical}=parseExport(fs.readFileSync(path.join(root,file),'utf8').trim());
  const key=path.basename(file,'.track');
  return {key,name,id:crypto.createHash('sha256').update(canonical).digest('hex'),
    physics:key==='summer1'?'.physics.json':'.geometry/'+key+'.json',
    checkpoint:key==='summer1'?'current.json':'checkpoints/'+key+'.json'};
});
