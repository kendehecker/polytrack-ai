'use strict';
window.polytrackModConfiguration={modName:'Summer Ghost Race',author:'kendehecker'};
window.PolyTrackAI={
  mount(api){
    const controls=document.getElementById('ai-controls');
    const status=document.getElementById('ai-status');
    const parameters=new URLSearchParams(location.search);
    const track=parameters.get('track')||'summer1';
    const custom=track==='nordschleife';
    if(!custom&&!/^(summer[1-7]|winter[1-5]|desert[1-5])$/.test(track)){
      status.textContent='Unknown official track.';
      return;
    }
    const encoded=track==='summer1'&&parameters.get('model')==='tas-512x8';
    const tas=track==='summer1'&&parameters.get('model')==='tas';
    const variant=parameters.get('model');
    const sensor=(track==='summer1'&&['sensor-specialist','sensor-general'].includes(variant)) ||
      (custom&&variant==='sensor-specialist');
    const watch=sensor||parameters.get('mode')==='watch';
    const solo=!sensor&&parameters.get('mode')==='solo';
    const menu=new URL('../',location.href);
    menu.searchParams.set('track',track);
    const filter=parameters.get('filter');
    if(['summer','winter','desert'].includes(filter))menu.searchParams.set('filter',filter);
    controls.querySelector('a').href=menu.href;
    if(track==='summer1'&&!watch){
      const race=new URL(location.href);
      race.searchParams.delete('mode');
      if(tas)race.searchParams.delete('model');
      else race.searchParams.set('model','tas');
      const modelLink=document.createElement('a');
      modelLink.href=race.href;
      modelLink.textContent=tas?'Race normal model':'Race TAS ghost';
      modelLink.title='Starts a new Summer 1 race';
      controls.querySelector('a').after(modelLink);
    }
    const get=async url=>{
      const response=await fetch(url);
      if(!response.ok)throw Error('Could not load '+url);
      return response;
    };
    let raceEntered=false, launched=false;
    const ui=document.getElementById('ui');
    const back=()=>location.replace(menu.href);
    const observer=new MutationObserver(()=>{
      if(!launched)return;
      if(ui.querySelector(':scope > .game-ui'))raceEntered=true;
      else if(raceEntered&&ui.querySelector(':scope > .menu-ui')){
        observer.disconnect();
        back();
      }
    });
    observer.observe(ui,{childList:true});
    if(watch)ui.addEventListener('click',event=>{
      const button=event.target.closest?.('button');
      if(!button||(!button.closest('.preview-toolbar-ui')?.contains(button)&&button.textContent.trim()!=='Exit Watch'))return;
      if(!button.querySelector('img[src$="back.svg"]')&&button.textContent.trim()!=='Exit Watch')return;
      event.preventDefault();event.stopImmediatePropagation();back();
    },true);
    async function loadModel(){
      if (solo) return null;
      if (sensor) return get('../experiments/'+track+'-'+variant.slice('sensor-'.length)+'.json').then(r=>r.json());
      if (custom) return get('../experiments/nordschleife-tas.json').then(r=>r.json());
      if (!encoded) return get('../weights/'+track+(tas?'-tas':'')+'.json').then(r=>r.json());
      const [network]=await Promise.all([
        get('../weights/summer1-tas-512x8.json').then(r=>r.json()),
        import('../tas-network.js')
      ]);
      const rows=globalThis.PolyTrackTASNetwork.toReplayRows(network);
      return {frames:network.frames,weights:rows.map(row=>row.map(at=>({at})))};
    }
    async function loadTrack(){
      if(!custom)return get('./tracks/official/'+track+'.track').then(r=>r.text());
      const source='https://raw.githubusercontent.com/StaticQuasar931/PolyTrack-Lab/35105229e5ac73cdbc470cae34b06e6e3bbad086/extra-tracks/track-data/polytrackcodes/n-rburgring-nordschleife.track';
      const bytes=await (await get(source)).arrayBuffer();
      const expected='351b6a82b93b564e8ab31643e4d7a5ce0f6cfe6f2d6939da8c23154201eccccb';
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
        byte=>byte.toString(16).padStart(2,'0')).join('');
      if(digest!==expected)throw Error('Nordschleife course version mismatch.');
      return new TextDecoder().decode(bytes).trim();
    }
    Promise.all([
      loadTrack(),
      loadModel()
    ]).then(([code,model])=>{
      if(model)model.name=sensor?(variant==='sensor-specialist'?(custom?'Nordschleife sensor specialist':'Summer 1 sensor specialist'):'General sensor driver'):custom?'Nordschleife TAS':encoded?'Summer 1 TAS · 512×8':tas?'Summer 1 TAS Ghost':'PolyTrack AI Ghost';
      const start=()=>{
        if(!ui.querySelector(':scope > .menu-ui:not(.loading-screen), :scope > .game-ui'))return;
        ready.disconnect();
        setTimeout(()=>{
          try{
            api.race(code,model,watch,solo);
            launched=true;
            status.textContent=solo?'Solo practice':sensor
              ? model.name+' · DNF · Checkpoint '+model.checkpoint
              : model.name+' · '+(model.frames/1000).toFixed(3)+' s';
            controls.dataset.ready='true';
          }catch(error){status.textContent=error.message;}
        },650);
      };
      const ready=new MutationObserver(start);
      ready.observe(ui,{childList:true,subtree:true});
      start();
    }).catch(error=>{status.textContent=error.message;});
  }
};
