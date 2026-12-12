import {studioLight,crest,axleY,dressPart,finishes} from './finish.js?v=7';
import * as T from './three.module.min.js';
import {MeshoptDecoder} from './meshopt_decoder.module.js';

const clamp=(v,l=0,h=1)=>Math.min(h,Math.max(l,v)), mix=(a,b,x)=>a+(b-a)*x;
const rad=Math.PI/180, V=(x,y,z)=>new T.Vector3(x,y,z);
const lerp=(a,b,v)=>a.map((n,j)=>mix(n,b[j],v));
const fade=x=>x*x*(3-2*x);

// Decode the single, static, meshopt-packed geometry into a set of independently
// transformable parts. The normalized attributes stay in GPU-friendly integer form.
export async function decodeCar(buffer){
  await MeshoptDecoder.ready;
  const header=new DataView(buffer);
  if(header.getUint32(0,true)!==0x46546c67)throw Error('Not GLB');
  const jsonLength=header.getUint32(12,true),offset=28+jsonLength;
  const def=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,jsonLength)));
  const buffers=def.bufferViews.map(view=>{
    const c=view.extensions?.EXT_meshopt_compression;
    if(!c)return new Uint8Array(buffer,offset+view.byteOffset,view.byteLength);
    const out=new Uint8Array(c.count*c.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out,c.count,c.byteStride,new Uint8Array(buffer,offset+c.byteOffset,c.byteLength),c.mode,c.filter);
    return out;
  });
  const attr=id=>{
    const a=def.accessors[id],view=def.bufferViews[a.bufferView],b=buffers[a.bufferView];
    const ArrayType=({5120:Int8Array,5122:Int16Array,5123:Uint16Array})[a.componentType];
    const length=({VEC2:2,VEC3:3,SCALAR:1})[a.type],stride=(view.byteStride||length*ArrayType.BYTES_PER_ELEMENT)/ArrayType.BYTES_PER_ELEMENT;
    const array=new ArrayType(b.buffer,b.byteOffset+(a.byteOffset||0),stride*a.count);
    return stride===length?new T.BufferAttribute(array,length,a.normalized):
        new T.InterleavedBufferAttribute(new T.InterleavedBuffer(array,stride),length,0,a.normalized);
  };
  return def.nodes.filter(n=>n.mesh!==undefined).map(node=>{
    const p=def.meshes[node.mesh].primitives[0],g=new T.BufferGeometry();
    g.setIndex(attr(p.indices));g.setAttribute('position',attr(p.attributes.POSITION));g.setAttribute('normal',attr(p.attributes.NORMAL));
    if(p.attributes.TEXCOORD_0!==undefined)g.setAttribute('uv',attr(p.attributes.TEXCOORD_0));
    const pos=g.getAttribute('position'),coords=new Float32Array(pos.count*3);
    for(let i=0;i<pos.count;i++){
      coords[i*3]=pos.getX(i)*node.scale[0]+node.translation[0];
      coords[i*3+1]=pos.getY(i)*node.scale[1]+node.translation[1];
      coords[i*3+2]=pos.getZ(i)*node.scale[2]+node.translation[2];
    }
    g.setAttribute('position',new T.BufferAttribute(coords,3));
    return {node,kind:def.materials[p.material].name,geometry:g};
  });
}

