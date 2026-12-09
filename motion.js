// The mouse's local coordinates are in mm. The grip gap stays in real-world mm.
function newGrip(){
 return {open:new Set(),palmBlend:0,support:null,candidate:null,rider:null,supportAt:-Infinity,lowSince:null,owner:null,origin:null,last:0,release:null,offset:[0,0,0]};
}
function releaseGrip(g,t){
 if(g.owner!==null||g.rider!==null){g.release={start:t,from:g.offset.slice()};g.owner=null}
 g.support=g.candidate=g.rider=g.lowSince=null;g.open.clear();
}
function nearBack(a,p){
 const [x,z]=rotateXZ(p[0]-a.x,p[2]-a.z,-a.angle);
 const top=35+.13*x;
 return x>=-19&&x<=34&&Math.abs(z)<21&&p[1]>top-14&&p[1]<top+19;
}
// Palm surface estimate in the same millimetre coordinates as the model.
// Index-to-pinky runs in opposite directions for the left and right hand.
function palmSample(sample,id,anchor,yaw,scale){
 const wrist=sample.wrist?.p,index=sample.digits[1][1]?.p,pinky=sample.digits[4][1]?.p;
 if(!wrist||!index||!pinky||!['left','right'].includes(id))return null;
 const across=sub(pinky,index),knuckles=mul(add(index,pinky),.5),forward=sub(knuckles,wrist);
 if(Math.hypot(...across)<.025||Math.hypot(...forward)<.032)return null;
 const normal=mul(unit(cross(forward,across)),id==='right'?1:-1);
 const [x,y,z]=add(add(wrist,mul(forward,.61)),mul(normal,.012));
 return {id,p:localFinger({x,y,z},anchor,yaw,scale),up:normal[1]};
}
function supportBelow(a,t,palms){
 const g=a.grip,[dx,h,dz]=g.offset;
 const candidate=palms.find(p=>{
  const locked=p.id===g.support;
  const gap=h-p.p[1];
  return h>24&&p.id!==g.owner&&p.up>(locked?.36:.57)&&
   Math.hypot(p.p[0]-a.x-dx,p.p[2]-a.z-dz)<(locked?56:43)&&
   gap>-(locked?24:15)&&gap<(locked?34:24);
 });
 if(!candidate){
  g.candidate=null;
  if(t-g.supportAt>115||palms.some(p=>p.id===g.support))g.support=null;
  return;
 }
 if(g.candidate!==candidate.id){g.candidate=candidate.id;g.since=t}
 if(t-g.since>=100||g.support===candidate.id){
  g.support=candidate.id;g.supportAt=t;
 }
}
function ridePalm(a,t,palms){
 const g=a.grip,palm=palms.find(p=>p.id===g.rider);
 if(!palm||palm.up<.32||t-g.last>260){
  if(t-g.last<=210){a.action='手のひらを確認中';return true}
  releaseGrip(g,t);a.action='台に戻ります';return true;
 }
 const dt=Math.max(0,t-g.last);
 const target=[palm.p[0]-a.x,Math.max(0,palm.p[1]),palm.p[2]-a.z];
 g.offset=add(g.offset,mul(sub(target,g.offset),1-Math.exp(-dt/54)));
 g.last=t;a.action='手のひらに乗っています';
 if(target[1]<19){
  if(g.lowSince===null)g.lowSince=t;
  if(t-g.lowSince>160){releaseGrip(g,t);a.action='台に戻ります'}
 }else g.lowSince=null;
 return true;
}
function updateGrip(a,t,hands,palms=[]){
 const g=a.grip;
 if(g.release){
  const u=clamp((t-g.release.start)/480,0,1);
  g.offset=mul(g.release.from,1-u*u*(3-2*u));
  if(u===1)g.release=null;
  else{a.action='台に戻ります';return true}
 }
 if(g.rider!==null)return ridePalm(a,t,palms);
 for(const id of g.open)if(!hands.some(h=>h.id===id))g.open.delete(id);
 if(g.owner===null){
  for(const h of hands){
   if(h.gap>34)g.open.add(h.id);
   if(h.gap>=24||!g.open.delete(h.id)||!nearBack(a,h.p))continue;
   g.owner=h.id;g.origin=h.p.slice();g.last=t;g.open.clear();
   a.speed=0;a.near=true;a.contact=true;a.ready=true;
   break;
  }
 }
 if(g.owner===null)return false;
 const hand=hands.find(h=>h.id===g.owner);
 supportBelow(a,t,palms);
 if(hand&&hand.gap>35&&g.support&&t-g.last<=230){
  g.rider=g.support;g.support=g.owner=g.candidate=null;
  g.last=t;g.lowSince=null;g.open.clear();
  return ridePalm(a,t,palms);
 }
 if(!hand||hand.gap>35||t-g.last>230){
  if(!hand&&t-g.last<=230){a.action='手を確認中';return true}
  releaseGrip(g,t);a.action='台に戻ります';return true;
 }
 const delta=sub(hand.p,g.origin);
 delta[1]=Math.max(0,delta[1]);
 const gain=1-Math.exp(-Math.max(0,t-g.last)/22);
 g.offset=add(g.offset,mul(sub(delta,g.offset),gain));
 g.last=t;
 a.action=g.support?'両手で支えています':g.offset[1]>5?'持ち上げ中':'つまみました';
 return true;
}

