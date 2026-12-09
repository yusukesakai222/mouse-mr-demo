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
 history.push({t,yaw,d:a.distance});
 while(history.length>2&&history[1].t<t-1250)history.shift();
 let cursor=history.length-1;
 function delayed(age){
  const time=t-age;
  while(cursor>0&&history[cursor].t>time)cursor--;
  const older=history[cursor],newer=history[cursor+1];
  return newer?older.yaw+(newer.yaw-older.yaw)*clamp((time-older.t)/(newer.t-older.t),0,1):older.yaw;
 }
 // Faster practice runs use the distance travelled as an additional
 // bound on lag. At a stop the time limit still brings the tip to rest.
 let distanceCursor=history.length-1;
 function previousHeading(u){
  let age=1120*u;
  if(a.roam){
   const target=a.distance-81*u;
   while(distanceCursor>0&&history[distanceCursor].d>target)distanceCursor--;
   const p=history[distanceCursor],q=history[distanceCursor+1];
   if(q&&q.d>p.d){
    const ageByDistance=t-p.t-(q.t-p.t)*clamp((target-p.d)/(q.d-p.d),0,1);
    age=Math.min(age,ageByDistance);
   }
  }
  return delayed(age);
 }
 const pin=a.roam?.tailPin;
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
  let drop=freeDrop*Math.tanh(Math.max(0,y-floor)*.14/freeDrop);
  const turn=yaw-previousHeading(u);
  const lag=1.46*turn*(1-Math.exp(-u*8));
  let angle=angleBase+1.92*Math.tanh(lag/1.92)*(1-.85*hanging);
  if(pin&&i<pin.ring+15){
   // Follow the originally grasped curve up to the fingers. Blend tangent
   // directions past them so turning never stretches the remaining chain.
   const p=pin.path[i-1],q=pin.path[i],u=clamp((i-pin.ring)/15,0,1);
   const w=pin.weight*(1-u*u*(3-2*u));
   const turn=Math.atan2(q[2]-p[2],q[0]-p[0])-angle;
   angle+=w*Math.atan2(sin(turn),cos(turn));
   drop+=(p[1]-q[1]-drop)*w;
  }
  const run=Math.sqrt(Math.max(0,ds*ds-drop*drop));
  x+=run*cos(angle);z+=run*sin(angle);y-=drop;

  out.push([x,y,z]);
 }

 return out;
}
function tailMesh(){
 const data=new Float32Array((tailSteps+1)*(tailSides+1)*9);
 const ring=Array.from({length:tailSides+1},(_,i)=>[cos(tau*i/tailSides),sin(tau*i/tailSides)]);
 return (animal,t)=>{
  const rest=tailPath(animal,t),path=animal.carry||animal.roam?.liftPose?heldTailPath(animal,t,rest):rest;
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

// Guided practice has its own bounded route, independent of free observation.
// The two loops meet at the placement point with the same tangent. Sampling
// by arc length avoids jumps in velocity at the joins between Bezier spans.
function makeRoamPath(start={x:0,z:0,angle:0},spans=[
  [-34,0,-73,-11,-73,17],[-73,42,-54,53,-32,53],
  [12,53,-3,-50,41,-50],[63,-50,74,-38,74,-16],[74,11,35,0,0,0],
  [-36,0,-64,4,-64,-21],[-64,-44,-44,-53,-23,-53],
  [26,-53,-6,45,38,45],[64,45,76,31,76,14],[76,-11,36,0,0,0]
 ]){
 let {x,z}=start;
 const path=[{...start,d:0}];
 for(const [u,v,w,y,ex,ez] of spans){
  for(let j=1;j<=48;j++){
   const f=j/48,g=1-f;
   const p=(a,b,c,d)=>g*g*g*a+3*f*g*g*b+3*f*f*g*c+f*f*f*d;
   const tangent=(a,b,c,d)=>g*g*(b-a)+2*f*g*(c-b)+f*f*(d-c);
   const nx=p(x,u,w,ex),nz=p(z,v,y,ez),last=path.at(-1);
   const yaw=Math.atan2(tangent(z,v,y,ez),-tangent(x,u,w,ex));
   const angle=last.angle+Math.atan2(sin(yaw-last.angle),cos(yaw-last.angle));
   path.push({x:nx,z:nz,angle,d:last.d+Math.hypot(nx-last.x,nz-last.z)});
  }
  x=ex;z=ez;
 }
 return path;
}
let roamingPath;
function roamPoint(distance,r){
 let path=roamingPath??=makeRoamPath();
 let d=(distance+(r?.phase??0))%path.at(-1).d,turn=r?.turnOffset??0;
 if(r?.join&&distance<r.join.end){
  path=r.join.path;d=distance-r.join.start;turn=0;
 }
 let lo=0,hi=path.length-1;
 while(hi-lo>1){
  const mid=(lo+hi)>>1;
  if(path[mid].d<d)lo=mid;else hi=mid;
 }
 const a=path[lo],b=path[hi],t=(d-a.d)/(b.d-a.d);
 return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,angle:a.angle+(b.angle-a.angle)*t+turn};
}
function enableRoaming(a,rate=1){
 a.roam={...roamPoint(0),rate,time:null,elapsed:0,pull:0,velocity:0};
 a.distance=0;a.x=0;a.z=0;a.angle=0;a.speed=0;
}
// Connect the actual set-down point to a forward-facing stretch of the
// original route. Keep the gait clock and tail history independent of phase.
function resumeRoaming(a){
 const r=a.roam;
 if(!r||!r.rate)return;
 r.velocity=0;
 const old=roamPoint(a.distance,r);
 if(Math.hypot(old.x-r.x,old.z-r.z,old.angle-r.angle)<1e-7)return;
 const wrap=v=>Math.atan2(sin(v),cos(v));
 const inside=(x,z)=>x>=Math.min(r.x,-76)&&x<=Math.max(r.x,76)&&z>=Math.min(r.z,-53)&&z<=Math.max(r.z,53);
 let best=Infinity,goal;
 for(const p of roamingPath){
  const dx=p.x-r.x,dz=p.z-r.z,d=Math.hypot(dx,dz);
  if(d<31)continue;
  const h=Math.min(36,d/3);
  if(!inside(p.x+h*cos(p.angle),p.z-h*sin(p.angle)))continue;
  const heading=Math.atan2(dz,-dx),entry=wrap(p.angle-heading);
  if(Math.abs(entry)>1.05)continue;
  const steer=wrap(heading-r.angle);
  const score=d+53*Math.abs(steer)+42*Math.abs(entry);
  if(score<best){best=score;goal={p,d,steer}}
 }
 if(!goal){
  const p=roamingPath[0],d=Math.hypot(r.x,r.z);
  goal={p,d,steer:wrap(Math.atan2(-r.z,r.x)-r.angle)};
 }
 const {p,d,steer}=goal;
 // A partial turn on the spot keeps the connector from doubling back.
 const h=Math.min(36,d/3);
 const start={x:r.x,z:r.z,angle:r.angle+steer-clamp(steer,-.78,.78)};
 // Both control handles must be inside the work area without changing
 // the final tangent. Turn in place first if the initial handle would leave.
 if(!inside(r.x-h*cos(start.angle),r.z+h*sin(start.angle)))start.angle=r.angle+steer;
 const path=makeRoamPath(start,[[r.x-h*cos(start.angle),r.z+h*sin(start.angle),
  p.x+h*cos(p.angle),p.z-h*sin(p.angle),p.x,p.z]]);
 const end=a.distance+path.at(-1).d,length=roamingPath.at(-1).d;
 r.phase=(p.d-end%length+length)%length;
 r.turnOffset=Math.round((path.at(-1).angle-p.angle)/tau)*tau;
 r.join={path,start:a.distance,end};
}
function advanceRoaming(a,t){
 const r=a.roam;
 const dt=r.time===null?0:clamp((t-r.time)*.001,0,.05);
 r.time=t;
 const locked=!!(a.lesson.from||a.carry||r.liftPose);
 // Ease the change in head posture on contact and let the carry animation
 // take over once the left hand owns the model.
 if(!a.carry)a.touch+=((locked?.65:0)-a.touch)*(1-Math.exp(-dt*11));
 if(locked){
  // The point of contact stays fixed. Settle the stride without drifting
  // through stationary fingers, even during a brief tracking interruption.
  r.velocity=0;
  a.speed*=Math.exp(-dt*28);
  if(a.speed<.5)a.speed=0;
 }else if(r.join&&a.distance===r.join.start&&Math.abs(r.angle-r.join.path[0].angle)>1e-6){
  const turn=dt*4.6*r.rate;
  r.angle+=clamp(r.join.path[0].angle-r.angle,-turn,turn);
  a.speed=0;
 }else if(r.rate){
  r.elapsed+=dt;
  const e=r.elapsed;
  // Short bouts of sniffing present a target between faster runs.
  const pulse=.5+.5*cos(2.65*e+.66*sin(1.47*e));
  const run=clamp((pulse-.10)/.18,0,1);
  const target=(114+31*sin(3.2*e)+15*cos(1.13*e))*run*run*(3-2*run);
  const ahead=roamPoint(a.distance+12,r);
  const bend=Math.abs(Math.atan2(sin(ahead.angle-r.angle),cos(ahead.angle-r.angle)));
  const speed=r.rate*Math.min(target,48/Math.max(bend,.01));
  r.velocity+=(speed-r.velocity)*(1-Math.exp(-dt*(speed<r.velocity?16:9)));
  if(r.velocity<.5)r.velocity=0;
  let step=r.velocity*dt;
  // Limit angular speed on short connectors, including long XR frames.
  if(r.join){
   const turnsTooFast=d=>Math.abs(roamPoint(a.distance+d,r).angle-r.angle)>dt*5;
   if(turnsTooFast(step)){
    let lo=0,hi=step;
    for(let i=0;i<10;i++){
     const mid=(lo+hi)/2;
     if(turnsTooFast(mid))hi=mid;else lo=mid;
    }
    step=lo;
   }
  }
  a.distance+=step;
  if(step>0)Object.assign(r,roamPoint(a.distance,r));
  if(r.join&&a.distance>=r.join.end)r.join=null;
  a.speed=r.velocity;
 }
 a.curl+=((a.speed<8?1:0)-a.curl)*(1-Math.exp(-dt*(a.speed<8?2.3:10)));
}
