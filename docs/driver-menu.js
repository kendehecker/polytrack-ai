'use strict';
const query = new URLSearchParams(location.search);
const filters = [...document.querySelectorAll('[data-filter]')];
const cards = new Map();
const trackList = document.getElementById('tracks');
const lap = document.getElementById('lap');
const rank = document.getElementById('rank');
const modes = [...document.querySelectorAll('[data-mode]')];
const thumbnail = key => './game/tracks/official/thumbnails/'+key+'.png';
const seconds = ms => (ms/1000).toFixed(3)+' s';
const groups = ['summer','winter','desert'];
let filter = groups.includes(query.get('filter')) ? query.get('filter') : '';
let selected;
const showRank = document.getElementById('show-rank');
const rankPreference = 'polytrack.showRank';
try { showRank.checked = localStorage.getItem(rankPreference)==='true'; } catch {}
showRank.onchange = () => {
  try { localStorage.setItem(rankPreference,String(showRank.checked)); } catch {}
  refreshRank();
};

function refreshRank() {
  const comparison = selected?.rank;
  rank.hidden = !showRank.checked || !comparison;
  if (rank.hidden) {
    rank.textContent = '';
    return;
  }
  const {place,total,date} = comparison;
  const percentile = (100*(1-place/total)).toFixed(6).replace(/0+$/,'').replace(/\.$/,'');
  rank.textContent = 'Would place #'+place.toLocaleString()+' of '+total.toLocaleString()+
    ' · '+percentile+'th percentile · '+date+' snapshot';
}

function gameLink(key, mode, tas=false) {
  const params = new URLSearchParams({track:key});
  if (mode!=='race') params.set('mode',mode);
  if (filter) params.set('filter',filter);
  if (tas) params.set('model','tas');
  return './game/?'+params;
}
function show(track) {
  selected=track;
  for (const [key,card] of cards) card.setAttribute('aria-pressed',String(key===track.key));
  document.getElementById('track-name').textContent=track.name;
  document.getElementById('preview').src=thumbnail(track.key);
  lap.textContent=seconds(track.frames)+' best lap · '+track.trials.toLocaleString()+' trials';
  refreshRank();
  for (const link of document.querySelectorAll("[data-tas]"))link.href=gameLink("summer1",link.dataset.tas,true);
  for (const link of modes) {
    link.href=gameLink(track.key,link.dataset.mode);
    if (link.dataset.mode==='race') link.textContent=track.key==='summer1'?'Race normal model':'Race model';
  }
  document.getElementById('weights').href='./weights/'+track.key+'.json';
  const params=new URLSearchParams({track:track.key});
  if (filter) params.set('filter',filter);
  history.replaceState(null,'','?'+params);
}
function applyFilter(tracks) {
  for (const button of filters) button.setAttribute('aria-pressed',String(button.dataset.filter===filter));
  for (const [key,card] of cards) card.hidden=!key.startsWith(filter);
  const track=selected?.key.startsWith(filter)?selected:tracks.find(entry=>entry.key.startsWith(filter));
  if(track)show(track);
}
function cardFor(track) {
  const button=document.createElement('button');
  button.type='button';
  button.className='card';
  const image=document.createElement('img');
  image.src=thumbnail(track.key);
  image.alt='';
  image.loading='lazy';
  const caption=document.createElement('span');
  caption.className='caption';
  const name=document.createElement('span');
  name.textContent=track.name;
  const duration=document.createElement('span');
  duration.className='time';
  duration.textContent=seconds(track.frames);
  caption.append(name,duration);
  button.append(image,caption);
  button.onclick=()=>show(track);
  return button;
}
async function get(path){
  const response=await fetch(path);
  if(!response.ok)throw Error(path+' is unavailable');
  return response.json();
}
get('./tracks.json').then(tracks=>{
  for(const track of tracks) {
    const [,group,number]=track.key.match(/^([a-z]+)(\d+)$/);
    track.name=group[0].toUpperCase()+group.slice(1)+' '+number;
    track.order=groups.indexOf(group)*10+Number(number);
  }
  tracks.sort((a,b)=>a.order-b.order);
  for(const track of tracks){
    const card=cardFor(track);
    cards.set(track.key,card);
    trackList.append(card);
  }
  selected=tracks.find(track=>track.key===query.get('track'));
  for(const button of filters)button.onclick=()=>{filter=button.dataset.filter;applyFilter(tracks);};
  applyFilter(tracks);
}).catch(()=>{lap.textContent='Track list could not load.';});
const tas=document.getElementById('tas-lap');
get('./weights/summer1-tas.json').then(model=>{
  tas.textContent=seconds(model.frames)+' best lap · '+model.trials.toLocaleString()+' experiments';
}).catch(()=>{tas.textContent='TAS lap time unavailable.';});
