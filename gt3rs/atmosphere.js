/* A low-resolution, layered density field. Only rendered while the studio is in view. */
window.createMist = canvas => {
  const silent=()=>{};
  const gl=canvas.getContext('webgl',{antialias:false,depth:false,alpha:false,powerPreference:'low-power'});
  if(!gl)return silent;
  const shader=(type,source)=>{
    const s=gl.createShader(type);
    gl.shaderSource(s,source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))return null;
    return s;
  };
  const vertex=shader(gl.VERTEX_SHADER,`attribute vec2 pos; varying vec2 uv;
    void main(){uv=pos*.5+.5;gl_Position=vec4(pos,0.,1.);}`);
  const fragment=shader(gl.FRAGMENT_SHADER,`
    precision highp float;
    varying vec2 uv;
    uniform float t;
    uniform vec2 point;
    float hash(vec2 p){
      vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
      p3+=dot(p3,p3.yzx+33.33);
      return fract((p3.x+p3.y)*p3.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p);vec2 f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                 mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }
    float field(vec2 q){
      float a=0.;float gain=.51;
      for(int i=0;i<5;i++){
        a+=gain*noise(q);
        q=mat2(1.7,-1.23,1.23,1.7)*q+5.23;
        gain*=.505;
      }
      return a;
    }
    void main(){
      vec2 q=uv*vec2(6.6,2.4)-point*.14;
      float n=field(q-vec2(t*.089,t*.025));
      float vapor=field(q*1.35+vec2(n*2.-t*.068,n*1.85+t*.021));
      float rim=smoothstep(.0,.13,uv.y)*(1.-smoothstep(.15,.83,uv.y));
      float density=smoothstep(.27,.79,vapor)*rim*(1.-abs(uv.x-.5)*1.12);
      gl_FragColor=vec4(vec3(.29,.31,.34)*density,1.);
    }`);
  if(!vertex||!fragment)return silent;
  const p=gl.createProgram();gl.attachShader(p,vertex);gl.attachShader(p,fragment);gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))return silent;
  gl.useProgram(p);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const attr=gl.getAttribLocation(p,'pos');gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);
  const t=gl.getUniformLocation(p,'t'),point=gl.getUniformLocation(p,'point');
  let last=-1;
  return (time,x,y)=>{
    if(time-last<.041||gl.isContextLost())return;
    last=time;
    const w=Math.min(740,Math.floor(canvas.clientWidth*.6));
    if(canvas.width!==w){canvas.width=w;canvas.height=Math.round(w*.32);gl.viewport(0,0,w,canvas.height)}
    gl.uniform1f(t,time);gl.uniform2f(point,x,y);gl.drawArrays(gl.TRIANGLES,0,3);
  };
};
