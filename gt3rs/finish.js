import * as T from './three.module.min.js';
import {dressTire} from './rubber.js';

// HDR light tent, evaluated once per cubemap texel, then convolved by PMREM.
// The graded edges of a silk, the black gaps between it and the reflectors,
// and the low bounce from the floor are all visible in the clear coat.
export function studioLight(renderer) {
  const room=new T.Scene();
  const cove=new T.Mesh(new T.BoxGeometry(12,12,12),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,toneMapped:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 ray;
      float box(vec2 p,vec2 span,vec2 f){
        vec2 a=1.-smoothstep(span-f,span+f,abs(p));return a.x*a.y;
      }
      void main(){
        vec3 d=normalize(ray);
        float fill=.009+.039*max(-d.y,0.)+.063*exp(-abs(d.y)*11.);
        float key=0.,rim=0.;
        if(d.y>0.){
          vec2 uv=d.xz/max(d.y,.02);
          uv.x+=.12*uv.y;
          // Overhead scrim with a sharp leading edge and feathered falloff.
          key+=box(uv-vec2(-.21,.06),vec2(.65,1.58),vec2(.03,.24))*
               (1.18+4.1*smoothstep(-.86,.43,uv.x))*(1.-.33*smoothstep(.15,1.65,abs(uv.y)));
          rim+=box(uv-vec2(-1.16,.0),vec2(.08,1.8),vec2(.018,.28))*8.5;
          rim+=box(uv-vec2(.68,.21),vec2(.038,1.6),vec2(.016,.09))*4.2;
        }
        // Tall black flags and long strip boxes around the turntable.
        vec2 side=d.zy/max(abs(d.x),.04);
        side.y+=side.x*(d.x>0.?.045:-.1);
        rim+=box(side-vec2(-.17,.54),vec2(1.47,.112),vec2(.25,.026))*
             (1.9+5.4*smoothstep(.42,.66,side.y));
        rim+=box(side-vec2(-.17,.385),vec2(1.39,.012),vec2(.24,.007))*1.6;
        key+=box(side-vec2(.2,-.18),vec2(.99,.16),vec2(.48,.13))*.14;
        rim+=box(side-vec2(-1.26,.05),vec2(.056,.41),vec2(.018,.12))*3.6;
        vec2 end=d.xy/max(abs(d.z),.03);
        end.y-=end.x*.038;
        key+=box(end-vec2(.15,.83),vec2(1.0,.22),vec2(.25,.105))*
            (1.+3.35*smoothstep(.6,.95,end.y));
        rim+=box(end-vec2(-.34,.317),vec2(.79,.029),vec2(.09,.015))*5.2;
        rim+=box(end-vec2(.73,.14),vec2(.054,.29),vec2(.016,.09))*3.;
        fill+=box(end-vec2(-.28,-.055),vec2(.77,.125),vec2(.35,.07))*.23;
        gl_FragColor=vec4(fill*vec3(.86,.91,1.)+key*vec3(1.,.992,.98)+rim*vec3(.81,.9,1.),1.);
      }`
  }));
  room.add(cove);
  const pmrem=new T.PMREMGenerator(renderer);
  const result=pmrem.fromScene(room,0,.1,30);
  cove.geometry.dispose();cove.material.dispose();pmrem.dispose();
  return result.texture;
}

export async function crest(buffer){
  const n=new DataView(buffer).getUint32(12,true);
  const gltf=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,n)));
  const v=gltf.bufferViews[gltf.images[0].bufferView],first=28+n+(v.byteOffset||0);
  const url=URL.createObjectURL(new Blob([buffer.slice(first,first+v.byteLength)],{type:gltf.images[0].mimeType}));
  try{
    const tex=await new T.TextureLoader().loadAsync(url);
    tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
    return tex;
  }finally{URL.revokeObjectURL(url)}
}

// A fine two-over, two-under twill. Only the specular roughness changes
// significantly; the yarn itself stays almost black. Mips suppress distant moiré.
function weave(){
  const n=128,pixels=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=i/16,v=j/16,warp=(Math.floor(u)+Math.floor(v))%4<2;
    const a=warp?u:v,b=warp?v:u;
    const ridge=Math.sin(Math.PI*(a%1)),fiber=Math.cos(a*31.416);
    const highlight=ridge*(.68+.21*Math.cos((b+Math.floor(a))*Math.PI)+.11*fiber);
    const index=(j*n+i)*4;
    pixels[index]=pixels[index+1]=pixels[index+2]=Math.round(135+100*highlight);
    pixels[index+3]=255;
  }
  const tex=new T.DataTexture(pixels,n,n);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.anisotropy=4;tex.generateMipmaps=true;tex.needsUpdate=true;
  return tex;
}

function caliperPrint(){
  const c=document.createElement('canvas');c.width=512;c.height=256;
  const x=c.getContext('2d');x.fillStyle='#444447';x.fillRect(0,0,512,256);
  x.translate(256,126);x.scale(1.15,.85);
  x.textAlign='center';x.textBaseline='middle';x.font='bold 54px Arial';
  x.fillStyle='#eee';x.fillText('P O R S C H E',0,0,420);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
}

// Correct the stance and reduce the over-sized rims supplied in the source.
// Work in hub space so rim, tread and the brake faces always share an axle.
const axleZ=rear=>rear?-1.289:1.1665;
export const axleY=rear=>rear?.338:.3225;
export function dressPart(name,kind,g,node,material){
  const p=g.attributes.position;
  const rear=node.translation[2]<0,side=Math.sign(node.translation[0]);
  if(kind==='tire'){
    dressTire(g,node,material);
    // Round the shoulder blocks and keep the longitudinal rain channels.
    const n=g.attributes.normal;
    for(let i=0;i<p.count;i++){
      const lateral=p.getX(i)-side*.77,u=Math.abs(lateral);
      if(u<.034||u>.147)continue;
      const y=p.getY(i)-.304,z=p.getZ(i)-axleZ(rear),r=Math.hypot(y,z);
      const envelope=u<.091?.384-.008*(u-.034)/.057:u<.132?.376-.006*(u-.091)/.041:.37-.010*(u-.132)/.015;
      const k=(.22*r+.78*envelope)/r;
      p.setXYZ(i,p.getX(i),y*k+.304,z*k+axleZ(rear));
      const slope=Math.sign(lateral)*(u>.132?.73:u>.09?.38:.145);
      const nx=n.getX(i)*.27+.73*slope,ny=n.getY(i)*.27+.73*y/r,nz=n.getZ(i)*.27+.73*z/r;
      const len=Math.hypot(nx,ny,nz);
      n.setXYZ(i,nx/len,ny/len,nz/len);
    }
  }
  const wheel=name.startsWith('wheel_'),brake=name.startsWith('brake_');
  if(wheel||brake){
    const newR=rear?.368:.3525,rimScale=rear?.865:.823,z0=axleZ(rear);
    const uvs=kind==='caliper'?new Float32Array(p.count*2):null;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i)-.304,z=p.getZ(i)-z0,r=Math.hypot(y,z);
      let scale=wheel?rimScale:(rear?.886:.91);
      if(kind==='tire'){
        const t=Math.max(0,Math.min(1,(r-.322)/.066));
        scale=(Math.min(r,.322)*rimScale+(newR-.322*rimScale)*t)/Math.max(r,.001);
      }
      if(uvs){
        uvs[i*2]=.5+side*y/.25;
        uvs[i*2+1]=.5+(z+.191)/.136;
      }
      const xx=side*(rear?.77:.788)+(x-.77*side)*(rear?.971:.846);
      p.setXYZ(i,xx,axleY(rear)+y*scale,z0+z*scale);
    }
    if(uvs)g.setAttribute('uv',new T.BufferAttribute(uvs,2));
  }
  if(kind==='carbon'){
    const uv=new Float32Array(p.count*2);
    for(let i=0;i<p.count;i++){
      const a=p.getX(i)+p.getY(i)*.67,b=p.getZ(i)+p.getY(i)*.24;
      uv[2*i]=(a-b)*19.5;uv[2*i+1]=(a+b)*19.5;
    }
    g.setAttribute('uv',new T.BufferAttribute(uv,2));
  }
}

// The occlusion field is in model coordinates. A separate world-space term
// under the wheel arches falls away as soon as the wheel leaves the car.
export function finishes(emblem,open){
  const fabric=weave(),ink=caliperPrint();
  const definitions={
    paint:[0xe2e3e3,.12,.28],carbon:[0x303237,.48,.42],chrome:[0x888b8e,.91,.205],
    trim:[0x181a1d,.16,.46],interior:[0x151617,.06,.73],
    caliper:[0xffffff,.48,.36],disc:[0xa0a1a1,.64,.45],
    rim:[0x44464a,.78,.28],tire:[0x1c1e20,.01,.74],
    glass:[0x11161a,.12,.143],light_reflector:[0x909395,.95,.18],
    light_housing:[0x191b1d,.68,.26],light_glass:[0x15191d,.06,.085],
    keep_badge:[0xfdfdfd,.46,.25],keep_lettering:[0xaaaaaa,.68,.26],
    light_emissive_rear:[0x43464a,.45,.25],light_emissive_front:[0x686b6e,.7,.13]
  };
  return kind=>{
    const [color,metalness,roughness]=definitions[kind]||definitions.trim;
    const opts={color,metalness,roughness,side:T.DoubleSide};
    const glass=kind==='glass'||kind==='light_glass';
    if(glass)Object.assign(opts,{transparent:true,opacity:1,depthWrite:false,side:T.FrontSide});
    if(kind==='carbon')Object.assign(opts,{map:fabric,roughnessMap:fabric});
    if(kind==='keep_badge'&&emblem)opts.map=emblem;
    if(kind==='caliper')opts.map=ink;
    const layered=kind==='paint'||kind==='carbon';
    const m=layered?new T.MeshPhysicalMaterial({...opts,clearcoat:1,clearcoatRoughness:kind==='paint'?.095:.184}):new T.MeshStandardMaterial(opts);
    m.dithering=true;
    const light=kind.startsWith('light_');
    const frag={
      paint:`
        // Flag on the lower body, mild return along the lower edge of the door.
        float bounce=smoothstep(.11,.76,rsPos.y);
        outgoingLight*=.40+.60*bounce;
        outgoingLight+=totalSpecular*.26;
      `,
      carbon:`
        // Flag the horizontal carbon panels to preserve the black twill
        // under the ceiling softbox, including at grazing angles.
        float sheen=dot(outgoingLight,vec3(.23,.66,.11));
        float mask=step(.49,rsPos.y)*step(-1.3,rsPos.z);
        outgoingLight*=mix(.72,.235/(1.+1.72*sheen),mask);
        outgoingLight+=diffuseColor.rgb*.61;
      `,
      glass:`
        float fres=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
        float glare=dot(totalSpecular,vec3(.23,.66,.11));
        diffuseColor.a=clamp(.53+.21*fres+.29*glare,.53,.90);
        outgoingLight=vec3(.002,.003,.004)+totalSpecular*(.285+.35*fres)/(1.+glare*1.68);
      `,
      light_glass:`
        float fres=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        diffuseColor.a=.10+.36*fres;
        outgoingLight=totalSpecular*.72;
        if(rsPos.z<0.){diffuseColor.a=.38+.25*fres;outgoingLight*=.48;}
      `,
      light_emissive_front:`
        // Four distinct DRLs surround a recessed projector, with a dim centre.
        float focus=length(vec2(abs(rsPos.x)-.698,rsPos.y-.681));
        float drl=step(.55,rsPos.y)*(1.-step(1.61,rsPos.z));
        float lens=exp(-focus*focus*1900.)*step(1.61,rsPos.z);
        outgoingLight=.17*outgoingLight+vec3(.90,.955,1.)*
          (drl*7.7+lens*.069+.014+(.78*(1.-step(.55,rsPos.y))));
      `,
      light_emissive_rear:`
        outgoingLight=outgoingLight*.38+vec3(.05,.052,.054);
        if(rsPos.y>.67)outgoingLight+=vec3(.81,.88,.94)*.56;
      `,
      keep_badge:`
        // The studio finish uses the monochrome version of the embedded crest.
        outgoingLight=vec3(.025+1.68*dot(diffuseColor.rgb,vec3(.31,.60,.09))+.02*totalSpecular.g);
      `,
      interior:'outgoingLight*=.21;',
      trim:`
        // Recessed honeycomb, confined to the front air intake.
        if(rsPos.z>1.92 && rsPos.y>.164 && rsPos.y<.328 && abs(rsPos.x)<.399 && rsPos.z<2.137){
          vec2 a=rsPos.xy*64.;
          vec2 period=vec2(1.,1.73205);
          vec2 u=mod(a,period)-period*.5, v=mod(a+.5*period,period)-.5*period;
          vec2 h=abs(dot(u,u)<dot(v,v)?u:v);
          float seam=max(h.x,dot(h,vec2(.5,.866)));
          float mesh=smoothstep(.335,.478,seam);
          mesh=mix(mesh,.24,smoothstep(.22,.85,fwidth(a.x)+fwidth(a.y)));
          outgoingLight=outgoingLight*.11+vec3(.065,.067,.07)*mesh;
        }
      `,
      rim:`
        // The dark inner barrel receives much less light than the spokes.
        float barrel=smoothstep(.81,.909,abs(rsPos.x));
        outgoingLight*=mix(.045,1.,barrel);
      `,
      disc:`
        float tilt=rsPos.y-.338;
        float sweep=1.-smoothstep(.0,.13,abs(tilt+.046));
        outgoingLight=outgoingLight*mix(.36,.88,rsOpen)
          +diffuseColor.rgb*mix(.153,.55,rsOpen)*(.78+.46*sweep);
      `,
      caliper:'outgoingLight=outgoingLight*mix(.62,1.,rsOpen)+.15*diffuseColor.rgb;'
    }[kind]||'';
    const arch=kind==='tire'||kind==='rim'?`
      float shroud=smoothstep(.43,.69,rsWorld.y);
      outgoingLight*=mix(1.-shroud*.77,1.,rsOpen);
      outgoingLight*=.37+.63*smoothstep(-.03,.12,rsWorld.y);
    `:'';
    m.customProgramCacheKey=()=>kind;
    m.onBeforeCompile=shader=>{
      shader.uniforms.rsOpen=open;
      const shared='varying vec3 rsPos; varying vec3 rsWorld; varying float rsAO;\n';
      shader.vertexShader=shared+'attribute float cavity;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nrsPos=position;rsAO=cavity;rsWorld=(modelMatrix*vec4(position,1.)).xyz;'
      );
      shader.fragmentShader=shared+'uniform float rsOpen;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',frag+arch+
        '\noutgoingLight*=mix('+(kind==='disc'?'.72':kind==='caliper'?'.36':light?'.42':'.105')+',1.0,rsAO*rsAO);\n#include <opaque_fragment>'
      );
    };
    return m;
  };
}