// A fixed-length chain bends progressively from root to tip. Height above the
// plane limits downward deflection, so the tip leaves the table last.
const tailSteps=72,tailSides=10;
function tailPath(a,t){
 const out=[[43,13,0]],ds=104/tailSteps,h=a.grip.offset[1],sec=t*.001;
 const hanging=clamp(h/50,0,1);
 // Sample the unwrapped heading at progressively earlier times. A small
 // distributed delay at the root prevents a turn from swinging the tip.
 const history=a.headings??=[];
 const last=history.at(-1);
 if(last&&(t<=last.t||t-last.t>300))history.length=0;
 const previous=history.at(-1)?.yaw??a.angle;
 const yaw=previous+Math.atan2(sin(a.angle-previous),cos(a.angle-previous));
 history.push({t,yaw});
 while(history.length>2&&history[1].t<t-1250)history.shift();
 let cursor=history.length-1;
 function delayed(age){
  const time=t-age;
  while(cursor>0&&history[cursor].t>time)cursor--;
  const older=history[cursor],newer=history[cursor+1];
  return newer?older.yaw+(newer.yaw-older.yaw)*clamp((time-older.t)/(newer.t-older.t),0,1):older.yaw;
 }
 let [x,y,z]=out[0];
 for(let i=1;i<=tailSteps;i++){
  const u=(i-.5)/tailSteps;
  const relaxed=clamp((a.curl-.17*u)/(.83+.17*(1-u)),0,1);
  const angleBase=relaxed*(1-hanging*.85)*(-.25*sin(pi*u)+1.09*u*u)
    + .035*u*sin(sec*2.4-4*u)+.026*(1-relaxed)*sin(a.distance*.12-5*u);
  // Approximate the supporting surface with a rounded edge just past the rump.
  const overEdge=clamp((u-.29)/.23,0,1);
  const supported=a.grip.palmBlend*(1-overEdge*overEdge*(3-2*overEdge));
  const slope=(.71*Math.exp(-u*5)+hanging*(1.49-1.16*Math.exp(-u*9)))*(1-.86*supported);
  const floor=2.35*(1-u)+.34-h*(1-supported);
  const freeDrop=ds*sin(Math.min(1.53,slope));
  const drop=freeDrop*Math.tanh(Math.max(0,y-floor)*.14/freeDrop);
  const run=Math.sqrt(ds*ds-drop*drop);
  const turn=yaw-delayed(1120*u);
  const lag=1.46*turn*(1-Math.exp(-u*8));
  const angle=angleBase+1.92*Math.tanh(lag/1.92)*(1-.85*hanging);
  x+=run*cos(angle);z+=run*sin(angle);y-=drop;

  out.push([x,y,z]);
 }

 return out;
}
function tailMesh(){
 const data=new Float32Array((tailSteps+1)*(tailSides+1)*9);
 const ring=Array.from({length:tailSides+1},(_,i)=>[cos(tau*i/tailSides),sin(tau*i/tailSides)]);
 return (animal,t)=>{
  const rest=tailPath(animal,t),path=animal.carry?heldTailPath(animal,t,rest):rest;
  let k=0,right=[0,0,1];
  for(let i=0;i<=tailSteps;i++){
   const u=i/tailSteps,c=path[i],radius=.24+2.56*(1-u)**1.23;
   const dir=unit(sub(path[Math.min(i+1,tailSteps)],path[Math.max(0,i-1)]));
   const up=unit(cross(right,dir));right=cross(dir,up);
   const shade=.969+.023*cos(i*2.8);
   for(const [co,si] of ring){
    for(let j=0;j<3;j++){
     const n=right[j]*co+up[j]*si;
     data[k+j]=c[j]+radius*n;data[k+3+j]=n;data[k+6+j]=skin[j]*shade;
    }
    k+=9;
   }
  }
  return data;
 };
}
