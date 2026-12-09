// Thresholds are for the virtual model only. The tracker measures no force.
const lessons=[
 ['右手で尾をつまむ','右手を開き、尾のオレンジ色の部分をつまむと落ち着きます'],
 ['手前に移して置く','右手を手前へ動かします。少し浮かせたら、網の高さまで戻します'],
 ['左手で背中をつかむ','左の人差し指を第2関節から内側に曲げ、親指をその横に添えます'],
 ['左手で持ち上げる','右手を離しても大丈夫です。左手の形を保って持ち上げます'],
 ['お腹側を観察する','左手首を返すと模型も回ります。左手を開くと台に戻ります']
];
const restBasis=[1,0,0,0,1,0,0,0,1];
function lessonState(rounds=0){
 return {step:0,ready:false,from:null,shift:0,fold:0,gripSince:null,rounds,help:lessons[0][1],
  lost:null,time:null,opened:0,observed:false,viewTime:0,doneAt:null};
}
function carryVector(m,p){
 return [0,1,2].map(i=>m[i]*p[0]+m[i+3]*p[1]+m[i+6]*p[2]);
}
function relativeBasis(current,start){
 return [0,1,2].flatMap(i=>carryVector(current,[start[i],start[i+3],start[i+6]]));
}
// Unit quaternions avoid flips at a half turn. All matrices are column major.
function toRotation(m){
 const d=[1+m[0]-m[4]-m[8],1-m[0]+m[4]-m[8],1-m[0]-m[4]+m[8],1+m[0]+m[4]+m[8]];
 const k=d.indexOf(Math.max(...d));
 const x=m[5]-m[7],y=m[6]-m[2],z=m[1]-m[3],xy=m[3]+m[1],xz=m[6]+m[2],yz=m[5]+m[7];
 return unit([[d[0],xy,xz,x],[xy,d[1],yz,y],[xz,yz,d[2],z],[x,y,z,d[3]]][k]);
}
function fromRotation([x,y,z,w]){
 return [1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y),
  2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x),
  2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)];
}
function blendRotation(a,b,u){
 const weight=dot(a,b)<0?-u:u;
 return unit(add(mul(a,1-u),mul(b,weight)));
}
// V13's nose-to-rump line leans 17 degrees in the reference view. The
// independent muzzle yaw hid another 2.9 degrees of body lean. Straighten
// both in the hand frame, never relative to the camera.
const defaultGripTilt='palm';
const palmCorrection=34.1;
const heldContact=[-30,30,0];
const palmTrims={
 palm:palmCorrection,
 left5:palmCorrection+5,left10:palmCorrection+10,left20:palmCorrection+20,
 right5:palmCorrection-5,right10:palmCorrection-10,right20:palmCorrection-20
};
const thumbTrim={...palmTrims,v13:54,thumb:0,thumbLeft:10,thumbRight:-10};
function usesCrease(mode){return Object.hasOwn(palmTrims,mode)}
function heldHeadYaw(mode=defaultGripTilt,seconds=0){
 return usesCrease(mode)?0:.135+.012*Math.sin(seconds*1.8);
}
function useThumb(mode){return Object.hasOwn(thumbTrim,mode)}
// In the palm frame, +X runs from index to pinky, +Y points to the knuckles
// and +Z is the palm normal. Mouse -X points to its nose, -Y to its belly.
function thumbFrame(palm,[u,v],trim=0){
 const m=[];
 for(let i=0;i<3;i++){
  m[i]=-u*palm[i]-v*palm[3+i];
  m[3+i]=-palm[6+i];
  m[6+i]=v*palm[i]-u*palm[3+i];
 }
 return withGripTilt(m,trim);
}
function withGripTilt(wrist,degrees){
 if(!degrees)return wrist;
 const angle=degrees*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
 const m=wrist.slice();
 for(let i=0;i<3;i++){
  m[i]=c*wrist[i]+s*wrist[6+i];
  m[6+i]=c*wrist[6+i]-s*wrist[i];
 }
 return m;
}
// Estimate the contact-to-crease distance at acquisition. Limit variation
// with a hand-width prior and freeze it for the entire hold.
function creaseDistance(pose){
 if(!pose.thumbUV||!pose.ipUV||!Number.isFinite(pose.widthMM))return 11.5;
 const side=thumbFrame(restBasis,pose.thumbUV,palmCorrection).slice(6,8);
 const width=clamp(pose.widthMM,48,72);
 return clamp(-.55*dot(pose.ipUV,side),.17*width,.23*width);
}
function gripDisplacement(mode,trim=0,distance=11.5,mm=1){
 return usesCrease(mode)?[3.5*mm,0,(clamp(trim,-10,10)-distance)*mm]:[0,0,0];
}
function previewBasis(degrees,setting=defaultGripTilt){
 const d=degrees*Math.PI/180;
 const upright=[0,-1,0, Math.sin(d),0,Math.cos(d), -Math.cos(d),0,Math.sin(d)];
 if(!useThumb(setting))return withGripTilt(upright,setting-18);
 // Match the observed V13 line after its independent muzzle rotation.
 const a=34.1*Math.PI/180;
 const palm=[Math.cos(a),-Math.sin(a),0, Math.sin(a),Math.cos(a),0, 0,0,1];
 const end=thumbFrame(palm,[0,1],thumbTrim[setting]);
 const roll=Math.PI-d;
 const spin=[1,0,0, 0,Math.cos(roll),Math.sin(roll), 0,-Math.sin(roll),Math.cos(roll)];
 return [0,3,6].flatMap(i=>carryVector(end,spin.slice(i,i+3)));
}
function carryState(){
 return {posture:0,align:0,matrix:restBasis.slice(),rotation:[0,0,0,1],pivot:[-12,35,0],shift:[0,0,0],returning:null};
}
function floorLimit(c){
 // Approximate a lower envelope with landmarks at the nose, ears, feet and rump.
 let lowest=0;
 for(const [x,radius,bottom,top] of [[-57,6,8,22],[-35,14,6,39],[-31,29,1,13],[-15,16,0,38],
                                     [0,16,0,37],[26,20,0,39],[31,33,0,13],[39,25,1,18],[49,8,5,26]]){
  for(const z of [-radius,radius])for(const y of [bottom,top]){
   const local=sub([x,y,z],c.pivot);
   lowest=Math.min(lowest,c.pivot[1]+c.matrix[1]*local[0]+c.matrix[4]*local[1]+c.matrix[7]*local[2]);
  }
 }
 c.shift[1]=Math.max(-lowest,c.shift[1]);
}
function endCarry(a,t){
 const c=a.carry;
 if(c&&!c.returning)c.returning={t,posture:c.posture,rotation:c.rotation.slice(),shift:c.shift.slice(),x:a.x};
}
function resetPractice(a){
 if(!a.roam||a.carry)a.touch=0;
 if(a.roam&&a.lesson.from)resumeRoaming(a);
 a.lesson=lessonState(a.lesson.rounds);a.carry=null;a.x=0;a.action='1 / 5　'+lessons[0][0];
}
function carryFrame(a,t,dt,pose,viewer){
 const q=a.lesson,c=a.carry;
 if(c.returning){
  a.action='台に戻ります';q.help='指を開いて次の練習を始められます';
  const raw=clamp((t-c.returning.t)/620,0,1),u=raw*raw*(3-2*raw);
  c.posture=c.returning.posture*(1-u);
  c.rotation=blendRotation(c.returning.rotation,[0,0,0,1],u);
  c.matrix=fromRotation(c.rotation);c.shift=mul(c.returning.shift,1-u);
  floorLimit(c);a.x=c.returning.x*(1-u);q.fold=1-u;a.touch=q.fold;
  if(raw>=1)resetPractice(a);
  return;
 }
 if(!pose){
  q.lost??=t;q.opened=0;q.viewTime=0;
  a.action='左手を確認中';q.help='左手を視野に戻してください';
  if(t-q.lost>950)endCarry(a,t);
  return;
 }
 if(q.lost!==null&&t-q.lost>950){endCarry(a,t);return}
 q.lost=null;
 q.opened=pose.open?q.opened+dt:0;
 if(q.opened>145){endCarry(a,t);return}
 if(pose.open)return;
 c.posture+=(1-c.posture)*(1-Math.exp(-dt/85));
 const travel=sub(pose.center,c.startCenter),lift=travel[1];
 // Ease in above the tabletop. The hand continues to control all three axes.
 const rise=clamp((travel[1]-5)/30,0,1);
 const eased=rise*rise*(3-2*rise),mode=a.gripTilt??defaultGripTilt;
 const relative=relativeBasis(pose.basis,c.startBasis);
 let target;
 if(useThumb(mode)&&c.thumbUV){
  // Keep the angle captured at acquisition, even when the thumb disappears
  // behind the other fingers. Only the palm frame moves after the lift.
  c.align=Math.max(c.align,eased);
  const aligned=thumbFrame(pose.basis,c.thumbUV,thumbTrim[mode]);
  target=blendRotation(toRotation(relative),toRotation(aligned),c.align);
  // Solve for translation at the shoulder in the same frame as the rotation.
  // Both transform components then pass through the same tracking filter.
  const shoulder=add(c.pivot,carryVector(aligned,sub(heldContact,c.pivot)));
  // Position and tilt are independent. Tilt always pivots around the new
  // shoulder, and changes in palm orientation rotate the whole offset.
  const nominal=thumbFrame(pose.basis,c.thumbUV,palmCorrection);
  const delta=carryVector(nominal,gripDisplacement(mode,a.gripPosition,c.crease,c.mm));
  const offset=sub(add(c.startCenter,delta),add(shoulder,[a.x,0,0]));
  for(let i=0;i<3;i++)travel[i]+=c.align*offset[i];
 }else{
  target=toRotation(withGripTilt(relative,typeof mode==='number'?mode*eased:0));
 }
 const gain=1-Math.exp(-dt/35);
 c.rotation=blendRotation(c.rotation,target,gain);
 c.matrix=fromRotation(c.rotation);
 c.shift=add(c.shift,mul(sub(travel,c.shift),gain));
 floorLimit(c);
 if(q.step===3&&lift>22)q.step=4;
 const belly=carryVector(c.matrix,[0,-1,0]);
 const center=add(add(c.pivot,c.shift),add([a.x,0,0],carryVector(c.matrix,sub([6,15,0],c.pivot))));
 const towards=viewer?unit(sub(viewer,center)):[0,1,0];
 // Check visibility only for feedback. Never force or lock the wrist angle.
 const facing=dot(belly,towards)>.55&&lift>18;
 q.viewTime=facing?q.viewTime+dt:0;
 if(q.step===4&&q.viewTime>220&&!q.observed){q.observed=true;q.rounds++;q.doneAt=t}
 a.action=q.observed?'お腹側を確認　'+q.rounds+' 回':(q.step+1)+' / 5　'+lessons[q.step][0];
 q.help=q.observed?'そのまま観察できます。左手を開くと戻ります':lessons[q.step][1];
}
const gripDuration=180;
function cancelGrip(q){
 q.gripSince=null;q.fold=0;
}
// A right-hand hold has its own horizontal frame. Keep the acquired
// point under the pinch as the body swings, pitches and translates.
function startDrag(a,p,t){
 const q=a.lesson,r=a.roam;
 const path=tailPath({...a,headings:a.headings?.slice()},t);
 let ring=3;
 for(let k=4;k<=Math.round(tailSteps*.32);k++){
  if(Math.hypot(...sub(path[k],q.from))<Math.hypot(...sub(path[ring],q.from)))ring=k;
 }
 r.tailPin={path,ring,weight:1};
 q.drag={start:p.slice(),p:p.slice(),origin:r.angle,goal:r.angle,ring,
  moved:false,settled:false,high:false,limited:false};
}
// First pitch about the forefeet, then let the whole body clear the mesh.
// The carry renderer supplies the same rigid transform to the mesh and tail.
function setTailLift(r,rise,point,ring){
 if(rise<.45){r.liftPose=null;return}
 const [x,y]=point,s=Math.min(.48,rise/(Math.max(x,42)+38)),c=Math.sqrt(1-s*s);
 const h=rise-x*s+y*(1-c);
 r.liftPose={matrix:[c,s,0,-s,c,0,0,0,1],pivot:[0,0,0],shift:[0,h,0],
  rise,point,ring,posture:0};
}
function steerTail(a,p,dt){
 const q=a.lesson,r=a.roam,d=q.drag;
 const raw=sub(p,d.start),travel=Math.hypot(raw[0],raw[2]);
 // Ignore small optical jitter and keep the heading when the hand stops.
 if(!d.moved&&travel<2&&raw[1]<9)return;
 const gain=1-Math.exp(-dt/26);
 const jump=sub(p,d.p);
 d.p=add(d.p,mul(jump,Math.min(gain,dt*.95/(Math.hypot(...jump)||1))));
 const delta=sub(d.p,d.start),span=Math.hypot(delta[0],delta[2]);
 const wrap=x=>Math.atan2(sin(x),cos(x));
 if(span>12){
  const dir=Math.atan2(-delta[2],delta[0]);
  const u=clamp((span-12)/44,0,1);
  // Unwrap the pull direction before interpolating a near-180-degree turn.
  let change=wrap(dir-d.origin);
  if(d.turn!=null)change=d.turn+wrap(change-d.turn);
  d.turn=change;
  d.goal=d.origin+change*u*u*(3-2*u);
 }
 const error=wrap(d.goal-r.angle);
 r.angle+=clamp(error*(1-Math.exp(-dt/65)),-dt*.007,dt*.007);
 const rise=clamp(delta[1]-8,0,72);
 setTailLift(r,rise,q.from,d.ring);
 const local=r.liftPose?carryVector(r.liftPose.matrix,q.from):q.from;
 const [x,z]=rotateXZ(local[0],local[2],r.angle);
 const tx=d.p[0]-x,tz=d.p[2]-z;
 r.x=clamp(tx,-155,155);r.z=clamp(tz,-155,155);
 d.limited=Math.hypot(r.x-tx,r.z-tz)>6||delta[1]>87;
 d.moved=true;
 d.high=!!r.liftPose||raw[1]>12;
 d.pulled=travel>=7||d.pulled;
 d.settled=!d.high&&!d.limited&&Math.abs(error)<.10&&Math.hypot(jump[0],jump[2])<14;
}
function practiceFrame(a,t,hands,pose,viewer){
 const r=a.roam;
 if(!r)return localPracticeFrame(a,t,hands,pose,viewer);
 const dt=clamp(t-(r.time??t),0,50),q=a.lesson;
 const right=hands.find(h=>h.id==='right');
 if(r.tailPin&&(!q.from||a.carry)){
  r.tailPin.weight-=dt/200;
  if(r.tailPin.weight<=0)r.tailPin=null;
 }
 if(!q.from&&r.liftPose){
  const l=r.liftPose;
  setTailLift(r,Math.max(0,l.rise-dt*.27),l.point,l.ring);
 }
 advanceRoaming(a,t);
 if(q.drag&&!a.carry&&right&&right.gap<=35)steerTail(a,right.p,dt);
 const vector=([x,y,z])=>{
  const [u,v]=rotateXZ(x,z,-r.angle);
  return [u,y,v];
 };
 const point=p=>vector([p[0]-r.x,p[1],p[2]-r.z]);
 const localHands=right?[{...right,p:point(right.p)}]:[];
 const left=pose&&{...pose,center:point(pose.center),
  basis:[0,3,6].flatMap(i=>vector(pose.basis.slice(i,i+3)))};
 a.x=0;a.z=0;a.angle=r.angle;
 if(!q.from&&r.liftPose){
  q.ready=false;a.action='網に戻ります';q.help='右手を開いてください';
 }else{
  localPracticeFrame(a,t,localHands,left,viewer&&point(viewer));
  if(a.lesson===q&&q.from&&!q.drag){r.velocity=0;startDrag(a,right.p,t)}
 }
 a.x=r.x;a.z=r.z;
}
function previewRoam(a,t,pressed,delta=[0,0,0]){
 // The synthetic hand also stays in placement coordinates while turning.
 const r=a.roam,q=a.lesson;
 const [x,z]=rotateXZ(57,0,r.angle);
 const p=q.drag?add(q.drag.start,delta):[r.x+x,9,r.z+z];
 const closing=pressed&&(q.ready||q.from);
 practiceFrame(a,t,[{id:'right',gap:closing?14:46,p}],null,null);
}
function atMovingTail(a,t,p){
 const x=p[0]-a.x,y=p[1],z=p[2];
 if(x<36||x>83||y< -8||y>30||Math.abs(z)>35)return false;
 // Sample the exact, lagging tail without consuming the renderer's history.
 const path=tailPath({...a,headings:a.headings?.slice()},t);
 for(let i=3;i<=Math.round(tailSteps*.32);i++){
  const [u,v,w]=path[i];
  if(Math.hypot(x-u,z-w)<13&&Math.abs(y-v)<19)return true;
 }
 return false;
}
function localPracticeFrame(a,t,hands,pose,viewer){
 const q=a.lesson;
 const interval=q.time===null?0:t-q.time,dt=clamp(interval,0,65);q.time=t;
 if(a.carry){carryFrame(a,t,dt,pose,viewer);return}
 if(interval>80||interval<0)cancelGrip(q);
 const move=step=>{q.step=step;q.help=lessons[step][1];q.gripSince=null};
 const cue=()=>{a.action=(q.step+1)+' / 5　'+lessons[q.step][0]};
 cue();
 const tail=hands.find(h=>h.id==='right');
 if(!tail){
  q.ready=false;cancelGrip(q);q.lost??=t;
  q.help='右手を視野に入れ、指を開いてください';
  if(t-q.lost>720&&q.from)resetPractice(a);
  return;
 }
 q.lost=null;
 if(!q.from){
  if(tail.gap>34){q.ready=true;q.help=lessons[0][1]}
  if(tail.gap>=24||!q.ready)return;
  q.ready=false;
  const [x,y,z]=tail.p;
  const hit=a.roam?atMovingTail(a,t,tail.p):x>=42&&x<=76&&y>=-7&&y<=30&&Math.abs(z)<=18;
  if(!hit){q.help='尾の色が変わった部分で、右手の指を開き直します';return}
  q.from=tail.p.slice();move(1);cue();return;
 }
 if(tail.gap>35){resetPractice(a);return}
 if(q.drag){
  const d=q.drag;
  if(!d.pulled||!d.settled){
   cancelGrip(q);move(1);cue();
   if(d.limited)q.help='配置した場所の近くに右手を戻してください';
   else if(d.high)q.help='移動中です。右手を網の高さまで下ろしてください';
   else if(d.pulled)q.help='位置が決まったら、右手をそのまま止めます';
   return;
  }
  if(q.step===1){move(2);cue();return}
 }else{
  // Non-roaming reference poses use the original short straight pull.
  const [dx,dy,dz]=sub(tail.p,q.from);
  if(Math.abs(dy)>29||Math.abs(dz)>34||dx>50||dx< -22){
   q.help='右手を最初につまんだ位置の近くへ戻します';cancelGrip(q);return;
  }
  q.shift=clamp(dx,0,20);a.x=q.shift*.35;
  if(q.step===1){
   q.help=lessons[1][1];
   if(dx>=7&&Math.abs(dy)<18&&Math.abs(dz)<20)move(2);
   cue();return;
  }
  if(dx<3){q.fold=0;move(1);cue();return}
 }
 if(!pose){cancelGrip(q);q.help='左手の甲と指を視野に入れてください';return}
 const [x,y,z]=pose.center;
 const near=Math.abs(x-a.x+12)<25&&Math.abs(y-35)<25&&Math.abs(z)<23;
 q.help=!near?'左の親指と人差し指をオレンジ色の背中へ':pose.hint;
 if(!near||!pose.grip){cancelGrip(q);return}
 // Average only during a continuous valid grip, before any wrist roll.
 if(q.gripSince===null){q.gripSince=t;q.thumbSum=[0,0];q.distanceSum=0;q.sampleTime=0}
 q.distanceSum+=creaseDistance(pose)*dt;q.sampleTime+=dt;
 if(pose.thumbUV)q.thumbSum=add(q.thumbSum,mul(pose.thumbUV,dt));
 q.fold=clamp((t-q.gripSince)/gripDuration,0,1);
 if(q.fold<1)return;
 a.carry=carryState();
 a.carry.crease=q.sampleTime?q.distanceSum/q.sampleTime:11.5;a.carry.mm=pose.mm??1;
 a.carry.thumbUV=Math.hypot(...q.thumbSum)>1?unit(q.thumbSum):null;
 a.carry.startBasis=pose.basis.slice();a.carry.startCenter=pose.center.slice();
 q.fold=1;a.touch=1;move(3);cue();
}
