(() => {
  const params=new URLSearchParams(location.search);
  const key=params.get('track')||'summer1';
  const mode=params.get('drive');
  const tas=key==='summer1'&&params.get('model')==='tas';
  if (!['race','watch','solo'].includes(mode)) return;
  const notice = document.createElement('aside');
  notice.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:100000;background:#142b46eb;color:white;padding:8px 12px;font:14px system-ui;border-radius:7px';
  const back = document.createElement('a');
  const menuURL = new URL('/',location.origin);
  menuURL.searchParams.set('track',key);
  const filter=params.get('filter');
  if(['summer','winter','desert'].includes(filter))menuURL.searchParams.set('filter',filter);
  const returnToMenu=()=>location.replace(menuURL.href);
  back.href=menuURL.href;
  back.textContent='Back to AI menu';
  back.style.color='#9fe7ff';
  back.addEventListener('click',event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    returnToMenu();
  });
  const status=document.createElement('span');
  notice.append(back,status);document.body.append(notice);
  status.textContent=' · Loading track…';
  let modelReplay;
  if(mode!=='solo'){
    const toggle=document.createElement('button');
    toggle.type='button';
    toggle.textContent='AI inputs';
    toggle.style.cssText='margin-left:10px;cursor:pointer;border:1px solid #91b6c9;border-radius:4px;background:#1d3953;color:white;padding:3px 7px';
    const panel=document.createElement('div');
    panel.id='driver-inputs';
    panel.style.cssText='display:flex;gap:5px;margin-top:8px';
    const keys=['↑ Gas','→ Right','↓ Brake','← Left','↺ Reset'].map((label,index)=>{
      const tile=document.createElement('span');
      tile.textContent=label;
      tile.style.cssText='padding:3px 6px;border-radius:4px;border:1px solid #7a98ac';
      panel.append(tile);
      return {tile,bit:1<<index};
    });
    let mask=0,visible=false;
    try{visible=localStorage.getItem('driver-show-inputs')==='true';}catch{}
    function paint(){
      panel.style.display=visible?'flex':'none';
      toggle.setAttribute('aria-expanded',String(visible));
      if(!visible)return;
      for(const {tile,bit} of keys){
        tile.style.background=mask&bit?'#a8efcc':'#1d3953';
        tile.style.color=mask&bit?'#132c22':'white';
      }
    }
    toggle.setAttribute('aria-controls',panel.id);
    toggle.onclick=()=>{
      visible=!visible;
      try{localStorage.setItem('driver-show-inputs',String(visible));}catch{}
      paint();
    };
    // Leave driving keys with the game, including after clicking the toggle.
    toggle.addEventListener('pointerup',()=>toggle.blur());
    notice.append(toggle,panel);
    paint();
    function showFrame(tick,finished=false){
      const inputs=modelReplay.getFrame(Math.max(0,tick));
      const next=finished?0:['up','right','down','left','reset'].reduce(
        (value,key,index)=>value|(inputs[key]?1<<index:0),0);
      if(next!==mask){mask=next;paint();}
    }
    if(mode==='watch')window.PolyTrackLab.driverSpectatorFrame=(frame,finish)=>{
      if(modelReplay)showFrame(frame-1,finish!=null);
    };
    const send=Worker.prototype.postMessage;
    const ghostCars=new WeakMap();
    Worker.prototype.postMessage=function(message,...args){
      if(mode==='race'&&modelReplay&&message?.messageType===3&&message.carRecording&&message._labPhysicsMode==='stock'){
        if(!ghostCars.has(this)){
          ghostCars.set(this,new Set());
          this.addEventListener('message',({data})=>{
            const cars=ghostCars.get(this);
            if(!cars.size||data?.messageType!==10)return;
            const frames=data.carStateBuffers;
            for(let j=frames.length-1;j>=0;j--){
              const bytes=new DataView(frames[j]);
              if(bytes.byteLength<112||!cars.has(bytes.getUint32(0,true)))continue;
              const flags=bytes.getUint8(11);
              const tick=bytes.getUint16(4,true)+65536*bytes.getUint8(6);
              showFrame(tick-1,Boolean(flags&2));
              break;
            }
          });
        }
        ghostCars.get(this).add(message.carId);
      }
      if(message?.messageType===4&&ghostCars.get(this)?.delete(message.carId)){mask=0;paint();}
      return send.call(this,message,...args);
    };
  }
  const nativeUI=document.getElementById('ui');
  // Stock spectator Back can launch a regular race instead of returning to the launcher.
  if(mode==='watch')nativeUI.addEventListener('click',event=>{
    const button=event.target.closest?.('button');
    if(!button)return;
    const label=button.textContent.trim();
    const spectatorBack=button.closest('.preview-toolbar-ui')&&button.querySelector('img[src$="back.svg"]');
    if(!spectatorBack&&!/^Exit Watch$/i.test(label))return;
    event.preventDefault();
    event.stopImmediatePropagation();
    returnToMenu();
  },true);
  let enteredGame=false;
  const exitObserver=new MutationObserver(()=>{
    if(nativeUI.querySelector(':scope > .game-ui'))enteredGame=true;
    else if(enteredGame&&nativeUI.querySelector(':scope > .menu-ui')){
      exitObserver.disconnect();
      returnToMenu();
    }
  });
  exitObserver.observe(nativeUI,{childList:true});
  let started=false;
  async function start(){
    if(started) return;
    const lab=window.PolyTrackLab;
    if(!lab?.getCourseThree?.() || !document.querySelector('#ui>.menu-ui:not(.loading-screen) .main-buttons-container:not(.hidden) .lab-home-button')) return;
    started=true;
    observer.disconnect();
    try {
      const get=async url=>{const r=await fetch(url);if(!r.ok)throw Error('Missing '+url);return r;};
      const tracks=await (await get('/driver-tracks.json')).json();
      const track=tracks.find(t=>t.key===key);
      if(!track)throw Error('Unknown track');
      const trackId=track.id;
      const code=await (await get('/tracks/official/'+key+'.track')).text();
      if(mode==='solo') lab.playTrackCode(code,trackId);
      else {
        const model=await (await get(tas?'/summer1-tas.json':'/'+track.checkpoint)).json();
        const replay=lab.decodePublicReplay(model.ghost);
        modelReplay=replay.recording;
        lab.ensureGhostsVisible();
        if(mode==='race') lab.raceTrackCode(code,[replay],trackId);
        else lab.watchTrackCode(code,[replay],trackId);
      }
      status.textContent=mode==='race'?(tas?' · You vs TAS model':' · You vs model'):mode==='watch'?' · Watching model':' · Solo practice';
    } catch(e){status.textContent=' · '+e.message;}
  }
  const observer=new MutationObserver(start);
  observer.observe(document.getElementById('ui'),{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  window.addEventListener('polytrack-lab-runtime-ready',start,{once:true});
  start();
})();
