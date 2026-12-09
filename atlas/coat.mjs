// Derived from the resting MR mesh by tools/coat.py
export function coatData(){
const pi=Math.PI, tau=2*pi, sin=Math.sin, cos=Math.cos;
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mul=(a,k)=>a.map(v=>v*k);
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d];
const unit=a=>mul(a,1/(Math.hypot(...a)||1));
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
function spline(points,t){
 const f=Math.max(0,Math.min(1,t))*(points.length-1),i=Math.min(points.length-2,Math.floor(f)),s=f-i;
 const [a,b,c,d]=[-1,0,1,2].map(k=>points[Math.max(0,Math.min(i+k,points.length-1))]);
 return b.map((v,j)=>v+.5*s*(c[j]-a[j]+s*(2*a[j]-5*v+4*c[j]-d[j]+s*(3*(v-c[j])+d[j]-a[j]))));
}
const fur=[1,.974,.927],pink=[1,.705,.65],skin=[.986,.746,.692];
const vertices=[],indices=[],parts=[];
let part=0; // body, ears, whiskers, eyes, legs, tail, wire lid
function mesh(n,m,point,color,flip=1,holes=null){
 const base=vertices.length/9;
 for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
  const u=i/n,v=j/m,p=point(u,v),e=.0005;
  const du=sub(point(Math.min(1,u+e),v),point(Math.max(0,u-e),v));
  const dv=sub(point(u,v+e),point(u,v-e));
  const normal=mul(unit(cross(du,dv)),flip);
  parts.push(part===5?5+.5*u:part);
  vertices.push(...p,...normal,...(typeof color==='function'?color(u,v):color));
  if(i<n&&j<m&&(!holes||!inSocket(holes,i+.5,j+.5))){const k=base+i*(m+1)+j;indices.push(k,k+1,k+m+1,k+1,k+m+2,k+m+1)}
 }
}
function oval(center,radii,color,n=16,basis=null){
 mesh(n,n*2,(u,v)=>{
  const a=(u-.5)*pi,x=radii[0]*sin(a),y=radii[1]*cos(a)*cos(tau*v),z=radii[2]*cos(a)*sin(tau*v);
  return basis?center.map((p,i)=>p+x*basis[0][i]+y*basis[1][i]+z*basis[2][i]):add(center,[x,y,z])
 },color,-1)
}
function tube(path,color,n=20,m=10){
 mesh(n,m,(u,v)=>{
  const p=spline(path,u),dir=unit(sub(spline(path,u+.001).slice(0,3),spline(path,u-.001).slice(0,3)));
  const right=unit(cross(dir,Math.abs(dir[1])>.95?[0,0,1]:[0,1,0])),up=cross(dir,right);
  return add(p.slice(0,3),add(mul(right,p[3]*cos(v*tau)),mul(up,p[3]*sin(v*tau))))
 },color,-1)
}
// Each cross-section gives the longitudinal position, underside, back and half-width in mm.
const profile=[[-47,18,19,.2],[-45,16,21,3],[-41,14,24,6.1],[-36,12.5,27.8,8.3],[-31,12,31,10.5],[-25,11,32,11.1],[-18,8,30,11.6],[-10,5,31,13],[0,4,34,14.4],[12,3,37,16.6],[22,3,38,17.3],[32,3,35,16],[40,4,30,12],[46,7,22,7],[47.5,12,14,.3]];
// The carried pose shares cross-sections and vertex order with the walking pose.
// Keep the tail root and the grip pivot in the original local coordinate system.
const heldProfile=[[-55,12,14,.2],[-53,10,16,3.2],[-49,9,21,5.6],[-43.5,8.3,26,8.4],[-37.5,7.2,29,10.7],[-30,6,30,12.3],[-23,5.8,31,12.5],[-13,6,31,12.35],[-1,3.5,33,15.1],[12,1.5,35,18.9],[23,1.4,35,19.9],[32,2,33,18.1],[40,4.2,29,13.4],[46,8,21,6],[48,12,14,.3]];
function body(u,v,shape=profile){
 const [x,b,t,w]=spline(shape,u);
 return [x,b+(t-b)*(.5+.5*cos(tau*v)),w*sin(tau*v)]
}
function buildMouse(held){
 part=0;
 const shell=(u,v)=>body(u,v,held?heldProfile:profile);
 const sockets=limbSockets(),base=parts.length;
 mesh(90,56,shell,(u,v)=>mul(fur,.99-.065*Math.max(0,-cos(tau*v))),-1,sockets);
// Short tapered locks follow the tangent of the body. A fixed seed keeps the coat stable.
let seed=3019;
function random(){
 seed=(1664525*seed+1013904223)>>>0;
 return seed/4294967296;
}
function coat(){
 for(let i=0;i<36000;i++){
  const ventral=i>=33000;
  const u=ventral ? .30+random()*.63:.084+random()*.862;
  const v=ventral ? .36+random()*.28:random(),p=shell(u,v);
  // Use the resting shape to select identical follicles for both poses.
  if((!ventral&&body(u,v)[1]<6)||inSocket(sockets,u*90,v*56))continue;
  const along=unit(sub(shell(u+.001,v),shell(u-.001,v)));
  const around=unit(sub(shell(u,v+.001),shell(u,v-.001)));
  const normal=unit(cross(around,along));
  const sweep=held ? .42*Math.tanh((v-.5)*55)*Math.max(0,-cos(tau*v)):0;
  const shaft=add(along,mul(around,(random()-.5)*.61+sweep));
  const length=(.9+1.35*random())*(p[0]<-27?.53:1);
  const tip=add(add(p,mul(shaft,length)),mul(normal,.22+.56*random()));
  const width=.033+.076*random(), shade=.77+.25*random();
  const index=vertices.length/9;
  for(const side of [-1,1,0]){
   const point=side?add(p,mul(around,width*side)):tip;
   vertices.push(...point,...normal,...mul(fur,shade+(side?0:.045)));
   parts.push(0);
  }
  indices.push(index,index+1,index+2);
 }
}
coat();
// A fine lip line follows the changing underside of the muzzle.
const lip=(u,v,r)=>{const [x,y,z]=shell(u,v);return [x,y-.075,z,r]};
tube([lip(.049,.5,.13),lip(.101,.5,.24),lip(.121,.5,.32)],[.66,.33,.32],10,6);
for(const side of [-1,1]){
 tube([lip(.12,.5,.32),lip(.128,.5+side*.035,.28),lip(.14,.5+side*.077,.06)],[.74,.39,.38],9,6);
}
// Keep a small, low relief patch at the lower end of the abdominal fur.
const patch=shell(.852,.5);
oval(add(patch,[0,held ? .04 : 1.6,0]),[2.85,.79,1.52],[.94,.756,.702],10);
oval(add(patch,[-.53,held?-.39:1.6,0]),[1.18,.61,.83],[.86,.615,.57],8);
const faceStart=vertices.length;
oval([-46.4,18.8,0],[1.45,1.48,2.05],[1,.608,.58]);
for(const s of [-1,1]){
 part=0;
 oval([-47.56,19.12,s*.83],[.29,.31,.39],[.53,.26,.25],7);
 part=3;
 oval([-35.5,23.1,s*7.45],[2.15,2.17,1.48],[.40,.098,.11]);
 oval([-35.94,23.3,s*8.16],[1.55,1.53,.93],[.245,.042,.059]);
 oval([-36.64,24.14,s*8.84],[.41,.38,.27],[1,1,1],7);
 part=1;
 // Concave pinna with a pale rolled edge.
 function ear(u,v){
  const a=tau*v,h=sin(a)*u,w=cos(a)*u;
  if(held)return [-26.6+4.8*w+1.3*h+1.5*(1-u*u),31.7+6.6*h,s*(8.15+3.15*w+1.25*h-1.4*(1-u*u))];
  return [-26.8+3.6*w+1.65*h+2*(1-u*u),30.7+7.6*h,s*(9.4+4.8*w+2*h-1.8*(1-u*u))]
 }
 oval(ear(0,0),[.42,.45,.45],[1,.61,.585],6);
 mesh(18,42,ear,(u,v)=>[1,.61+.23*u,.585+.19*u],-s);
 const rim=Array.from({length:37},(_,k)=>[...ear(1,k/36),.45]);
 tube(rim,[1,.827,.766],54,7);
 part=2;
 for(let j=0;j<6;j++){
  const y=17.5+j*.73,x=-42+j*.27;
  tube([[x,y,s*4,.089],[x-3,y+.2,s*9,.073],[x-6+j,y+(j-2)*.76,s*15,.05],[x-10+2*j,y-1+(j-2)*1.8,s*(19+j%3),.015]],[.8,.771,.705],10,4)
 }
 part=4;
 for(const socket of sockets)if(socket.s===s)buildLimb(socket,held,shell,base,random);
}
 if(held){
  // Tilt the muzzle and lay the pinnae close to the lifted head.
  for(let k=faceStart;k<vertices.length;k+=9){
   const tag=parts[k/9];if(tag>=4)continue;
   const x=vertices[k],width=tag===3 ? .905 : 1;
   vertices[k]-=7.5;
   vertices[k+1]+=Math.min(-1,(x+24)*.252);
   vertices[k+2]*=width;
   const [nx,ny,nz]=unit([vertices[k+3]-(x< -28 ? .252 : 0)*vertices[k+4],vertices[k+4],vertices[k+5]/width]);
   vertices[k+3]=nx;vertices[k+4]=ny;vertices[k+5]=nz;
  }
 }
}
// One continuous surface from each opening in the torso to the toe tips.
// Both poses use the same quad cage. Subdivision runs once at load time.
function limbSockets(){
 const sockets=[];
 for(const s of [-1,1])for(const hind of [false,true]){
  const i=hind?67:36,j=hind?20:19,r=hind?6:5;
  sockets.push({i,j,r,s,hind});
 }
 return sockets;
}
function inSocket(sockets,i,j){
 return sockets.some(a=>Math.abs(i-a.i)<a.r&&Math.abs((a.s>0?j:56-j)-a.j)<a.r);
}
function refineLimb(points,faces,rim){
 const avg=ids=>{
  const p=Array(points[0].length).fill(0);
  for(const id of ids){const q=points[id];for(let k=0;k<p.length;k++)p[k]+=q[k]}
  return mul(p,1/ids.length);
 };
 const n=points.length,adj=Array.from({length:n},()=>({edges:[],faces:[]}));
 const edges=new Map(),out=points.slice(),quads=[];
 const key=(a,b)=>Math.min(a,b)*n+Math.max(a,b);
 for(const f of faces){
  const mid=out.push(avg(f))-1;
  const e=f.map((a,k)=>{
   const b=f[(k+1)%4],id=key(a,b);
   let edge=edges.get(id);
   if(!edge){
    edge={a,b,index:out.push(null)-1,faces:[]};edges.set(id,edge);
    adj[a].edges.push(b);adj[b].edges.push(a);
   }
   edge.faces.push(mid);adj[a].faces.push(mid);
   return edge.index;
  });
  for(let k=0;k<4;k++)quads.push([f[k],e[k],mid,e[(k+3)%4]]);
 }
 points=out;
 for(const e of edges.values())out[e.index]=avg(e.faces.length===2?[e.a,e.b,...e.faces]:[e.a,e.b]);
 const smooth=out.slice();
 adj.forEach(({edges,faces},i)=>{
  const n=edges.length;
  if(faces.length===n)smooth[i]=mul(add(add(avg(faces),avg(edges)),mul(out[i],n-2)),1/n);
 });
 const boundary=rim.flatMap((v,k)=>[v,edges.get(key(v,rim[(k+1)%rim.length])).index]);
 return [smooth,quads,boundary];
}
function buildLimb(socket,held,shell,base,random){
 // Design in the positive-Z half space, reflecting only the finished mesh.
 const {i,j,r,hind,s}=socket,near=s<0,N=2*r,toes=r-1;
 const mix=(a,b,t)=>add(mul(a,1-t),mul(b,t));
 const skinLight=[1,.79,.748],rose=[.992,.694,.647],pad=[.958,.605,.574];
 const grid=(k)=>{
  const h=(k+r+8*r)%(8*r),edge=Math.floor(h/(2*r)),t=h%(2*r);
  return [[i+r,j+r-t],[i+r-t,j-r],[i-r,j-r+t],[i-r+t,j+r]][edge];
 };
 const slot=k=>grid(k+2);
 const rimIndices=Array.from({length:8*r},(_,k)=>{
  const [a,b]=slot(k);return base+57*a+(s>0?b:56-b);
 });
 let points=[],faces=[],rim=[],prior=null;
 const put=(p,c,w)=>points.push([...p,...c,w])-1;
 const join=(a,b)=>{
  for(let k=0;k<a.length;k++){const q=(k+1)%a.length;faces.push([a[k],a[q],b[q],b[k]])}
 };
 function ring(make){
  const ids=Array.from({length:N},(_,k)=>make((k+.5)*tau/N,k));
  if(prior)join(prior,ids);prior=ids;
  return ids;
 }
 rim=ring((a,k)=>{
  const [u,v]=slot(4*k);
  return put(shell(u/90,v/56),mul(fur,.96),0);
 });
 // A rounded collar follows the actual body section, with a soft rise into
 // the upper limb. Its outer ring will reuse the original torso vertices.
 ring(a=>{
  const u=(i+r*.79*cos(a))/90,v=(j-r*.79*sin(a))/56;
  const p=shell(u,v);
  return put(add(p,[0,-.62,.68]),mul(fur,.965),.06);
 });
 const x=hind?26+s*2:-18+s*2;
 const center=held?(hind?(near?[32.55,5.7,25.2]:[33.1,6.25,26.9]):
    (near?[-29.1,8.3,21.1]:[-27.8,9.1,20.8])):[x-1,1.55,hind?14:8];
 const yaw=held?(hind?(near?.54:1.01):(near?.80:.99)):.07;
 const pitch=held?(hind?(near?.29:.15):(near?.18:.26)):0;
 const roll=held?(hind?(near?.24:-.13):(near?-.15:.18)):0;
 const X=[cos(yaw)*cos(pitch),sin(pitch),-sin(yaw)*cos(pitch)];
 const lateral=[sin(yaw),0,cos(yaw)];
 const Y=add(mul(cross(lateral,X),cos(roll)),mul(lateral,sin(roll))),Z=cross(X,Y);
 const foot=(x,y,z)=>add(center,add(mul(X,x),add(mul(Y,y),mul(Z,z))));
 // Path stations carry centre, two radii, colour, and gait influence.
 // Spread the rotation of the cross-sections across the entire limb.
 const reach=hind?4.9:2.95;
 const root=shell(i/90,j/56);
 const path=held?(hind?[
   [[27.4,7.55,17.75],5.7,4.2,fur,.19],
   [[29.7,7.1,19.25],4.51,3.5,fur,.37],
   [[32.6,6.8,20.4],2.86,2.52,mix(fur,skinLight,.25),.58],
   [[35.1,6.85,21.15],1.91,1.8,mix(fur,skinLight,.78),.77]
  ]:[
   [[-26.4,11.8,12.2],4.55,4.0,fur,.19],
   [[-25.9,10.9,14.1],3.65,3.18,fur,.37],
   [[-25.4,10.3,16],2.52,2.39,mix(fur,skinLight,.25),.58],
   [[-25.6,9.85,17.5],1.93,1.9,mix(fur,skinLight,.78),.77]
  ]):hind?[
   [[26.8+s*.4,7.55,14.7],5.8,4.45,fur,.19],
   [[x+1.45,6.32,14.55],4.1,3.58,fur,.37],
   [[x+3.65,5.26,14.2],2.6,2.42,mix(fur,skinLight,.25),.58],
   [[x+4.50,3.46,13.85],1.81,1.58,mix(fur,skinLight,.78),.77]
  ]:[
   [[-20.28+s*.2,11.6,11.65],3.71,3.41,fur,.19],
   [[-18.6+s*1.1,9.45,10.6],3.26,2.84,fur,.37],
   [[x+2,6.5,9.2],2.45,2.25,mix(fur,skinLight,.25),.58],
   [[x+2,3.84,8.5],1.88,1.75,mix(fur,skinLight,.78),.77]
  ];
 path.push([foot(reach*.83,.42,0),hind?1.97:1.65,hind?1.76:1.47,skinLight,.92],
           [foot(reach*.42,.08,0),hind?2.48:2.02,hind?1.67:1.46,skin,1],
           [foot(-.33,0,0),hind?2.88:2.45,hind?1.52:1.38,skin,1]);
 const tangents=path.map(([p],k)=>{
  const a=k?path[k-1][0]:root,b=k+1<path.length?path[k+1][0]:foot(-2,0,0);
  return k>=5?mul(X,-1):unit(add(unit(sub(p,a)),unit(sub(b,p))));
 });
 // Parallel transport prevents abrupt cross-section flips at bent joints.
 let axis=[1,0,0];
 const frames=tangents.map((d,k)=>{
  if(k){
   const prev=tangents[k-1],v=cross(prev,d);
   axis=add(axis,add(cross(v,axis),mul(cross(v,cross(v,axis)),1/Math.max(.01,1+dot(prev,d)))));
  }
  axis=unit(sub(axis,mul(d,dot(axis,d))));
  return [axis,cross(d,axis)];
 });
 const [endA,endB]=frames.at(-1),twist=Math.atan2(dot(endB,Z),dot(endA,Z));
 path.forEach(([p,w,h,c,weight],k)=>{
  const [a,b]=frames[k],t=twist*Math.min(1,k/5);
  const lateral=add(mul(a,cos(t)),mul(b,sin(t))),dorsal=cross(tangents[k],lateral);
  ring(v=>{
   const underside=Math.max(0,-sin(v));
   const bulge=k===6?.33*underside:0;
   const pos=add(p,add(mul(lateral,w*cos(v)),mul(dorsal,(h+bulge)*sin(v))));
   return put(pos,mix(c,pad,bulge*2),weight);
  });
 });
 // The distal palm splits into four or five shared openings. Each web
 // belongs to both adjacent digits. Rounded pads are part of the surface.
 const split=hind?-3.24:-2.23;
 const palm=ring((v,k)=>{
  const top=k<=toes,j=top?k:N-1-k,z=(toes/2-j)*(hind?1.14:1.1);
  return put(foot(split+.10*z*z,(top?.92:-1.03)*(1-.04*z*z),z),top?skin:mix(skin,pad,.58),1);
 });
 for(let j=0;j<toes;j++){
  let loop=[palm[j],palm[j+1],palm[N-2-j],palm[N-1-j]];
  const a=(toes-1)*.5-j,spread=a*(hind?1.67:1.71);
  const length=(held?(hind?8.65:6.63):(hind?9.9:7.9))-.43*a*a+.13*s*a;
  const arch=held?.15*cos(1.93*j+s):0;
  for(const [t,y,w,h,c] of [
   [.17,-.24,.48,.74,skin],[.39,-.29,.54,.66,rose],
   [.60,-.43,.53,.57,pink],[.76,-.54,.56,.62,rose],
   [.88,-.57,.52,.57,rose],[.98,-.55,.32,.36,skinLight],
   [1.09,-.67,.095,.125,[1,.88,.796]]
  ]){
   const z=a*1.08+(spread-a*1.08)*t;
   const mid=split+(-length-split)*t;
   const next=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([l,d])=>
    put(foot(mid+.105*l*a,y+arch*t+h*d-.18*(d<0&&t===.76?1:0),z+l*w),d<0&&t>.55&&t<.95?pad:c,1));
   join(loop,next);loop=next;
  }
  faces.push(loop);
 }
 // Subdivide the cage, keeping the rim on the torso's original sample grid.
 for(let pass=0;pass<2;pass++)[points,faces,rim]=refineLimb(points,faces,rim);
 const ids=[],normals=points.map(()=>[0,0,0]);
 rim.forEach((idx,k)=>{
  const index=rimIndices[k];ids[idx]=index;
  points[idx]=[...vertices.slice(index*9,index*9+3).map((v,i)=>i===2?s*v:v),...vertices.slice(index*9+6,index*9+9),0];
 });
 // Fair the broad joints at both ends of the limb, pinning the torso
 // boundary and leaving each pad and digit intact.
 const links=points.map(()=>[]);
 for(const f of faces)for(let k=0;k<4;k++){
  const a=f[k],b=f[(k+1)%4];links[a].push(b);
 }
 const free=[];
 for(let k=0;k<points.length;k++)if(ids[k]==null&&points[k][6]<.9999)free.push(k);
 const next=new Float64Array(points.length*3);
 for(let pass=0;pass<64;pass++){
  for(const k of free)for(let a=0;a<3;a++){
   let v=0;
   for(const b of links[k])v+=points[b][a];
   next[k*3+a]=points[k][a]*.35+.65*v/links[k].length;
  }
  for(const k of free)for(let a=0;a<3;a++)points[k][a]=next[k*3+a];
 }
 function normal(a,b,c){
  const u=points[a],v=points[b],w=points[c];
  return cross(sub(v,u),sub(w,u));
 }
 for(const [a,b,c,d] of faces){
  const n=add(normal(a,b,c),normal(a,c,d));
  for(const idx of [a,b,c,d])normals[idx]=add(normals[idx],n);
 }
 points.forEach(([x,y,z,red,green,blue,weight],k)=>{
  const n=unit(normals[k]);n[2]*=s;
  if(ids[k]!=null){
   const start=ids[k]*9+3;
   const smooth=unit(add(mul(vertices.slice(start,start+3),2),n));
   for(let j=0;j<3;j++)vertices[start+j]=smooth[j];
  }else{
   ids[k]=parts.length;parts.push(4+.75*(1-weight));
   vertices.push(x,y,s*z,...n,red,green,blue);
  }
 });
 for(const [a,b,c,d] of faces){
  const quad=s>0?[a,b,c,d]:[a,d,c,b];
  const [v,w,x,y]=quad.map(k=>ids[k]);
  indices.push(v,w,x,v,x,y);
 }
 // Match the short coat across the shoulder and hip. Choose follicles
 // by topology so every strand follows the same surface during the lift.
 if(random){
  for(const k of free){
   const weight=points[k][6];
   if(weight>.49||random()>.32)continue;
   const id=ids[k],p=vertices.slice(id*9,id*9+3),n=vertices.slice(id*9+3,id*9+6);
   const dir=[.86+random()*.25,-weight,s*(weight+.1)];
   const tangent=unit(sub(dir,mul(n,dot(dir,n)))),side=mul(cross(n,tangent),.07+.04*random());
   const tip=add(add(p,mul(tangent,.67+random()*.55)),mul(n,.105+.14*random()));
   const tone=mul(fur,.918+.09*random()),first=parts.length;
   for(const v of [add(p,side),sub(p,side),tip]){
    vertices.push(...v,...n,...tone);parts.push(parts[id]);
   }
   indices.push(first,first+1,first+2);
  }
 }
}

buildMouse(false);
return {vertices,indices,parts};
}
