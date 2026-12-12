(() => {
'use strict';
const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)];
const clamp=(v,l=0,h=1)=>Math.min(h,Math.max(l,v));
const ease=t=>t*t*(3-2*t);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let still=reduced.matches;
const panels=all('section'), scenes=all('section>.scene'), poses=all('.carPose'), nav=all('.ticks button');
const title=$('.title'), gallery=$('#showroom'), environment=$('.environment'), foot=$('.heroFoot');
const tunnel=$('.tunnel'), windCanvas=$('#wind'), interior=$('.interior'), dash=$('.dash'), race=$('.racing'), start=$('.start');
const wind=window.createWind(windCanvas), fog=window.createMist($('#mist'));
const art=$('.preview img'), mask=$('#menu'), specs=$('#specs');
const motor=window.RSMotor, sound=$('.sound'), gas=$('#press'), startButton=$('.launch'), revDisplay=$('.readout strong');
const slider=$('#velocity'), drs=$('#drs'), lamps=all('.tree i'), speedOut=$('.windTools output');
const heroLinks=all('.heroControls button,.heroFoot>*'), aeroLinks=all('.aeroHead>div,.windTools>*');
let step=0,page=0,H=0,W=0,dirty=true,slide=0,serial=0,pressStart=null,part=0;
let mx=0,my=0,px=0,py=0,revving=false,drag=0,drsOpen=false;
let slideTween=null,swipe=null,windBox={},introDone=false,soundWasOn=false;
let game='ready',startTime=0,flashAt=0,reactionTime=0,gear=0,gameRpm=0;
const transforms=(node,x=0,y=0,z=1)=>node.style.transform='translate3d('+x+'px,'+y+'px,0) scale('+z+')';
const center=(node,x=0,y=0,z=1)=>node.style.transform='translate(-50%,-50%) translate3d('+x+'px,'+y+'px,0) scale('+z+')';
const labels=nav.map(n=>n.getAttribute('aria-label'));
function loadView(i){
  const pose=poses[i], name=pose.dataset.model;
  let img=pose.querySelector('img');
  if(!img){
    img=new Image();
    img.alt='Porsche 911 GT3 RS. '+labels[i];img.draggable=false;
    img.sizes='(max-width:760px) 100vw, '+[75,76,68,64][i]+'vw';
    img.srcset=[1100,1920,3840].map(w=>'media/'+name+'-'+w+'.webp '+w+'w').join(',');
    img.src='media/'+name+'-1920.webp';
    pose.prepend(img);
  }
  if(!pose.querySelector('.reflection')){
    const mirror=img.cloneNode();mirror.alt='';mirror.className='reflection';mirror.removeAttribute('fetchpriority');
    pose.append(mirror);
  }
  return img;
}
function trails(selector,count){
  const root=$(selector);
  for(let i=0;i<count;i++){
    const s=document.createElement('i');
    s.style.cssText='top:'+(18+Math.random()*65)+'%;width:'+(20+Math.random()*62)+'%;height:'+(i%6===0?2:1)+'px';
    root.append(s);
  }
  return [...root.children];
}
const streaks=trails('.streaks',25), rush=trails('#rush',42);
function sweep(direction){
  if(still)return;
  gsap.fromTo(streaks,{x:direction<0?-W:W,opacity:0},{keyframes:[{opacity:()=>Math.random()*.38,duration:.12},{opacity:0,duration:.28}],x:direction<0?W:-W,duration:.4,stagger:{amount:.17,from:'random'},ease:'power2.inOut',overwrite:true});
}
const orbit={a:50},angles=[50,90,145,360];
let viewer,slideMotion;
const orbitTo=(value,quick=false)=>{
  slideMotion?.kill();
  if(still)orbit.a=value;
  else slideMotion=gsap.to(orbit,{a:value,duration:quick?.75:1.55,ease:quick?'power3.out':'power3.inOut'});
};
function mark(i){
  slide=i;
  nav.forEach((b,j)=>b.setAttribute('aria-current',String(j===i)));
  $('.current').textContent='0'+(i+1);
}
function select(next,direction=1){
  const k=(next+4)%4;
  mark(k);
  let move=(angles[k]-orbit.a)%360;
  if(move>180)move-=360;
  if(move< -180)move+=360;
  orbitTo(orbit.a+move);
  if(!viewer){
    loadView(k);
    poses.forEach((p,i)=>p.classList.toggle('active',k===i));
  }
}
$('.prev').onclick=()=>select(slide-1,-1);
$('.next').onclick=()=>select(slide+1);
nav.forEach((b,i)=>b.onclick=()=>select(i));
gallery.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;
  slideMotion?.kill();
  swipe={x:e.clientX,y:e.clientY,id:e.pointerId,angle:orbit.a,t:performance.now(),last:e.clientX,velocity:0};
  gallery.setPointerCapture(e.pointerId);
});
gallery.addEventListener('pointermove',e=>{
  if(!swipe||swipe.id!==e.pointerId||!viewer)return;
  const t=performance.now(),x=e.clientX;
  if(Math.abs(x-swipe.x)>4)document.documentElement.classList.add('dragged');
  swipe.velocity=(swipe.last-x)/Math.max(5,t-swipe.t);swipe.last=x;swipe.t=t;
  orbit.a=swipe.angle+(swipe.x-x)*298/W;
});
function releaseOrbit(e){
  if(!swipe||swipe.id!==e.pointerId)return;
  const dx=e.clientX-swipe.x;
  if(viewer){
    let target=orbit.a;
    if(performance.now()-swipe.t<85)target+=clamp(swipe.velocity*54000/W,-78,78);
    orbitTo(target,true);
    const distances=angles.map(a=>Math.abs(((a-target)%360+540)%360-180));
    mark(distances.indexOf(Math.min(...distances)));
  }else if(Math.abs(dx)>30)select(slide-Math.sign(dx));
  swipe=null;
}
gallery.addEventListener('pointerup',releaseOrbit);
gallery.addEventListener('pointercancel',()=>swipe=null);
addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'||still)return;
  mx=e.clientX/W-.5;my=e.clientY/H-.5;
},{passive:true});
document.documentElement.addEventListener('pointerleave',()=>{mx=my=0});
for(const button of all('.magnet')){
  button.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch'||still)return;
    const r=button.getBoundingClientRect();
    gsap.to(button,{x:(e.clientX-r.left-r.width/2)*.35,y:(e.clientY-r.top-r.height/2)*.35,duration:.28,overwrite:'auto'});
  });
  button.addEventListener('pointerleave',()=>gsap.to(button,{x:0,y:0,duration:.55,ease:'elastic.out(1,.5)'}));
}
// Dialogs preserve focus and never take over scrolling while closed.
function show(d){
  release();
  if(d.open)return;
  d.showModal();d.scrollTop=0;
  if(!still){
    gsap.fromTo(d,{clipPath:'polygon(0 100%,100% 100%,100% 100%,0 100%)'},{clipPath:'polygon(0 0%,100% 0%,100% 100%,0 100%)',ease:'power4.inOut',duration:.58,overwrite:true});
    gsap.fromTo(d.querySelectorAll('nav a,article h2,dl div'),{y:26,opacity:0},{y:0,opacity:1,stagger:.042,duration:.56,ease:'power3.out',delay:.23,overwrite:true});
    gsap.fromTo(d.querySelector('.preview,.specArt'),{scale:1.12,opacity:0},{scale:1,opacity:1,duration:1,ease:'power3.out',delay:.25,overwrite:true,clearProps:'opacity,transform'});
  }
}
function hide(d,then){
  if(!d.open)return;
  const done=()=>{d.close();if(then)then()};
  if(still)return done();
  gsap.to(d,{clipPath:'polygon(0 0%,100% 0%,100% 0%,0 0%)',duration:.38,ease:'power3.inOut',overwrite:true,onComplete:done});
}
$('.menuToggle').onclick=()=>show(mask);
for(const button of all('.dataLink,.specLink'))button.onclick=()=>mask.open?hide(mask,()=>show(specs)):show(specs);
for(const d of [mask,specs]){
  d.querySelector('.close').onclick=()=>hide(d);
  d.addEventListener('cancel',e=>{e.preventDefault();hide(d)});
}
all('nav a').forEach((a,i)=>{
  const change=()=>{
    if(art.dataset.index===String(i))return;
    art.src='media/'+['rs-1100','profile-1100','rear-1100','front-1100','profile-1100','wheel-1280','pass-1280','rear-1100'][i]+'.webp';
    art.classList.toggle('wide',i===5||i===6);art.dataset.index=i;
    if(!still)gsap.fromTo(art,{x:28,opacity:.2},{x:0,opacity:1,duration:.6,ease:'power3.out',overwrite:true});
  };a.onpointerenter=change;a.onfocus=change;
});
function go(i){
  const destination=panels[clamp(i,0,7)];
  if(!destination)return;
  window.scrollTo({top:destination.offsetTop,behavior:still?'instant':'smooth'});
  history.replaceState(null,'','#'+destination.id);
}
all('a[href^="#"]').forEach(a=>a.onclick=e=>{
  e.preventDefault();const n=panels.indexOf($(a.getAttribute('href')));
  if(mask.open)hide(mask,()=>go(n));else go(n);
});
const full=$('#fullscreen'),root=document.documentElement;
if(!(document.fullscreenEnabled||document.webkitFullscreenEnabled))full.style.display='none';
full.onclick=async()=>{
  try{
    if(document.fullscreenElement||document.webkitFullscreenElement)await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
    else await (root.requestFullscreen||root.webkitRequestFullscreen).call(root);
  }catch{full.style.display='none'}
};
for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,()=>{
  const active=!!(document.fullscreenElement||document.webkitFullscreenElement);
  full.querySelector('use').setAttribute('href',active?'#collapse':'#expand');
  full.setAttribute('aria-label',active?'Выйти из полноэкранного режима':'На весь экран');
});
function syncSound(){
  sound.setAttribute('aria-pressed',String(motor.isOn()));
  $('.toggleText').textContent=motor.isOn()?'вкл.':'выкл.';
}
function ignition(){
  motor.start().then(syncSound).catch(()=>{$('.toggleText').textContent='недоступен';$('#hint').textContent='Браузер заблокировал звук'});
  syncSound();
}
function silence(){release();motor.stop();syncSound()}
sound.onclick=()=>{if(motor.isOn())silence();else ignition()};
function press(){
  if(revving)return;
  soundWasOn=motor.isOn();if(!soundWasOn)ignition();
  revving=true;motor.rev(true);gas.classList.add('pressed');$('#hint').textContent='Отпустите, чтобы сбросить газ';
}
function release(){
  if(!revving)return;
  revving=false;motor.rev(false);gas.classList.remove('pressed');$('#hint').textContent='Удерживайте, чтобы дать газ';
}
gas.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  gas.setPointerCapture(e.pointerId);press();
});
for(const name of ['pointerup','pointercancel','lostpointercapture'])gas.addEventListener(name,release);
gas.oncontextmenu=e=>e.preventDefault();
gas.onclick=e=>{if(e.detail===0&&!revving&&!pressStart){press();setTimeout(release,1100)}};
gas.onkeydown=e=>{if(['Space','Enter'].includes(e.code)){e.preventDefault();pressStart=true;press()}};
gas.onkeyup=e=>{if(['Space','Enter'].includes(e.code)){e.preventDefault();release();pressStart=null}};
gas.onblur=release;
function dial(){
  const at=(i,r)=>{const a=(138+29.33*i)*Math.PI/180;return [250+r*Math.cos(a),244+r*Math.sin(a)]};
  let svg='';
  for(let j=0;j<=90;j++){
    const i=j/10,[x,y]=at(i,228),[x2,y2]=at(i,j%10===0?196:j%5===0?204:215),[tx,ty]=at(i,172);
    svg+='<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" stroke="currentColor" stroke-opacity="'+(j%5===0?.8:.34)+'" stroke-width="'+(j%10===0?2.3:1.2)+'"/>';
    if(j%10===0)svg+='<text x="'+tx+'" y="'+(ty+8)+'" text-anchor="middle" fill="#ddd" font-size="24">'+i+'</text>';
  }
  svg+='<circle id="trace" cx="250" cy="244" r="236" fill="none" stroke="#fff" stroke-width="4" pathLength="360" transform="rotate(138 250 244)"/><path id="pointer" d="M491 242L491 246L360 244Z" fill="white"/>';
  $('#tach').innerHTML=svg;
}
dial();
const trace=$('#trace'),arrow=$('#pointer'),dialNode=$('.dial');
let maxRpm=-1;
function renderDial(){
  const n=motor.getRPM();
  if(maxRpm===n)return;
  const fraction=n/9000;
  revDisplay.textContent=String(Math.round(n/10)*10);
  dialNode.style.setProperty('--rev',fraction);
  trace.setAttribute('stroke-dasharray',(fraction*264)+' 360');
  arrow.setAttribute('transform','rotate('+(138+fraction*264)+' 250 244)');
  if(!still){
    const j=revving?.003*fraction:0;
    interior.style.scale=String(1+fraction*.12+j*Math.random());
    revDisplay.style.textShadow='0 0 32px rgba(255,255,255,'+fraction*.4+')';
  }
  maxRpm=n;
}
function velocity(){
  const v=+slider.value;
  speedOut.textContent=v;
  slider.style.setProperty('--progress',((v-100)/185*100)+'%');
  // Interpolation passes through the two published downforce measurements.
  $('.force strong span').textContent=drsOpen?'DRS':Math.round(409*(v/200)**(Math.log(860/409)/Math.log(285/200)));
  $('.force em').hidden=drsOpen;
  $('.force>span').textContent=drsOpen?'Меньше сопротивление':'Прижимная сила';
  dirty=true;
}
slider.oninput=velocity;
drs.onclick=()=>{
  drsOpen=!drsOpen;
  drs.setAttribute('aria-pressed',String(drsOpen));
  $('#aeroText').textContent=drsOpen?'На прямой створка антикрыла опускается. Поток за машиной становится ровнее.':'На высокой скорости антикрыло и передний сплиттер прижимают 911 к трассе.';
  velocity();
  if(!still)gsap.fromTo('.force strong',{opacity:.2,y:8},{opacity:1,y:0,duration:.48,ease:'power3.out',overwrite:true});
};
velocity();
// Measure only the interval between lights out and the driver's input.
// The following sprint is a timed illustration of the manufacturer's 0–100 figure.
const raceTitle=$('.start h2'), reaction=$('#reaction');
const setCaption=text=>startButton.firstChild.textContent=text;
function glow(n){lamps.forEach((lamp,index)=>lamp.classList.toggle('lit',index<n))}
function finish(text='Жми на газ, когда погаснут все пять огней.',caption='На старт'){
  if(game==='run'||game==='armed'||game==='lights')motor.setRPM(950);
  game='ready';gameRpm=0;glow(0);
  raceTitle.textContent='Launch Control';
  reaction.textContent=text;startButton.disabled=false;setCaption(caption);
  if(!still)gsap.to(race,{scale:1,duration:.85,ease:'power2.out',overwrite:true});
}
function launch(){
  const time=performance.now();
  if(game==='run')return;
  if(game==='lights')return finish('Фальстарт. Дождись, пока погаснут огни.','Ещё раз');
  if(game==='armed'){
    reactionTime=Math.round(time-flashAt);
    startTime=time;game='run';gear=0;
    reaction.textContent='Время реакции — '+reactionTime+' мс';
    startButton.disabled=true;setCaption('Разгон');
    if(!still){
      gsap.fromTo(race,{scale:1.04},{scale:1.26,duration:3.2,ease:'power2.out',overwrite:true});
      gsap.fromTo(rush,{x:-W,opacity:0},{keyframes:[{opacity:()=>Math.random()*.37,duration:.23},{opacity:0,duration:.45}],x:W,ease:'none',duration:.68,stagger:{amount:2.5,from:'random'},overwrite:true});
    }
    return;
  }
  game='lights';startTime=time;flashAt=time+2650+Math.random()*2000;
  motor.setRPM(4100);
  glow(1);setCaption('Газ');reaction.textContent='Жми на газ, когда погаснут все пять огней.';
}
function raceFrame(time){
  if(game==='ready')return;
  const delta=time-startTime;
  if(game==='lights'){
    if(time>=flashAt){
      game='armed';flashAt=time;glow(0);reaction.textContent='Газ!';
    }else glow(1+Math.floor(delta/480));
  } else if(game==='armed'){
    if(time-flashAt>6500)finish('Старт пропущен. Попробуй ещё раз.','Повторить');
  } else if(game==='run'){
    const t=clamp(delta/3200),speed=Math.round(100*(1.12*t-.12*t*t));
    raceTitle.textContent=speed+' км/ч';
    const newGear=speed>73?2:1;
    if(newGear!==gear){gear=newGear;if(!still)gsap.fromTo(raceTitle,{x:-9},{x:0,duration:.35,ease:'power3.out'})}
    const rpm=gear===1?4650+speed*58:5910+(speed-73)*90;
    if(Math.abs(rpm-gameRpm)>80){gameRpm=rpm;motor.setRPM(rpm)}
    if(t>=1){
      finish('Реакция — '+reactionTime+' мс. Разгон до 100 км/ч — 3,2 с.','Ещё раз');
      raceTitle.textContent='100 км/ч';
    }
  }
}
startButton.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.button===0)launch()});
startButton.addEventListener('click',e=>{if(!e.detail)launch()});
function keyboard(e){
  if(mask.open||specs.open||e.altKey||e.ctrlKey||e.metaKey||e.target.tagName==='INPUT'||e.defaultPrevented)return;
  if(e.code==='Space'&&page===5&&(!e.target.matches('button,a')||e.target===gas)){
    e.preventDefault();if(!e.repeat)press();return;
  }
  if(e.code==='Space'&&page===6&&(!e.target.matches('button,a')||e.target===startButton)){
    e.preventDefault();if(!e.repeat)launch();return;
  }
  if(page===0&&['ArrowLeft','ArrowRight'].includes(e.code)){
    e.preventDefault();const d=e.code==='ArrowRight'?1:-1;select(slide+d,d);
  }
  if(['ArrowDown','ArrowUp','PageDown','PageUp'].includes(e.code)){
    e.preventDefault();if(!e.repeat)go(page+(e.code.endsWith('Down')?1:-1));
  }
}
addEventListener('keydown',keyboard);
addEventListener('keyup',e=>{if(e.code==='Space')release()});
addEventListener('blur',release);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){silence();if(game!=='ready')finish()}
  dirty=true;
});
// The wheel moves a single continuous camera rail, never the individual panels.
const canvas=$('#body3d'),rail=all('.stationNav a'),railNode=$('.stationNav');
const focusShade=$('.focusShade'),hub=$('#removeWheel'),build=$('#assembly'),copy=$('.buildTitle'),bracket=$('.buildFoot');
const progress=$('.progress'),windGlow=$('.windLight'),lapPath=$('#ring'),lapLine=$('.lapLine'),dot=$('#racer'),lapClock=$('.lapTime');
const wingButtons=all('[data-flap]'),lapLength=lapPath.getTotalLength();
let wanted=0,actual=0,initial=true,bounds=[],wheelOut=false,brake=0,targetWing=0,wing=0,pull=.86,explode=.86,lap=0,lapPlaying=false;
const smooth=(a,b,x)=>ease(clamp((x-a)/(b-a)));
const closeTo=(at,x,width=1)=>1-smooth(.04,width,Math.abs(at-x));
const approach=(a,b,k)=>Math.abs(a-b)<.00015?b:a+(b-a)*k;
function measure(){
  W=innerWidth;H=innerHeight;bounds=panels.map(el=>el.offsetTop);dirty=true;
}
function recalc(){
  const stride=bounds[1]||H;
  wanted=clamp(scrollY/stride,0,7);
  if(scrollY>=document.documentElement.scrollHeight-H-1)wanted=7;
  if(initial||still){actual=wanted;initial=false}
  dirty=false;
}
function focus(i){
  if(page===5&&i!==5)release();
  if(page===6&&i!==6&&game!=='ready')finish();
  if(i===7&&page!==7){lap=0;lapPlaying=true}
  else if(i!==7)lapPlaying=false;
  page=i;
  panels.forEach((p,k)=>{
    p.inert=k!==i;p.classList.toggle('currentScene',k===i);
    rail[k].setAttribute('aria-current',String(i===k));
  });
}
function wingMode(value){
  targetWing=value;
  wingButtons.forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.flap===value)));
}
wingButtons.forEach(b=>b.onclick=()=>wingMode(+b.dataset.flap));
drs.addEventListener('click',()=>wingMode(drsOpen?1:0));
hub.onclick=()=>{
  wheelOut=!wheelOut;hub.setAttribute('aria-pressed',String(wheelOut));
  hub.querySelector('span').textContent=wheelOut?'Вернуть колесо':'Снять колесо';
};
function setAssembly(){
  pull=+build.value/100;build.style.setProperty('--fraction',build.value+'%');
  $('.resetBuild').firstChild.textContent=pull>.02?'Собрать ':'Разобрать ';
}
build.oninput=setAssembly;
$('.resetBuild').onclick=()=>{build.value=pull>.02?0:100;setAssembly()};
$('#playLap').onclick=()=>{lap=0;lapPlaying=true};
function drawLap(dt){
  lap=still?1:clamp(lap+dt/11);
  const position=lapPath.getPointAtLength(lapLength*lap);
  lapLine.style.strokeDasharray=(lapLength*lap)+' '+(lapLength+1);
  dot.setAttribute('cx',position.x);dot.setAttribute('cy',position.y);
  const total=Math.round(409328*lap);
  lapClock.textContent=Math.floor(total/60000)+':'+String(Math.floor(total%60000/1000)).padStart(2,'0')+','+String(total%1000).padStart(3,'0');
  if(lap===1)lapPlaying=false;
}
const aeroText=$('.aeroHead'), mainScene=$('#studio .scene');
function camera(q,raw){
  const active=Math.round(q);
  if(active!==page||!panels[active].classList.contains('currentScene'))focus(active);
  for(let i=0;i<8;i++){
    let d=q-i,amount=1-smooth(.09,.55,Math.abs(d));
    const s=scenes[i];
    s.style.visibility=amount<.001?'hidden':'visible';
    if(amount>.001){
      s.style.opacity=amount;
      if(i!==0&&!still)transforms(s,0,-d*H*.138,1+Math.abs(d)*.024);
    }
  }
  progress.style.transform='scaleX('+clamp(raw/7)+')';
  railNode.style.opacity=String(smooth(.4,.96,q));
  railNode.style.visibility=q<.42?'hidden':'visible';
  const air=closeTo(1,q,.78);
  windCanvas.style.opacity=air;
  windGlow.style.opacity=Math.max(air*.85,smooth(1.35,1.8,q)*.78);
  focusShade.style.opacity=(smooth(1.56,1.94,q)-smooth(3.21,3.8,q));
  title.style.opacity=1-smooth(.05,.81,q);
  title.style.visibility=q>.85?'hidden':'visible';
  environment.style.opacity=1-smooth(.3,1.6,q);
  $('#mist').style.opacity=.74*(1-smooth(0,1.45,q));
  const inside=smooth(4.29,4.96,q)*(1-smooth(5.47,5.98,q)),run=smooth(5.05,5.94,q)*(1-smooth(6.09,6.92,q));
  interior.style.opacity=inside;
  race.style.opacity=run;
  if(!still){
    transforms(interior,0,0,1+.17*(1-inside));
    transforms($('.racing img'),0,0,1+.17*(1-run));
    $('#tach').style.transform='rotate('+clamp((q-5)*82,-60,60)+'deg)';
  }
  const opacity3d=1-Math.max(smooth(4.53,4.99,q),run);
  canvas.style.visibility=opacity3d<.01?'hidden':'visible';
  canvas.style.setProperty('--level',opacity3d);
  if(!viewer){
    const show=q>1.3&&q<4.8;
    $('.stillCar').style.opacity=show?smooth(1.32,1.87,q)*(1-smooth(4.22,4.7,q)):0;
  }
}
let lastTime=0,lastAir=0,lastQ=-1,lastPx=-1,lastPy=-1,ready=false,prevWidth=0;
function draw(now){
  requestAnimationFrame(draw);
  if(document.hidden)return;
  const dt=clamp((now-lastTime)/1000,0,.068);
  lastTime=now;
  const update=dirty;
  if(update)recalc();
  const k=still?1:1-Math.exp(-dt*8.9);
  actual=approach(actual,wanted,k);
  const i=Math.min(6,Math.floor(actual)),u=actual-i;
  // Tangent-continuous easing with a short dwell at each inspection point.
  const q=still?Math.round(actual):i+smooth(.09,.91,u);
  if(lastQ!==q||update){camera(q,actual);lastQ=q}
  px=approach(px,still?0:mx,k*.68);py=approach(py,still?0:my,k*.68);
  const air=closeTo(1,q,.78);
  if(q<1.46&&!still){
    if(update||q!==prevWidth||px!==lastPx||py!==lastPy){
      transforms(environment,-px*13,-py*4,1.015+q*.13);
      title.style.transform='translate3d(calc(-50% + '+(-px*W*.027)+'px),'+(-py*12-q*H*.37)+'px,0) scale('+(1-q*.09)+')';
      lastPx=px;lastPy=py;prevWidth=q;
    }
    fog(now/1000,px,py);
  }
  drag=approach(drag,drsOpen?1:0,k);
  brake=approach(brake,wheelOut?1:0,k*.73);
  wing=approach(wing,targetWing,k*.83);
  explode=approach(explode,pull,k*.68);
  if(viewer&&q<5){
    const angle=90+((orbit.a-90)%360+540)%360-180;
    try{
      viewer.paint({w:W,h:H,q,angle,px,py,energy:motor.getRPM()/9000,
        stretch:explode*closeTo(4,q,.68),brake:brake*closeTo(3,q,.65),flap:wing*clamp(air+closeTo(2,q,.85)),
        velocity:+slider.value,dt,time:now/1000,still});
    }catch(err){console.error(err);fallback()}
  }
  if(air>0&&(update||!still&&now-lastAir>15)){
    const width=viewer?4.6*W/Math.max(W/H<=1?5.28:6.28,4.25*W/H):tunnel.offsetWidth;
    const rect={x:(W-width)*.5,y:(W/H<=1?.56:.54)*H-width/6,width,height:width/3};
    wind.draw(now/1000,rect,+slider.value,drag,still);lastAir=now;
  }
  if(page===5||update)renderDial();
  raceFrame(now);
  if(lapPlaying)drawLap(dt);
}
function fallback(){
  viewer=null;root.classList.remove('live3d');root.classList.add('flat');
  if(!ready)[1,2,3].forEach(loadView);
  dirty=true;
}
function mode(){
  root.classList.add('immersive');measure();recalc();camera(still?Math.round(actual):actual,actual);
}
const fallbackPhoto=$('.fallbackDetail');
fallbackPhoto.classList.add('stillCar');
$('#world').append(fallbackPhoto);
canvas.addEventListener('webglcontextlost',fallback);
addEventListener('scroll',()=>dirty=true,{passive:true});
addEventListener('resize',measure);
reduced.addEventListener('change',()=>{still=reduced.matches;mode()});
new ResizeObserver(measure).observe(panels[0]);
mode();renderDial();requestAnimationFrame(draw);
loadView(0);
if(!still&&wanted<.1){
  gsap.timeline().from('.environment',{opacity:.15,duration:1.1,ease:'power2.out'},0)
    .from('.title',{clipPath:'inset(100% 0 0 0)',duration:1.15,ease:'power4.out'},.06)
    .fromTo('#showroom',{opacity:0},{opacity:1,duration:.84,ease:'power3.out'},.05)
    .fromTo('.heroFoot > *, .heroControls > *,header > :not(.progress)',{opacity:0},{opacity:1,duration:.66,stagger:.045,ease:'power2.out',clearProps:'opacity'},.4);
}
import('./car.js?v=5').then(m=>m.showroom(canvas)).then(v=>{
  viewer=v;ready=true;dirty=true;
  if(!still&&page===0){
    gsap.fromTo(canvas,{opacity:0},{opacity:1,duration:.42,ease:'sine.inOut',onComplete:()=>{
      if(viewer)root.classList.add('live3d');canvas.style.removeProperty('opacity');
    }});
    gsap.to('.carPose.active,.ground',{opacity:0,duration:.42,ease:'sine.inOut',clearProps:'opacity'});
  }else root.classList.add('live3d');
  if(!still&&page===0&&!slide&&orbit.a===50&&!swipe){
    orbit.a=46;orbitTo(50);
  }
}).catch(e=>{console.error(e);fallback()});
})();