function gradientTex(values,rect=false){
  const c=document.createElement('canvas');c.width=c.height=256;
  const ctx=c.getContext('2d');
  if(rect){
    ctx.shadowColor='black';ctx.shadowBlur=38;ctx.fillStyle='#000';
    ctx.fillRect(41,40,174,176);ctx.globalCompositeOperation="destination-in";const soft=ctx.createRadialGradient(128,128,50,128,128,128);soft.addColorStop(0,"#000");soft.addColorStop(1,"#0000");ctx.fillStyle=soft;ctx.fillRect(0,0,256,256);
  }else{
    const g=ctx.createRadialGradient(128,128,0,128,128,128);for(const [p,a] of values)g.addColorStop(p,'rgba(255,255,255,'+a+')');
    ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
  }
  return new T.CanvasTexture(c);
}
// The flap is a separate connected island in the optimized wing geometry.
// Keep the two swan-neck supports and end plates fixed in all three modes.
function extractFlap(g) {
  const pos=g.attributes.position, indices=g.index.array;
  const parent=Int32Array.from({length:pos.count},(_,i)=>i);
  function root(i){while(parent[i]!==i)i=parent[i];return i}
  for(let i=0;i<indices.length;i+=3){
    const a=root(indices[i]);parent[root(indices[i+1])]=a;parent[root(indices[i+2])]=a;
  }
  const ids=new Set();
  for(let i=0;i<pos.count;i++)if(Math.abs(pos.getX(i))<.2&&pos.getZ(i)<-2.14&&pos.getY(i)>1.23)ids.add(root(i));
  const split=[],rest=[];
  for(let i=0;i<indices.length;i+=3){
    const group=ids.has(root(indices[i]))?split:rest;
    group.push(indices[i],indices[i+1],indices[i+2]);
  }
  if(!split.length)return null;
  const flap=new T.BufferGeometry();
  flap.setAttribute('position',g.attributes.position);
  flap.setAttribute('normal',g.attributes.normal);
  flap.setAttribute('uv',g.attributes.uv);flap.setAttribute('cavity',g.attributes.cavity);
  flap.setIndex(split);g.setIndex(rest);
  return flap;
}
function makeFinish(rotor){
  const c=document.createElement('canvas');c.width=1024;c.height=rotor?1024:512;
  const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,c.width,c.height);
  if(rotor){
    x.translate(512,512);
    for(let i=0;i<512;i++){
      const v=149+Math.round(52*(.5+.5*Math.sin(i*18.123)))+Math.round(22*Math.cos(i*.083));
      x.strokeStyle='rgb('+v+','+v+','+v+')';x.lineWidth=1.6;
      x.beginPath();x.arc(0,0,i,0,Math.PI*2);x.stroke();
    }
    for(let j=0;j<28;j++){
      x.rotate(Math.PI*2/28);
      for(let k=0;k<5;k++){
        const a=.008*k*k,r=298+35*k;
        x.beginPath();x.arc(r*Math.cos(a),r*Math.sin(a),7,0,Math.PI*2);
        x.fillStyle='#131416';x.fill();x.strokeStyle='#eee';x.lineWidth=1.2;x.stroke();
      }
    }
    x.beginPath();x.arc(0,0,246,0,Math.PI*2);x.fillStyle='#666';x.fill();
    x.lineWidth=3;x.strokeStyle='#f0f0f0';x.stroke();
  }else{
    x.translate(185,376);x.transform(.73,0,-.19,.52,0,0);
    x.fillStyle='#141414';
    document.querySelectorAll('#letters path').forEach((el,i)=>{
      const p=new Path2D(el.getAttribute('d'));
      if(i<3)x.fill(p,'evenodd');
      else {x.lineWidth=14;x.strokeStyle='#141414';x.stroke(p)}
    });
  }
  const m=new T.CanvasTexture(c);m.anisotropy=4;m.colorSpace=T.SRGBColorSpace;return m;
}
function mapFinish(g,node,rotor){
  const p=g.attributes.position,coords=new Float32Array(p.count*2),side=Math.sign(node.translation[0]);
  for(let i=0;i<p.count;i++){
    coords[2*i]=.5-(p.getZ(i)-(rotor?(node.translation[2]<0?-1.289:1.1665):0))*side/(rotor?.465:1.3);
    coords[2*i+1]=rotor?.5+(p.getY(i)-.304)/.465:(p.getY(i)-.225)/.665;
  }
  g.setAttribute('uv',new T.BufferAttribute(coords,2));
}

