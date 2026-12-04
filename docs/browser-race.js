'use strict';

const canvas = document.getElementById('race-canvas');
const statusLine = document.getElementById('race-status');
const clock = document.getElementById('race-clock');
const ghostClock = document.getElementById('ghost-clock');
const startButton = document.getElementById('race-start');
const fullButton = document.getElementById('race-fullscreen');
const race = RacePhysics;
const gl = canvas.getContext('webgl', {alpha:false, antialias:true});
let weights;
let player = race.fresh(), ghost = race.fresh();
let tick = 0, ghostFinish = 0, playerFinish = 0, countdown = 0;
let active = false, goAt = 0;
const keys = new Set();
const screen = document.getElementById('browser-race');
fullButton.hidden = !document.fullscreenEnabled;
fullButton.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await screen.requestFullscreen();
  } catch { statusLine.textContent = 'Fullscreen unavailable on this device.'; }
};

function start() {
  if (!weights || !gl) return;
  player=race.fresh(); ghost=race.fresh();
  tick=0; ghostFinish=0; playerFinish=0;
  countdown=3;
  goAt=performance.now()+3000;
  active=true;
  clock.textContent='0.000';
  startButton.textContent='Restart race';
  canvas.focus({preventScroll:true});
}
startButton.onclick=start;
const kbd={ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',
  ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'};
window.addEventListener('keydown',event=>{
  if (!screen.contains(document.activeElement)) return;
  if (event.code==='KeyR' && !event.repeat) start();
  const control=kbd[event.code];
  if (!control) return;
  event.preventDefault();
  if (!active && control==='gas' && !event.repeat) start();
  keys.add(event.code);
});
window.addEventListener('keyup',event=>keys.delete(event.code));
window.addEventListener('blur',()=>keys.clear());
for (const button of document.querySelectorAll('[data-drive]')) {
  const code='touch-'+button.dataset.drive;
  button.addEventListener('pointerdown',event=>{
    button.setPointerCapture(event.pointerId);
    if (!active && button.dataset.drive==='gas') start();
    keys.add(code);
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture'])
    button.addEventListener(type,()=>keys.delete(code));
}
const held = control => keys.has('touch-'+control)
  || Object.keys(kbd).some(code=>kbd[code]===control && keys.has(code));
const seconds = frames => (frames/60).toFixed(3);

function simulate() {
  if (!active || countdown) return;
  tick++;
  if (!ghostFinish) {
    const {steer,throttle,brake}=race.pilot(ghost,weights);
    race.advance(ghost,steer,throttle,brake,1/60);
    if (ghost.s>=race.length) ghostFinish=tick;
  }
  if (!playerFinish) {
    race.advance(player,Number(held('right'))-Number(held('left')),Number(held('gas')),Number(held('brake')),1/60);
    if (player.s>=race.length) playerFinish=tick;
  }
  clock.textContent=seconds(playerFinish||tick);
  if (playerFinish) {
    statusLine.textContent=ghostFinish && playerFinish>ghostFinish
      ? 'Ghost wins by '+seconds(playerFinish-ghostFinish)+' s'
      : ghostFinish && playerFinish===ghostFinish ? 'Tie'
      : 'You beat the ghost';
    if (ghostFinish) active=false;
  } else if (ghostFinish) {
    statusLine.textContent='Ghost finished · Keep driving';
  }
}

function renderer() {
  const vertex=`
    attribute vec3 position, color;
    uniform vec3 eye, rightAxis, upAxis, forwardAxis;
    uniform float aspect;
    varying vec3 paint;
    varying float depth;
    void main(){
      vec3 p=position-eye;
      float z=dot(p,forwardAxis);
      depth=z;
      paint=color;
      gl_Position=vec4(dot(p,rightAxis)*1.62/aspect, dot(p,upAxis)*1.62, 1.001*z-.28, z);
    }`;
  const fragment=`
    precision mediump float;
    varying vec3 paint;
    varying float depth;
    uniform float opacity;
    void main(){
      float fog=smoothstep(75.0,240.0,depth);
      gl_FragColor=vec4(mix(paint,vec3(.60,.75,.80),fog),opacity);
    }`;
  function shader(type,source) {
    const s=gl.createShader(type);
    gl.shaderSource(s,source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  const program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const position=gl.getAttribLocation(program,'position'), color=gl.getAttribLocation(program,'color');
  gl.enableVertexAttribArray(position); gl.enableVertexAttribArray(color);
  const uniforms=Object.fromEntries(['eye','rightAxis','upAxis','forwardAxis','aspect','opacity'].map(k=>[k,gl.getUniformLocation(program,k)]));
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(.60,.75,.80,1);
  const staticBuffer=gl.createBuffer(), carBuffer=gl.createBuffer(), vertices=[];
  function quad(v,a,b,c,d,paint) {
    for (const point of [a,b,c,a,c,d]) v.push(...point,...paint);
  }
  const at=(point,offset,y)=>[point.x+offset*Math.cos(point.angle),y,point.z-offset*Math.sin(point.angle)];
  const asphalt=[.20,.24,.28], curbColors=[[.95,.43,.21],[.92,.93,.87]];
  quad(vertices,[-320,-.12,-320],[-320,-.12,320],[320,-.12,320],[320,-.12,-320],[.31,.47,.40]);
  for (let i=0;i<race.points.length-1;i++) {
    const a=race.section(race.points[i].s), b=race.section(race.points[i+1].s), edge=race.halfRoad;
    quad(vertices,at(a,-edge,0),at(a,edge,0),at(b,edge,0),at(b,-edge,0),asphalt);
    for (const side of [-1,1]) {
      quad(vertices,at(a,edge*side,.025),at(a,(edge+.55)*side,.025),
        at(b,(edge+.55)*side,.025),at(b,edge*side,.025),curbColors[Math.floor(i/3)%2]);
    }
    if (i%18<7) quad(vertices,at(a,-.055,.03),at(a,.055,.03),at(b,.055,.03),at(b,-.055,.03),[.66,.71,.69]);
  }
  const finish=race.section(0), after=race.section(.8);
  for(let j=0;j<14;j++){
    const a=-race.halfRoad+j*2*race.halfRoad/14, b=a+2*race.halfRoad/14;
    quad(vertices,at(finish,a,.04),at(finish,b,.04),at(after,b,.04),at(after,a,.04),
      j%2?[.92,.96,.94]:[.12,.14,.17]);
  }
  function box(v,points,paint) {
    const faces=[[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
    for (const [i,face] of faces.entries()) {
      const shade=[.55,1,.71,.84,.68,.76][i];
      quad(v,...face.map(k=>points[k]),paint.map(x=>x*shade));
    }
  }
  function body(v,x,z,angle,w,l,y,h,paint) {
    const sin=Math.sin(angle), cos=Math.cos(angle), corners=[[-w,-l],[w,-l],[w,l],[-w,l]];
    const points=[y,y+h].flatMap(level=>corners.map(([dx,dz])=>[x+dx*cos+dz*sin,level,z-dx*sin+dz*cos]));
    box(v,points,paint);
  }
  for(let i=0;i<race.points.length-1;i+=7){
    const p=race.section(race.points[i].s);
    for(const sign of [-1,1]){
      const [x,,z]=at(p,(race.halfRoad+3)*sign,0);
      body(vertices,x,z,p.angle,.16,.16,0,.85,sign===1?[.92,.55,.26]:[.83,.91,.89]);
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,staticBuffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
  function bind(buffer) {
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.vertexAttribPointer(position,3,gl.FLOAT,false,24,0);
    gl.vertexAttribPointer(color,3,gl.FLOAT,false,24,12);
  }
  function car(carState,paint,opacity) {
    const {x,z,angle}=race.position(carState);
    const v=[];
    body(v,x,z,angle,.91,1.72,.16,.54,paint);
    body(v,x-.26*Math.sin(angle),z-.26*Math.cos(angle),angle,.68,.74,.7,.4,[.25,.38,.48]);
    bind(carBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.DYNAMIC_DRAW);
    gl.uniform1f(uniforms.opacity,opacity);
    gl.drawArrays(gl.TRIANGLES,0,v.length/6);
  }
  function view() {
    const ratio=Math.min(devicePixelRatio||1,1.6);
    const w=Math.max(1,Math.round(canvas.clientWidth*ratio)), h=Math.max(1,Math.round(canvas.clientHeight*ratio));
    if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
    gl.viewport(0,0,w,h);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const p=race.position(player);
    const sin=Math.sin(p.angle),cos=Math.cos(p.angle),down=.32, flat=Math.sqrt(1-down*down);
    gl.uniform3f(uniforms.eye,p.x-7.8*sin,4.35,p.z-7.8*cos);
    gl.uniform3f(uniforms.rightAxis,cos,0,-sin);
    gl.uniform3f(uniforms.upAxis,down*sin,flat,down*cos);
    gl.uniform3f(uniforms.forwardAxis,flat*sin,-down,flat*cos);
    gl.uniform1f(uniforms.aspect,w/h);
    gl.disable(gl.BLEND);
    bind(staticBuffer);
    gl.uniform1f(uniforms.opacity,1);
    gl.drawArrays(gl.TRIANGLES,0,vertices.length/6);
    car(player,[1,.63,.25],1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    car(ghost,[.32,.93,.84],.48);
    gl.depthMask(true);
  }
  return view;
}

if (!gl) {
  statusLine.textContent='WebGL is unavailable on this device or disabled by its browser settings.';
} else {
  try {
    const render=renderer();
    let last=performance.now(), debt=0;
    function frame(now) {
      if (active && countdown) {
        countdown=Math.max(0,Math.ceil((goAt-now)/1000));
        statusLine.textContent=countdown?String(countdown):'Go!';
      }
      debt+=Math.min(.1,(now-last)/1000);
      last=now;
      while(debt>=1/60){simulate();debt-=1/60;}
      render();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    fetch('./browser-ghost.json').then(response=>{
      if (!response.ok) throw Error('Ghost checkpoint unavailable');
      return response.json();
    }).then(data=>{
      weights=data.weights;
      ghostClock.textContent=seconds(data.frames)+' s';
      startButton.disabled=false;
      statusLine.textContent='Ready to race';
    }).catch(error=>{statusLine.textContent=error.message;});
  } catch (error) {
    statusLine.textContent='Couldn’t initialize the 3D race.';
    console.error(error);
  }
}
