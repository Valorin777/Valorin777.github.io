/* Streamlines in profile coordinates. The wind tunnel is an illustration,
   not the output of a fluid dynamics simulation. */
window.createWind = function createWind(canvas) {
  'use strict';
  const ctx=canvas.getContext('2d',{alpha:true});
  if (!ctx) return {draw(){}};
  const {sin,cos,min,max,exp,PI,floor}=Math;
  const mix=(a,b,t)=>a+(b-a)*t;
  function smooth(a,b,x) {
    const t=min(1,max(0,(x-a)/(b-a)));
    return t*t*(3-2*t);
  }
  let seed=911;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);

  // Cubic Hermite interpolation, sampled in advance. Each knot contains
  // a relative longitudinal position, height and local flow direction.
  const contour=[
    [-.48,.748,0],[-.186,.735,-.22],[-.060,.651,-1.23],
    [.075,.499,-1.58],[.154,.375,-.91],[.24,.330,-.28],
    [.305,.299,-.79],[.413,.141,-1.62],[.501,.040,-.42],
    [.568,.032,.03],[.683,.061,.17],[.77,.070,-.2],
    [.871,.023,-.34],[.986,.010,-.18],[1.36,-.035,-.08]
  ];
  const floorLine=[
    [-.48,.86,0],[-.1,.872,.14],[.018,.932,.18],
    [.115,.942,.01],[.56,.946,0],[.86,.94,-.07],
    [.978,.882,-.73],[1.16,.779,-.3],[1.44,.744,0]
  ];
  function interpolate(coords,x) {
    let i=1;
    while (i<coords.length && coords[i][0]<x) i++;
    if (i===coords.length) return coords[i-1][1];
    const [xa,ya,da]=coords[i-1],[xb,yb,db]=coords[i];
    const dx=xb-xa,t=max(0,(x-xa)/dx);
    return mix(ya,yb,t*t*(3-2*t))+t*(1-t)*dx*((1-t)*da-t*db);
  }
  const N=280,left=-.5,span=2,step=span/N;
  const profile=Array.from({length:N+1},(_,i)=>{
    const x=left+i*step;
    return {
      x,top:interpolate(contour,x),floor:interpolate(floorLine,x),
      split:smooth(.59,.87,x)*(.202-.05*smooth(.91,1.04,x)),
      inlet:1-smooth(-.21,.52,x),jet:smooth(.77,1.26,x),
      wake:smooth(.962,1.24,x),tail:smooth(.83,1.11,x)
    };
  });
  const lines=[];
  function lane(depth,strength,kind,weight) {
    const phase=rnd()*PI*2;
    const points=new Float32Array(N+1);
    const streaks=Array.from({length:7},(_,i)=>({
      u:(i+rnd()*.7)/7,
      length:.04+.145*rnd(),power:.25+.75*rnd(),offset:rnd()*2-1
    }));
    lines.push({depth,strength,kind,phase,weight,points,streaks,rate:.76+.28*rnd()});
  }
  for (let i=0;i<13;i++) {
    const d=i*.087;
    lane(d,exp(-i*.195),0,1.1);
    if(i<9) lane(d+.035,exp(-i*.215)*.45,0,.7);
  }
  for(let i=0;i<4;i++) lane(i*.027,1-i*.15,1,1);
  for(let i=0;i<5;i++) lane(i*.022,.73-i*.13,2,.75);

  let last,travel=0,phase=0;
  function draw(time,rect,speed,drs,still) {
    const cw=canvas.clientWidth,ch=canvas.clientHeight;
    if(!cw || !ch || rect.width<1) return;
    const dpr=min(window.devicePixelRatio || 1,2,Math.sqrt(2950000/(cw*ch)));
    const pw=Math.round(cw*dpr),ph=Math.round(ch*dpr);
    if(canvas.width!==pw || canvas.height!==ph) {
      canvas.width=pw;canvas.height=ph;
    }
    const dt=last===undefined || still ? 0:min(.058,max(0,time-last));
    last=time;
    const v=min(1,max(0,(speed-100)/185));
    travel+=dt*(.44+v*.78);
    phase+=dt*(2+v*3.1);
    const {x:ox,y:oy,width:w,height:h}=rect;
    const sx=cw/w, start=-ox/w,end=start+sx;
    const a=max(0,floor((start-left)/step)-1),b=min(N,Math.ceil((end-left)/step)+1);
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,pw,ph);
    if (a>=b) return;
    ctx.setTransform(pw/cw,0,0,ph/ch,ox*pw/cw,oy*ph/ch);
    const unit=min(1.6,max(.72,w/1210));
    const flare=.84+.16*v;
    ctx.lineCap='round';
    ctx.lineJoin='round';
    const silver=ctx.createLinearGradient(-ox,0,cw-ox,0);
    for(const [x,opacity] of [[0,.26],[.08,.64],[.23,.90],[.32,.68],[.5,.87],[.73,.54],[.87,1],[1,.42]]) {
      silver.addColorStop(x,'rgba(239,244,249,'+opacity+')');
    }
    ctx.globalCompositeOperation='lighter';
    for (const l of lines) {
      const {kind,depth:d,phase:p,points}=l;
      const intensity=l.strength*flare;
      const hot=1-d*.61;
      const width=unit*l.weight;
      const jitter=sin(p+phase*.94)*.005;
      ctx.beginPath();
      for(let i=a;i<=b;i++) {
        const c=profile[i],x=c.x;
        const wake=sin(55*x-phase*2.7+p)*.68+sin(28*x-phase*1.35+p*.34)*.32;
        let y;
        if(kind===1) {
          y=c.floor+d*(1+.82*c.inlet+.4*c.jet)-.026*c.tail*drs
            +(.041*wake+jitter)*c.wake;
        } else {
          // As wind moves away from the boundary layer it follows a
          // progressively straighter path. Split a few lines under the wing.
          y=c.top*(1-d*.65)-d-.03*d*c.inlet;
          if(kind===2) y+=c.split+.03+d;
          else y+=(.105*drs-.135)*hot*c.jet;
          const turbulence=mix(.11,.028,drs)*c.wake*hot;
          y+=jitter+sin(x*14-phase+p)*.0035 + turbulence*wake;
        }
        points[i]=y*h;
        ctx.lineTo(x*w,points[i]);
      }
      ctx.strokeStyle=silver;
      ctx.lineWidth=width*1.08;ctx.globalAlpha=intensity*.325;ctx.stroke();
      if(l.strength>.23) {
        ctx.lineWidth=width*5;ctx.globalAlpha=intensity*.044;ctx.stroke();
        ctx.lineWidth=width*13;ctx.globalAlpha=intensity*.016;ctx.stroke();
      }
      // A packet has a thin bright nose and a long feathered tail.
      for(const s of l.streaks) {
        const distance=s.u*span+travel*l.rate;
        const front=left+(distance%span);
        const length=s.length*(.72+v*.46);
        if(front<start || front-length>end) continue;
        const lo=max(a,Math.ceil((front-length-left)/step));
        const hi=min(b,floor((front-left)/step));
        if(hi<=lo) continue;
        const shift=s.offset*(kind===0?.014:.006)*h;
        const grad=ctx.createLinearGradient((front-length)*w,0,front*w,0);
        grad.addColorStop(0,'rgba(238,245,251,0)');
        grad.addColorStop(.8,'#fafcff');
        grad.addColorStop(1,'rgba(255,255,255,0)');
        ctx.beginPath();
        for(let i=lo;i<=hi;i++) ctx.lineTo(profile[i].x*w,points[i]+shift);
        ctx.strokeStyle=grad;
        ctx.globalAlpha=intensity*s.power*.82;
        ctx.lineWidth=width*(.69+s.power*.8);
        ctx.stroke();
        if(l.strength*s.power>.4){
          ctx.globalAlpha=intensity*s.power*.11;
          ctx.lineWidth=width*4;ctx.stroke();
        }
      }
      if(l.strength>.25) {
        ctx.fillStyle='#f6f9fc';
        ctx.beginPath();
        for(const s of l.streaks) {
          const x=left+((s.u*span+travel*(l.rate+.093))%span);
          const rel=(x-left)/step,j=floor(rel);
          if(j<a || j>=b) continue;
          const y=mix(points[j],points[j+1],rel-j)+s.offset*.022*h;
          const r=unit*(.52+s.power*.61);
          ctx.moveTo(x*w+r,y);
          ctx.ellipse(x*w,y,r*1.66,r*.8,Math.atan2(points[j+1]-points[j],step*w),0,2*PI);
        }
        ctx.globalAlpha=intensity*.72;ctx.fill();
      }
    }
    ctx.globalAlpha=1;
    ctx.globalCompositeOperation='source-over';
    ctx.setTransform(1,0,0,1,0,0);
  }
  return {draw};
};
