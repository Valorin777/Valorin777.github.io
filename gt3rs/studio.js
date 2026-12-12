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
async function select(next,direction=1){
  const k=(next+4)%4, id=++serial;
  if(k===slide)return;
  const image=loadView(k);
  if(!image.complete){try{await image.decode()}catch{}}
  if(id!==serial||!image.naturalWidth)return;
  const old=poses[slide],current=poses[k];
  slideTween?.progress(1);
  slide=k;
  nav.forEach((b,j)=>b.setAttribute('aria-current',String(j===k)));
  $('.current').textContent='0'+(k+1);
  current.classList.add('active');
  current.setAttribute('aria-hidden','false');old.setAttribute('aria-hidden','true');
  if(still){old.classList.remove('active');return}
  sweep(direction);
  const x=direction*W*.13;
  slideTween=gsap.timeline({onComplete:()=>{
    old.classList.remove('active');
    gsap.set([old,current],{clearProps:'transform,opacity,filter'});
  }});
  slideTween.set(old,{x:0,xPercent:-50,yPercent:-50,y:0},0)
    .to(old,{x:-x,opacity:0,scale:.91,filter:'blur(14px)',duration:.33,ease:'power3.in',xPercent:-50,yPercent:-50,y:0},0)
    .fromTo(current,{x:x*1.35,xPercent:-50,yPercent:-50,y:0,scale:1.13,opacity:0,filter:'blur(18px)'},{x:0,scale:1,opacity:1,filter:'blur(0px)',ease:'power4.out',duration:.88},.21)
    .fromTo('.current',{y:8,opacity:0},{y:0,opacity:1,duration:.45},.14)
    .fromTo('.title',{opacity:.52},{opacity:1,duration:.62},.13);
}
$('.prev').onclick=()=>select(slide-1,-1);
$('.next').onclick=()=>select(slide+1);
nav.forEach((b,i)=>b.onclick=()=>select(i,i>slide?1:-1));
gallery.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;
  swipe={x:e.clientX,y:e.clientY,id:e.pointerId};
  gallery.setPointerCapture(e.pointerId);
});
gallery.addEventListener('pointerup',e=>{
  if(!swipe||swipe.id!==e.pointerId)return;
  const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
  if(Math.abs(dx)>28&&Math.abs(dx)>Math.abs(dy)*1.3)select(slide-Math.sign(dx),-Math.sign(dx));
  swipe=null;
});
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
    art.src='media/'+['rs-1100','profile-1100','wheel-1280','pass-1280'][i]+'.webp';
    art.classList.toggle('wide',i>1);art.dataset.index=i;
    if(!still)gsap.fromTo(art,{x:28,opacity:.2},{x:0,opacity:1,duration:.6,ease:'power3.out',overwrite:true});
  };a.onpointerenter=change;a.onfocus=change;
});
function go(i){
  const destination=panels[clamp(i,0,3)];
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
  if(e.code==='Space'&&page===2&&(!e.target.matches('button,a')||e.target===gas)){
    e.preventDefault();if(!e.repeat)press();return;
  }
  if(e.code==='Space'&&page===3&&(!e.target.matches('button,a')||e.target===startButton)){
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
function measure(){
  W=panels[0].clientWidth;H=panels[0].clientHeight;
  dirty=true;
}
function changePage(i){
  if(i!==page){
    if(page===2)release();
    if(page===3&&game!=='ready')finish();
    page=i;
  }
  panels.forEach((p,k)=>{
    p.inert=k!==i;
    p.classList.toggle('currentScene',k===i);
  });
}
function applyScroll(){
  const visibleHeight=Math.max(1,document.documentElement.scrollHeight-innerHeight);
  step=clamp(scrollY/Math.max(1,H),0,3);
  if(scrollY>=visibleHeight-1&&scrollY>0)step=3;
  const focus=Math.round(step);
  if(focus!==page||!panels[focus].classList.contains('currentScene'))changePage(focus);
  $('.progress').style.transform='scaleX('+clamp(scrollY/visibleHeight)+')';
  if(still){part=0;return}
  // Each shot stays full-frame. The diagonal aperture is reversible with a trackpad.
  for(let i=0;i<scenes.length;i++){
    const s=scenes[i],p=step-i;
    if(p<=-1||p>=1){
      s.style.visibility='hidden';
      continue;
    }
    s.style.visibility='visible';
    if(p<0){
      const f=clamp((1+p-.08)/.86);
      const pct=100*(1-ease(f)),shear=Math.sin(Math.PI*f)*10;
      s.style.clipPath='polygon(0 '+(pct+shear)+'%,100% '+(pct-shear)+'%,100% 100%,0 100%)';
    }else s.style.clipPath='none';
  }
  part=clamp(step);
  const a=clamp(step-1,-1,1),e=clamp(step-2,-1,1),r=clamp(step-3,-1,0);
  const separation=clamp(part*2.9);
  foot.style.opacity=String(1-separation);
  $('.heroControls').style.opacity=String(1-separation);
  if(a<1){
    const shift=a<0?a*.34:-a*.16,scale=1+Math.abs(a)*.5;
    center(tunnel,W*shift,0,scale);
    transforms($('.aeroHead'),0,-a*.25*H,1);
    transforms($('.windTools'),0,-a*.15*H);
    windBox={x:tunnel.offsetLeft+W*shift-tunnel.offsetWidth*scale/2,y:tunnel.offsetTop-tunnel.offsetHeight*scale/2,width:tunnel.offsetWidth*scale,height:tunnel.offsetHeight*scale};
  }
  if(Math.abs(e)<1||page===2){
    center(dash,-e*.13*W,0,1+Math.abs(e)*.34);
    transforms(interior,0,0,1+.28*Math.abs(e));
    $('#tach').style.transform='rotate('+(e*67)+'deg)';
  }
  if(r>-1){
    transforms($('.racing img'),0,0,1-r*.32);
    transforms(start,-r*W*.24,0);
    start.style.translate=matchMedia('(max-width:700px) and (orientation:portrait)').matches?'0':'0 -50%';
  }
}
function mode(){
  root.classList.toggle('immersive',!still);
  if(still){
    for(const n of [...scenes,gallery,title,environment,foot,$('.heroControls'),tunnel,$('.aeroHead'),$('.windTools'),dash,interior,$('#tach'),$('.racing img'),start]){
      for(const prop of ['transform','translate','clip-path','visibility','opacity','scale'])n.style.removeProperty(prop);
    }
    $('#mist').style.visibility='hidden';
  } else $('#mist').style.visibility='';
  measure();applyScroll();
}
function studioFrame(){
  if(still)return;
  const rpm=motor.getRPM()/9000,vibration=rpm>.18?Math.random()*rpm*1.6:0;
  const surge=ease(clamp(part*1.3));
  transforms(environment,-px*13,-my*4,1.015+part*.1);
  title.style.transform='translate3d(calc(-50% + '+(-px*W*.027)+'px),'+(-py*12-part*H*.43)+'px,0) scale('+(1-part*.09)+')';
  transforms(gallery,px*W*.014-W*.12*surge,py*7+vibration+H*.08*surge,1+surge*1.1);
  if(introDone)gallery.style.opacity=String(1-ease(clamp((part-.28)*1.6)));
}
let lastTime=0,lastAir=0,spin=0;
const rotors=all('.spin');
function draw(now){
  requestAnimationFrame(draw);
  if(document.hidden)return;
  const dt=clamp((now-lastTime)/1000,0,.07);
  lastTime=now;
  const update=dirty;
  if(update){applyScroll();dirty=false}
  if(!still&&step<1){
    const alpha=1-Math.exp(-dt*5.4);
    px+=(mx-px)*alpha;py+=(my-py)*alpha;
    if(update||Math.abs(px-mx)+Math.abs(py-my)>.0001||motor.isOn())studioFrame();
    fog(now/1000,px,py);
  }
  if((step>0&&step<2||still)&&(update||(!still&&now-lastAir>15))){
    const box=still?{x:tunnel.offsetLeft-tunnel.offsetWidth/2,y:tunnel.offsetTop-tunnel.offsetHeight/2,width:tunnel.offsetWidth,height:tunnel.offsetHeight}:windBox;
    drag+=((drsOpen?1:0)-drag)*(still?1:1-Math.exp(-dt*8));
    const v=+slider.value;
    if(!still){
      spin=(spin-Math.min(.05,(now-lastAir)/1000)*v*1.82)%360;
      for(const rotor of rotors)rotor.style.transform='translate(-50%,-50%) rotate('+spin+'deg)';
    }
    lastAir=now;
    wind.draw(now/1000,box,v,drag,still);
  }
  if(page===2||update)renderDial();
  raceFrame(now);
}
function reveal(){
  if(still||step>.05){introDone=true;return}
  const tl=gsap.timeline({onComplete(){introDone=true;studioFrame()}});
  tl.from('.environment',{opacity:.15,duration:1.1,ease:'power2.out'},0)
    .from('.title',{clipPath:'inset(100% 0% 0% 0%)',opacity:0,duration:1.1,ease:'power4.out'},.07)
    .from('#showroom',{opacity:0,duration:.74,ease:'power3.out'},.08)
    .from('.carPose.active img:first-child',{x:'7vw',scale:1.14,duration:1.65,ease:'power4.out',clearProps:'transform'},.04)
    .fromTo('.carPose.active .lights',{opacity:0},{opacity:1,duration:.18},.68)
    .fromTo('.heroFoot > *, .heroControls > *,header > :not(.progress)',{opacity:0},{opacity:1,duration:.66,stagger:.045,ease:'power2.out',clearProps:'opacity'},.42);
}
addEventListener('scroll',()=>dirty=true,{passive:true});
addEventListener('resize',measure);
reduced.addEventListener('change',()=>{still=reduced.matches;mode()});
new ResizeObserver(measure).observe(panels[0]);
new ResizeObserver(()=>dirty=true).observe(tunnel);
mode();studioFrame();renderDial();requestAnimationFrame(draw);
const first=loadView(0);
reveal();
function warm(){[1,2,3].forEach((i,j)=>setTimeout(()=>loadView(i),j*450+400))}
if(first.complete)warm();else first.addEventListener('load',warm,{once:true});
})();
