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

// Rectangular softboxes and strip lights in a floating-point environment.
function studioLight(renderer){
  const scene=new T.Scene();
  scene.background=new T.Color(.025,.027,.031);
  const panel=(x,y,z,w,h,power,angle=0)=>{
    const plane=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(power*.99,power,power*1.02),side:T.DoubleSide}));
    plane.position.set(x,y,z);plane.lookAt(0,0,0);plane.rotateZ(angle);scene.add(plane);
  };
  panel(0,8,.01,6.6,15,4.8,.07);panel(-5,5,-4,1,16,5.6,-.52);
  panel(5,3.8,2,9,.65,6,-.14);panel(-6,1.3,1,9,.55,2.1);
  panel(.4,2.7,7,9,2,2.6,.02);panel(1,2,-7,11,.52,5.2);
  panel(3,3,-6,9,1,1.2);panel(7,.5,-2,7,.14,3.5);
  const bake=new T.PMREMGenerator(renderer);
  const result=bake.fromScene(scene,0,0.1,50);
  bake.dispose();scene.children.forEach(o=>{o.geometry.dispose();o.material.dispose()});
  return result.texture;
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
function surface(kind){
  const definitions={
    paint:[0xe4e5e6,.18,.27],carbon:[0x1c1d20,.49,.28],chrome:[0xabadae,.9,.16],trim:[0x17181a,.13,.47],
    interior:[0x111113,.05,.69],caliper:[0xa2a3a4,.57,.34],disc:[0x737476,.68,.43],rim:[0x343638,.82,.22],tire:[0x17181a,.04,.68],
    glass:[0x131516,.56,.14],light_reflector:[0x67696b,.94,.18],light_housing:[0x111212,.45,.28],light_glass:[0x202327,.4,.12],
    keep_badge:[0x454646,.68,.3],keep_lettering:[0x979797,.72,.26]
  };
  if(kind.startsWith('light_emissive'))return new T.MeshBasicMaterial({color:kind.endsWith('front')?0xffffff:0xe9ebed,side:T.DoubleSide,toneMapped:false});
  const [color,metalness,roughness]=definitions[kind]||definitions.trim;
  const opts={color,metalness,roughness,side:T.DoubleSide};
  if(kind==='glass'||kind==='light_glass')Object.assign(opts,{transparent:true,opacity:kind==='glass'?.64:.19,depthWrite:false,side:T.FrontSide});
  if(kind==='paint')return new T.MeshPhysicalMaterial({...opts,clearcoat:1,clearcoatRoughness:.16});
  return new T.MeshStandardMaterial(opts);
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

export async function showroom(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
  renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(26,1,.04,90);
  const parts=await decodeCar(await (await fetch(new URL('./media/rs.glb',import.meta.url))).arrayBuffer());
  scene.environment=studioLight(renderer);
  const sun=new T.DirectionalLight(0xfffefe,1.38);sun.position.set(3.7,6,3);scene.add(sun);
  const edge=new T.DirectionalLight(0xeceff7,1.75);edge.position.set(-5.3,3,-3);scene.add(edge);
  scene.add(new T.HemisphereLight(0xf4f5ff,0x14151a,.6));
  const mats={},base=new T.Group();scene.add(base);
  const wheels=[],moves=[],spots=[];
  const badge=surface('paint'),disc=surface('disc');
  badge.map=makeFinish(false);
  disc.map=makeFinish(true);disc.color.setHex(0xbcbebf);disc.metalness=.56;
  let activeFlap;
  const flare=gradientTex([[0,1],[.08,.64],[.25,.18],[.65,.026],[1,0]]);
  const contact=gradientTex([[0,.94],[.43,.68],[.74,.23],[1,0]]);
  const plate=gradientTex([],true);
  function shadow(x,z,width,depth,opacity,map=contact){
    const sh=new T.Mesh(new T.PlaneGeometry(width,depth),new T.MeshBasicMaterial({map,color:0,transparent:true,depthWrite:false,opacity}));
    sh.rotation.x=-Math.PI*.5;sh.position.set(x,-.082,z);base.add(sh);return sh;
  }
  shadow(0,0,3.36,6.12,.98);shadow(0,0,2.3,5.26,.62,plate);
  for(const {node,geometry,kind} of parts){
    const name=node.name.split('__')[0];
    const decorated=kind==='paint'&&name.startsWith('door_');
    if(decorated||kind==='disc')mapFinish(geometry,node,kind==='disc');
    const m=decorated?badge:kind==='disc'?disc:(mats[kind]??=surface(kind));
    const group=new T.Group(),mesh=new T.Mesh(geometry,m);base.add(group);group.add(mesh);
    const side=Math.sign(node.translation[0]),rear=node.translation[2]<0;
    let offset=[0,0,0],pivot,angle=0;
    if(name.startsWith('wheel_')){
      pivot=[side*.77,.304,rear?-1.289:1.1665];wheels.push(group);
      offset=[side*.92,.17,0];
      if(kind==='tire')shadow(side*.77,pivot[2],.53,.93,.95);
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
      for(const size of [[.62,.62,.32],[1.36,.038,.37]]){
        const spot=new T.Sprite(new T.SpriteMaterial({map:flare,color:0xe0ecff,blending:T.AdditiveBlending,transparent:true,depthWrite:false,depthTest:false}));
        spot.position.set(side*.69,.69,1.68);spot.scale.set(size[0],size[1],1);spot.userData.alpha=size[2];group.add(spot);spots.push(spot);
      }
    }
  }
  let rw=0,rh=0,spin=0,last='',lastAt=0,load=0,quality=1,frames=0;
  function paint(s){
    const {w,h,q,px,py,angle,stretch,brake,velocity,flap,dt,time,energy,still}=s;
    const mobile=w/h<=1, aspect=w/h;
    // azimuth, elevation, horizontal field width, focal center, framing anchor
    const viewports=[
      [angle,8.5,Math.max(mobile?5.3:6.4,3.74*aspect),0,.626,.015,.5,mobile?.55:.534],
      [90,3.2,Math.max(mobile?5.28:6.28,4.25*aspect),0,.63,0,.5,mobile?.56:.54],
      [139,17,mobile?2.65:3.64,0,1.065,-1.86,mobile?.48:.672,mobile?.579:.524],
      [71,5.5,mobile?1.46:Math.max(2.06,aspect*1.18),.84,.325,1.166,mobile?.50:.681,mobile?.576:.521],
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
    const distance=fw/(2*Math.tan(13*rad)*aspect);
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
    sun.position.x=3.7+px*2;edge.intensity=1.75+energy*.55;
    const visibility=clamp((cs(az)-.02)*1.8);
    spots.forEach(spot=>{spot.material.opacity=spot.userData.alpha*visibility*(.9+energy*.5)});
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
