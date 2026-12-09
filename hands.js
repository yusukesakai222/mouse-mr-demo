// WebXR joint positions and radii are in metres. This proxy never reads camera images.
const handChains=['thumb','index-finger','middle-finger','ring-finger','pinky-finger'].map((name,i)=>
 ['metacarpal','phalanx-proximal',...(i?['phalanx-intermediate']:[]),'phalanx-distal','tip'].map(k=>name+'-'+k));
function readHand(frame,space,hand,width){
 function read(name,fallback){
  const j=hand.get(name);
  const pose=j&&frame.getJointPose(j,space);
  if(!pose)return null;
  const {x,y,z}=pose.transform.position;
  if(![x,y,z].every(Number.isFinite))return null;
  const mm=pose.radius*1000;
  const r=mm>0&&Number.isFinite(mm)?clamp(mm,fallback*.72,fallback*1.28):fallback;
  return {p:[x,y,z],r:r*.001*width};
 }
 const wrist=read('wrist',19);
 const digits=handChains.map((chain,i)=>chain.map((name,j)=>
  read(name,(i?[11,10,8.8,7.8,7.4]:[13,11,9.5,8.5])[j]*(i===4?.86:1))));
 return {wrist,digits};
}
function handDepth(gl){
 // One dynamic mesh for both hands. Reuse it for the two eye projections.
 const n=10,ring=Array.from({length:n},(_,i)=>[cos(tau*i/n),sin(tau*i/n)]);
 const pos=new Float32Array(36000*3),ids=new Uint16Array(160000);
 let count=0,size=0;
 function vertex(x,y,z){pos[count++]=x;pos[count++]=y;pos[count++]=z}
 function join(base){
  for(let i=0;i<n;i++){
   const a=base+i,b=base+(i+1)%n;
   ids[size++]=a;ids[size++]=b;ids[size++]=a+n;
   ids[size++]=b;ids[size++]=b+n;ids[size++]=a+n;
  }
 }
 function ball(j){
  if(!j)return;
  const {p:[x,y,z],r}=j;
  for(let k=0;k<=6;k++){
   const lat=pi*(k/6-.5),d=r*cos(lat),h=r*sin(lat);
   for(const [c,s] of ring)vertex(x+d*c,y+h,z+d*s);
   if(k)join(count/3-2*n);
  }
 }
 function bridge(a,b,limit=.14){
  if(!a||!b)return;
  const dir=sub(b.p,a.p),length=Math.hypot(...dir);
  if(length<.00001||length>limit)return;
  const axis=unit(dir),u=unit(cross(axis,Math.abs(axis[1])<.9?[0,1,0]:[1,0,0])),v=cross(axis,u);
  for(const {p,r} of [a,b]){
   for(const [c,s] of ring)vertex(p[0]+r*(c*u[0]+s*v[0]),p[1]+r*(c*u[1]+s*v[1]),p[2]+r*(c*u[2]+s*v[2]));
  }
  join(count/3-2*n);
 }
 function build({wrist,digits}){
  ball(wrist);
  for(const digit of digits){
   let last=wrist;
   for(const j of digit){ball(j);bridge(last,j);last=j}
  }
  // Fill only the metacarpal area. Leave independent fingers and the thumb gap open.
  for(let i=1;i<4;i++){
   const [a,b]=digits[i],[c,d]=digits[i+1];
   bridge(a,c,.065);bridge(b,d,.065);
   if(!a||!b||!c||!d||Math.hypot(...sub(b.p,d.p))>.065)continue;
   const middle=(x,y)=>({p:mul(add(x.p,y.p),.5),r:(x.r+y.r)*.54});
   const root=middle(a,c),knuckle=middle(b,d);
   bridge(wrist,root);bridge(root,knuckle);
  }
 }
 const program=gl.createProgram();
 function shader(type,src){
  const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);
 }
 shader(gl.VERTEX_SHADER,'attribute vec3 point;uniform mat4 proj,view;void main(){gl_Position=proj*view*vec4(point,1.);}');
 shader(gl.FRAGMENT_SHADER,'precision mediump float;void main(){gl_FragColor=vec4(.12,.57,.5,1.);}');
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const vb=gl.createBuffer(),ib=gl.createBuffer(),loc=gl.getAttribLocation(program,'point');
 const projection=gl.getUniformLocation(program,'proj'),view=gl.getUniformLocation(program,'view');
 return {
  update(hands){
   count=size=0;
   for(const h of hands.slice(0,2))build(h);
   if(!size)return 0;
   gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,pos.subarray(0,count),gl.DYNAMIC_DRAW);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,ids.subarray(0,size),gl.DYNAMIC_DRAW);
   return size;
  },
  draw(proj,eye,visible=false){
   if(!size)return;
   gl.useProgram(program);
   gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
   gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,0,0);
   gl.uniformMatrix4fv(projection,false,proj);gl.uniformMatrix4fv(view,false,eye);
   gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
   // Transparent XR framebuffer stays transparent wherever the proxy is closer.
   gl.colorMask(visible,visible,visible,visible);
   try{gl.drawElements(gl.TRIANGLES,size,gl.UNSIGNED_SHORT,0)}
   finally{gl.colorMask(true,true,true,true);gl.disableVertexAttribArray(loc);gl.disable(gl.DEPTH_TEST)}
  }
 };
}
