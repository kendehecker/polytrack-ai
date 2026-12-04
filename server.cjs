const {spawn}=require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '.runtime');
const game = require('./.runtime/serve.cjs').createServer().listeners('request')[0];
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  .replace('</head>', '<script defer src="/driver-ui.js"></script></head>')
  .replace('<script defer src="lab-analytics.js?v=1.9.1"></script>', '');
const native = fs.readFileSync(path.join(root, 'main.bundle.js'), 'utf8');
const opacity = 't.car.setOpacity(i)';
if (native.split(opacity).length !== 2) throw Error('Unsupported PolyTrack ghost renderer');
const spectatorFrame='l!=n&&t.car.setCarState(n,n.frames!=t.car.getTime().numberOfFrames&&n.frames!=t.car.getTime().numberOfFrames+1)';
if(native.split(spectatorFrame).length!==2)throw Error('Unsupported PolyTrack spectator renderer');
const renderer = native.replace(opacity, 't.car.setOpacity(Math.min(.48,i))').replace(spectatorFrame,
  'l!=n&&(window.PolyTrackLab?.driverSpectatorFrame?.(n.frames,n.finishFrames),t.car.setCarState(n,n.frames!=t.car.getTime().numberOfFrames&&n.frames!=t.car.getTime().numberOfFrames+1))');
const tracks=require('./tracks.cjs');
const routes = {'/': ['text/html', 'home.html'], '/driver-ui.js': ['text/javascript','driver-ui.js'],
  '/current.json':['application/json','current.json']};
routes['/summer1-tas.json']=['application/json','local-models/summer1-tas.json'];
for(const {checkpoint} of tracks) routes['/'+checkpoint]=['application/json',checkpoint];
const jobs=new Map();
function comparison(track){
  try{
    const board=JSON.parse(fs.readFileSync(path.join(root,'snapshots','leaderboards',track.id+'.json')));
    const model=JSON.parse(fs.readFileSync(path.join(__dirname,track.checkpoint)));
    const frames=model.ghost.frames;
    const faster=board.entries.filter(row=>row.timeMs<frames).length;
    const exact=faster<board.entries.length||board.entries.length===board.total;
    return {rank:faster+1,total:board.total,exact,capturedAt:board.capturedAt,
      topPercent:(faster+1)/board.total*100};
  }catch{return null;}
}
function json(res,status,body){
  res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'}).end(JSON.stringify(body));
}
http.createServer((req,res) => {
  let u, decoded;
  try {u=new URL(req.url,'http://localhost').pathname;decoded=decodeURIComponent(u);}
  catch {res.writeHead(400).end();return;}
  const endpoint=u.match(/^\/driver\/(rank|train)\/([a-z0-9]+)$/);
  if(endpoint){
    const track=tracks.find(item=>item.key===endpoint[2]);
    if(!track)return json(res,404,{error:'Unknown track'});
    if(endpoint[1]==='rank'&&req.method==='GET')return json(res,200,comparison(track));
    if(endpoint[1]==='train'&&req.method==='GET')return json(res,200,jobs.get(track.key)||{status:'idle'});
    if(endpoint[1]!=='train'||req.method!=='POST')return json(res,405,{error:'Unsupported request'});
    if(!['127.0.0.1:8179','localhost:8179'].includes(req.headers.host)||
      req.headers.origin!=='http://'+req.headers.host)return json(res,403,{error:'Open the local race menu to train'});
    const temperature=Number(new URL(req.url,'http://localhost').searchParams.get('temperature')??NaN);
    if(!Number.isFinite(temperature)||temperature<0||temperature>2)return json(res,400,{error:'Invalid temperature'});
    if(jobs.get(track.key)?.status==='running'||fs.existsSync(path.join(__dirname,track.checkpoint+'.lock')))
      return json(res,409,{error:'This track is already training'});
    const child=spawn(process.execPath,['train.cjs','32',track.key],{cwd:__dirname,stdio:'ignore',
      env:{...process.env,POLYTRACK_TEMPERATURE:String(temperature)}});
    jobs.set(track.key,{status:'running'});
    child.once('error',()=>jobs.set(track.key,{status:'failed'}));
    child.once('exit',code=>jobs.set(track.key,{status:code===0?'finished':'failed'}));
    return json(res,202,{status:'running'});
  }
  if (!['GET','HEAD'].includes(req.method)) {res.writeHead(405).end();return;}
  if(u==='/driver-tracks.json'){res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(tracks));return;}
  if (u === '/index.html' || u === '/main.bundle.js') {
    res.setHeader('content-type',u.endsWith('html')?'text/html':'text/javascript');
    res.end(u.endsWith('html')?html:renderer);return;
  }
  if (!routes[u]) {
    if (decoded.split('/').some(s=>s.startsWith('.'))) {res.writeHead(404).end();return;}
    return game(req,res);
  }
  const [mime,file] = routes[u];
  fs.readFile(path.join(__dirname,file),(error,body)=>{
    if(error){res.writeHead(404).end();return;}
    res.writeHead(200,{'content-type':mime,'cache-control':'no-store'}).end(body);
  });
}).listen(8179,'127.0.0.1',()=>console.log('PolyTrack Driver on http://127.0.0.1:8179/'));
