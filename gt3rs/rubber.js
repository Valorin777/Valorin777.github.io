import {BufferAttribute, CanvasTexture} from './three.module.min.js';

// Each axle uses its own concentric band in the same texture. Projecting
// across YZ keeps the sidewall continuous as the wheel turns, without a UV seam.
const size=1024, letteringRadius=.342, front=449, rear=348;
let rubber;

function stampSidewalls(){
  const c=document.createElement('canvas');
  c.width=c.height=size;
  const x=c.getContext('2d');
  const gray=value=>'rgb('+value+','+value+','+value+')';
  x.fillStyle=gray(183);x.fillRect(0,0,size,size);
  x.translate(size/2,size/2);
  x.textAlign='center';
  const circle=(r,width,v)=>{
    x.beginPath();x.arc(0,0,r,0,Math.PI*2);
    x.lineWidth=width;x.strokeStyle=gray(v);x.stroke();
  };
  for(const band of [front,rear]){
    x.save();x.scale(band/342,band/342);
    // Mould seam, bead protector and fine raised ribs above the lettering.
    for(const [r,w,v] of [[333,47,145],[344,29,170],[323,2.2,204],[326,1.3,124],
        [329,1,215],[332,1,140],[352,1,213],[354,.9,118],[356,1,195]])circle(r,w,v);
    function stamp(label,angle,arc,height,bold=true){
      x.save();x.rotate(angle);
      x.font=(bold?'italic 900 ':'bold ')+height+'px Arial, sans-serif';
      x.fillStyle=gray(bold?242:213);
      const widths=Array.from(label,ch=>x.measureText(ch).width+1);
      const scale=arc*342/widths.reduce((sum,w)=>sum+w,0);
      x.rotate(-arc/2);
      for(let j=0;j<label.length;j++){
        const da=widths[j]*scale/342;
        x.rotate(da/2);x.save();x.scale(scale,1);
        x.fillText(label[j],0,-342+height*.35);
        x.restore();x.rotate(da/2);
      }
      x.restore();
    }
    stamp('MICHELIN',-.39,.685,24);
    stamp('PILOT SPORT CUP 2 R',Math.PI-.39,1.05,19);
    stamp(band===front?'275/35 ZR 20':'335/30 ZR 21',.85,.54,16,false);
    stamp('RADIAL   TUBELESS',-1.47,.5,11,false);
    stamp('OUTSIDE',1.64,.26,11,false);
    stamp('TWI',-2.37,.1,11,false);
    for(let i=0;i<180;i++){
      x.rotate(Math.PI/90);
      if(i%30===0){
        x.beginPath();x.moveTo(-2.8,-357);x.lineTo(0,-362);
        x.lineTo(2.8,-357);x.fillStyle=gray(219);x.fill();
      }else{
        x.fillStyle=gray(157);x.fillRect(0,-360,.9,3.8);
      }
    }
    x.restore();
  }
  // A repeatable mould grain, blended in linear space. One mipmapped texture
  // supplies the rubber albedo, relief and roughness for all four wheels.
  const tile=document.createElement('canvas');tile.width=tile.height=128;
  const grain=tile.getContext('2d'), pixels=grain.createImageData(128,128);
  let seed=911;
  for(let i=0;i<pixels.data.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=seed>>>24;
    pixels.data[i+3]=255;
  }
  grain.putImageData(pixels,0,0);
  x.globalAlpha=.12;x.fillStyle=x.createPattern(tile,'repeat');
  x.fillRect(-size/2,-size/2,size,size);
  const texture=new CanvasTexture(c);
  texture.anisotropy=4;
  return texture;
}

export function dressTire(geometry,node,material){
  const [x,y,z]=node.translation, side=Math.sign(x);
  const k=(z>0?front:rear)/(size*letteringRadius);
  const p=geometry.getAttribute('position'),uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){
    uv[2*i]=.5-side*(p.getZ(i)-z)*k;
    uv[2*i+1]=.5+(p.getY(i)-y)*k;
  }
  geometry.setAttribute('uv',new BufferAttribute(uv,2));
  rubber??=stampSidewalls();
  material.color.setHex(0x242527);
  material.metalness=0;material.roughness=.96;
  material.map=material.roughnessMap=material.bumpMap=rubber;
  material.bumpScale=.82;
}