// A turned centre-lock bell closes the hollow centre in the source rotor.
// Both the mating lip and the recessed socket are visible with a wheel off.
function hubParts(){
  const profile=[
    [.118,.007],[.118,.019],[.114,.024],[.105,.024],[.101,.022],
    [.099,.022],[.093,.040],[.087,.045],[.075,.045],[.074,.042],
    [.064,.042],[.063,.045],[.051,.045],[.049,.051],[.038,.052],
    [.035,.055],[.035,.090],[.033,.093],[.025,.093],[.022,.090],
    [.022,.030],[0,.030]
  ];
  const bell=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),64);
  const c=document.createElement('canvas');c.width=1024;c.height=256;
  const x=c.getContext('2d');x.fillStyle='#484a4e';x.fillRect(0,0,1024,256);
  x.fillStyle='#96999f';x.fillRect(0,64,1024,110);x.fillRect(0,185,1024,46);
  x.fillStyle='#090a0b';x.fillRect(0,0,1024,26);
  for(let i=0;i<12;i++){
    const u=(i+.5)*1024/12;
    x.fillStyle='#151515';x.beginPath();x.ellipse(u,216,12,8,0,0,Math.PI*2);x.fill();
    x.fillStyle='#c9cace';x.beginPath();x.ellipse(u,215,8,5,0,0,Math.PI*2);x.fill();
    x.fillStyle='#444';x.beginPath();x.ellipse(u,215,4,3,0,0,Math.PI*2);x.fill();
  }
  for(let i=0;i<5;i++){
    const u=(i+.5)*1024/5;
    x.fillStyle='#1f2021';x.beginPath();x.ellipse(u,132,22,10,0,0,Math.PI*2);x.fill();
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  const alloy=new T.MeshStandardMaterial({map,metalness:.71,roughness:.37,emissive:0x656565,emissiveMap:map,side:T.DoubleSide});
  const label=document.createElement('canvas');label.width=label.height=256;
  const ctx=label.getContext('2d');
  ctx.fillStyle='#141518';ctx.fillRect(0,0,256,256);
  ctx.strokeStyle='#7d8184';ctx.lineWidth=7;ctx.beginPath();ctx.arc(128,128,121,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle='#d3d5d8';ctx.textAlign='center';ctx.font='italic 900 117px Arial';ctx.fillText('RS',124,169);
  const tag=new T.CanvasTexture(label);tag.colorSpace=T.SRGBColorSpace;
  const cap=new T.CircleGeometry(.0228,40);
  const capMaterial=new T.MeshStandardMaterial({map:tag,metalness:.5,roughness:.36,emissive:0x525252,emissiveMap:tag});
  return {bell,alloy,cap,capMaterial};
}

function plateTag(){
  const c=document.createElement('canvas');c.width=1024;c.height=220;
  const x=c.getContext('2d');
  x.fillStyle='#0c0d0f';x.fillRect(0,0,1024,220);x.strokeStyle='#4a4b4d';x.lineWidth=5;x.strokeRect(6,6,1012,208);
  x.fillStyle='#ddd';x.font='italic 700 133px Arial';x.textAlign='center';x.fillText('911 GT3 RS',512,158,830);
  for(const u of [42,982]){
    x.fillStyle='#737578';x.beginPath();x.arc(u,110,7,0,Math.PI*2);x.fill();
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const plate=new T.Mesh(new T.PlaneGeometry(.505,.108),new T.MeshStandardMaterial({map,metalness:.12,roughness:.53,emissive:0x979797,emissiveMap:map}));
  plate.position.set(0,.468,-2.324);
  plate.rotation.y=Math.PI;plate.rotateX(-.18);
  return plate;
}


export async function showroom(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
  renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.985;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(21,1,.04,90);
  const download=async path=>{
    const response=await fetch(new URL(path,import.meta.url));
    if(!response.ok)throw Error('Missing '+path);
    return response.arrayBuffer();
  };
  const [buffer,field]=await Promise.all([
    download('./media/rs.glb'),download('./media/occlusion.bin').catch(()=>null)
  ]);
  const [parts,emblem]=await Promise.all([decodeCar(buffer),crest(buffer).catch(()=>null)]);
  const total=parts.reduce((n,part)=>n+part.geometry.attributes.position.count,0);
  const occlusion=field?.byteLength===total?new Uint8Array(field):new Uint8Array(total).fill(255);
  const open={value:0},surface=finishes(emblem,open);
  let byte=0;
  scene.environment=studioLight(renderer);
  const sun=new T.DirectionalLight(0xfffefd,1.04);sun.position.set(1.7,6,3.8);scene.add(sun);
  const edge=new T.DirectionalLight(0xe5edff,1.12);edge.position.set(-5.3,3,-3);scene.add(edge);
  scene.add(new T.HemisphereLight(0xf4f5ff,0x16181d,.18));
  const mats={},base=new T.Group();scene.add(base);
  const wheels=[],moves=[],spots=[];
  const badge=surface('paint'),disc=surface('disc');
  badge.map=makeFinish(false);
  disc.map=makeFinish(true);disc.color.setHex(0xb2b4b6);disc.metalness=.59;
  const hardware=hubParts();
  let activeFlap;
  const flare=gradientTex([[0,1],[.08,.64],[.25,.18],[.65,.026],[1,0]]);
  const contact=gradientTex([[0,1],[.37,.96],[.58,.65],[.80,.14],[1,0]]);
  const plate=gradientTex([],true);
  function shadow(x,z,width,depth,opacity,map=contact){
    const sh=new T.Mesh(new T.PlaneGeometry(width,depth),new T.MeshBasicMaterial({map,color:0,transparent:true,depthWrite:false,opacity}));
    sh.rotation.x=-Math.PI*.5;sh.position.set(x,-.025,z);base.add(sh);return sh;
  }
  // Broad penumbra, a dense contact core and individual tyre patches.
  shadow(0,0,3.64,6.97,.78);
  shadow(0,.01,2.65,5.99,.96,plate);
  shadow(0,1.46,2.51,2.43,.85);
  shadow(0,-1.62,2.42,2.24,.86);
  const footprint=[];
  for(const {node,geometry,kind} of parts){
    const name=node.name.split('__')[0];
    const decorated=kind==='paint'&&name.startsWith('door_');
    if(decorated||kind==='disc')mapFinish(geometry,node,kind==='disc');
    const m=decorated?badge:kind==='disc'?disc:(mats[kind]??=surface(kind));
    dressPart(name,kind,geometry,node,m);
    const count=geometry.attributes.position.count;
    geometry.setAttribute('cavity',new T.BufferAttribute(occlusion.subarray(byte,byte+count),1,true));
    byte+=count;
    const group=new T.Group(),mesh=new T.Mesh(geometry,m);base.add(group);group.add(mesh);
    const side=Math.sign(node.translation[0]),rear=node.translation[2]<0;
    let offset=[0,0,0],pivot,angle=0;
    // The compressed disc includes a thin overlapping decal carrier.
    // Place the painted caliper just proud of that plate on both axles.
    if(kind==='caliper')mesh.position.x=side*.0045;
    if(name==='bumper_rear'&&kind==='trim')group.add(plateTag());
    if(kind==='disc'){
      const bell=new T.Mesh(hardware.bell,hardware.alloy);
      bell.position.set(side*(rear?.77:.788),axleY(rear),rear?-1.289:1.1665);
      bell.rotation.z=-side*Math.PI/2;
      if(rear)bell.scale.y=1.1;
      group.add(bell);
    }
    if(name.startsWith('wheel_')){
      pivot=[side*(rear?.77:.788),axleY(rear),rear?-1.289:1.1665];wheels.push(group);
      offset=[side*.92,.17,0];
      if(kind==='rim'){
        const cap=new T.Mesh(hardware.cap,hardware.capMaterial);
        cap.rotation.y=side*Math.PI/2;
        cap.position.x=side*((rear?.971:.846)*.148);
        group.add(cap);
      }
      if(kind==='tire'){
        footprint.push(shadow(pivot[0],pivot[2],.72,1.17,.92),shadow(pivot[0],pivot[2],.49,.42,1));
      }
    }else if(name.startsWith('brake'))offset=[side*.45,.17,0];
    else if(name==='hood')offset=[0,.73,.32];
    else if(name==='roof')offset=[0,.91,-.06];
    else if(name==='wing'){
      offset=[0,.73,-.59];
      if(kind==='carbon'){
        const flapGeometry=extractFlap(geometry);
        if(flapGeometry){
          activeFlap=new T.Group();activeFlap.position.set(0,1.234,-2.137);group.add(activeFlap);
          const flapMesh=new T.Mesh(flapGeometry,m);
          flapMesh.position.copy(activeFlap.position).negate();activeFlap.add(flapMesh);
        }
      }
    }
    else if(/door_|mirror_|glass_side/.test(name)){offset=[side*.61,.21,0];pivot=[side*.83,.52,.76];angle=-side*.76}
    else if(name==='glass_rear'||name==='decklid')offset=[0,.52,-.24];
    else if(name==='glass_windshield')offset=[0,.48,.12];
    else if(name.startsWith('skirt'))offset=[side*.65,-.08,0];
    else if(/headlight|bumper_front|radiator/.test(name))offset=[0,name.startsWith('headlight')?.38:.04,.75];
    else if(name.startsWith('fender'))offset=[side*.42,.36,.19];
    else if(/taillight|bumper_rear|diffuser|exhaust/.test(name))offset=[0,.06,-.73];
    if(pivot){group.position.set(...pivot);mesh.position.copy(group.position).negate()}
    if(offset.some(Boolean))moves.push({group,name,angle,offset:V(...offset),start:group.position.clone(),wheel:name.startsWith('wheel')});
    if(name.startsWith('headlight')&&kind==='light_emissive_front'){
      for(const [x,y,z,w,h,alpha] of [
        [.698,.68,1.598,.34,.34,.12],[.698,.68,1.598,.72,.036,.10],
        [.641,.712,1.577,.108,.092,.68],[.755,.712,1.577,.108,.092,.68],
        [.641,.647,1.575,.108,.092,.68],[.755,.647,1.575,.108,.092,.68]
      ]){
        const spot=new T.Sprite(new T.SpriteMaterial({map:flare,color:0xe0ecff,blending:T.AdditiveBlending,transparent:true,depthWrite:false,depthTest:false}));
        spot.position.set(side*x,y,z);spot.scale.set(w,h,1);spot.userData.alpha=alpha;spot.userData.side=side;group.add(spot);spots.push(spot);
      }
    }
  }
  let rw=0,rh=0,spin=0,last='',lastAt=0,load=0,quality=1,frames=0;
  function paint(s){
    const {w,h,q,px,py,angle,stretch,brake,velocity,flap,dt,time,energy,still}=s;
    const mobile=w/h<=1, aspect=w/h;
    // azimuth, elevation, horizontal field width, focal center, framing anchor
    const viewports=[
      [angle,6.35,Math.max(mobile?5.14:6.12,3.50*aspect),0,.639,-.025,.5,mobile?.55:.541],
      [90,3.2,Math.max(mobile?5.28:6.28,4.25*aspect),0,.63,0,.5,mobile?.56:.54],
      [139,17,mobile?2.65:3.64,0,1.065,-1.86,mobile?.48:.672,mobile?.579:.524],
      [71,5.5,mobile?1.39:Math.max(1.97,aspect*1.13),.84,.348,1.166,mobile?.50:.681,mobile?.576:.521],
      [39,28,Math.max(mobile?6.48:8.9,aspect*6.28),0,.75,.03,.53,mobile?.555:.532],
      [-138,10,Math.max(4.44,aspect*2.85),0,.715,-1.55,mobile?.54:.761,.56],
      [-216,8.1,Math.max(mobile?5.4:6.76,3.99*aspect),0,.602,-.115,mobile?.50:.639,mobile?.62:.56],
      [-305,24,Math.max(6.7,4.29*aspect),0,.57,.02,mobile?.5:.74,mobile?.694:.54]
    ];
    let i=Math.min(6,Math.floor(q)),u=q-i;
    let [az,el,fw,tx,ty,tz,sx,sy]=lerp(viewports[i],viewports[i+1],u);
    const arc=Math.sin(u*Math.PI)**2;
    el+=arc*[10,-3,20,12,25,-2,13][i];
    fw*=1+arc*[-.07,.04,.81,.19,.02,.1,.04][i];
    const room=1-clamp(Math.abs(q-1)*1.5);
    az+=px*6.8*(1-room);el+=py*3*(1-room);
    const hero=clamp(1-q*2);
    fw*=1-hero*.105*(1-Math.abs(Math.sin(az*rad)));
    if(!mobile)sy-=hero*.044*Math.pow(Math.abs(Math.cos(az*rad)),6);
    // Use a longer lens for the hero, retaining the original close-up rail.
    const fov=mix(26,21,hero);
    camera.fov=fov;
    const distance=fw/(2*Math.tan(.5*fov*rad)*aspect);
    const eye=s=>Math.sin(s*rad),cs=s=>Math.cos(s*rad);
    const signature=[q.toFixed(5),w,h,az.toFixed(3),el.toFixed(3),stretch.toFixed(4),brake.toFixed(4),flap.toFixed(4),energy.toFixed(2),quality].join('/');
    const rolling=room>.03&&!still;
    const finishing=last===signature&&!rolling&&quality<1&&time-lastAt>.15;
    if(last===signature&&!rolling&&!finishing)return;
    if(finishing)quality=1;
    const gap=time-lastAt;
    if(!still&&!finishing&&gap>0&&gap<.15){
      frames++;load+=gap;
      if(frames===30){
        if(load>1.16)quality=Math.max(.65,quality-.15);
        else if(load<.59)quality=Math.min(1,quality+.05);
        frames=0;load=0;
      }
    }
    last=signature;lastAt=time;
    const pixelRatio=Math.min(Math.max(w<=700?2:1,devicePixelRatio),2,Math.sqrt(8400000/(w*h)))*Math.max(w<=700?.88:.65,quality);
    const ww=Math.round(w*pixelRatio),hh=Math.round(h*pixelRatio);
    if(ww!==rw||hh!==rh){renderer.setSize(ww,hh,false);rw=ww;rh=hh}
    camera.aspect=aspect;
    camera.setViewOffset(w,h,(.5-sx)*w,(.5-sy)*h,w,h);
    camera.position.set(tx+distance*eye(az)*cs(el),ty+distance*eye(el),tz+distance*cs(az)*cs(el));
    camera.lookAt(tx,ty,tz);
    sun.position.x=1.7+px*.47;edge.intensity=1.12+energy*.25;
    open.value=clamp(Math.max(stretch,brake)*2.1);
    footprint.forEach((s,i)=>s.material.opacity=(i%2?1:.92)*(1-open.value));
    const visibility=clamp((cs(az)-.15)*2.1)*clamp((24-el)*.1);
    spots.forEach(spot=>{spot.material.opacity=spot.userData.alpha*visibility*clamp((cs(az)+spot.userData.side*eye(az)*.52)*1.6)*(.9+energy*.5)});
    if(rolling)spin=(spin-dt*room*velocity*.155)%(Math.PI*2);
    for(const wheel of wheels)wheel.rotation.x=spin;
    for(const m of moves){
      m.group.position.copy(m.start).addScaledVector(m.offset,m.wheel?Math.max(stretch,brake*.77):stretch);
      if(m.wheel)m.group.position.z-=brake*1.12; if(m.angle)m.group.rotation.y=stretch*m.angle;

    }
    if(activeFlap)activeFlap.rotation.x=-flap*(flap<0?.77:.165);
    renderer.render(scene,camera);
  }
  return {paint};
}
