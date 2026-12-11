const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,k)=>a.map(x=>x*k),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>mul(a,1/(Math.hypot(...a)||1)),rotateXZ=(x,z,a)=>[x*Math.cos(a)-z*Math.sin(a),x*Math.sin(a)+z*Math.cos(a)],localFinger=(p,anchor,yaw,scale)=>{const q=sub([p.x,p.y,p.z],anchor),v=rotateXZ(q[0],q[2],-yaw);return[v[0]/scale,q[1]/scale,v[1]/scale]};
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
// Left-hand gesture for the virtual model. Joint positions are measured in
// metres. Shape thresholds use palm width, independent of model size and yaw.
// grip starts a hold, open releases it. Neither flag means keep the last state.
function leftPose(sample,anchor,yaw,scale,pairOnly=false){
 if(!sample?.digits||!sample.wrist?.p||!(scale>0))return null;
 const pt=(finger,joint)=>sample.digits[finger]?.[joint]?.p;
 const w=sample.wrist.p,knuckles=[1,2,3,4].map(f=>pt(f,1));
 const first=knuckles.findIndex(Boolean),last=knuckles.findLastIndex(Boolean);
 if(first<0||last-first<2)return null;
 const left=knuckles[first],right=knuckles[last];
 const span=sub(right,left),width=Math.hypot(...span)*3/(last-first);
 if(width<.032||width>.115)return null;
 // Estimate the same palm centre if one of the outside joints drops out.
 const middle=add(left,mul(span,(1.5-first)/(last-first)));
 const forward=unit(sub(middle,w)),surface=cross(unit(span),forward);
 if(Math.hypot(...surface)<.45||Math.hypot(...sub(middle,w))<.03)return null;
 const normal=unit(surface),across=unit(cross(forward,normal));
 const rotate=v=>{const [x,z]=rotateXZ(v[0],v[2],-yaw);return [x,v[1],z]};
 const basis=[...rotate(across),...rotate(forward),...rotate(normal)];
 const length=v=>Math.hypot(...v);
 const gap=(a,b)=>length(sub(a,b));
 const thumbBase=pt(0,1),thumbIP=pt(0,2),thumbTip=pt(0,3);
 const indexMCP=pt(1,1),indexPIP=pt(1,2);
 if(!indexMCP||!indexPIP||!thumbIP||!thumbBase||gap(thumbIP,thumbBase)<.008)return null;
 // An extended thumb often rests against the side of the bent index finger.
 // Use the pad and the nearest part of the index, not a tip-to-tip pinch.
 const thumbAxis=unit(sub(thumbIP,thumbBase));
 // Project the thumb onto the palm. These coordinates are independent of
 // headset yaw and survive wrist rotation. A foreshortened thumb is unreliable.
 function thumbProjection(end){
  if(!end||gap(end,thumbBase)<.008)return null;
  const d=unit(sub(end,thumbBase)),uv=[dot(d,across),dot(d,forward)];
  return Math.hypot(...uv)>.36&&uv[1]>.08?unit(uv):null;
 }
 const thumbUV=thumbProjection(thumbTip)||thumbProjection(thumbIP);
 const pad=thumbTip?add(thumbIP,mul(sub(thumbTip,thumbIP),.69)):
  add(thumbIP,mul(thumbAxis,.22*width));
 const nearest=(a,b)=>{
  const v=sub(b,a);
  return add(a,mul(v,clamp(dot(sub(pad,a),v)/Math.max(1e-9,dot(v,v)),0,1)));
 };
 const from=add(indexMCP,mul(sub(indexPIP,indexMCP),.46));
 const side=nearest(from,indexPIP),indexDIP=pt(1,3);
 const alt=indexDIP?nearest(indexPIP,indexDIP):side;
 const contact=gap(side,pad)<gap(alt,pad)?side:alt;
 const separation=gap(contact,pad)/width;
 const [x,y,z]=mul(add(pad,contact),.5);
 const center=localFinger({x,y,z},anchor,yaw,scale);
 // A knuckle can flex with the rest of the finger completely straight.
 // Require independent evidence of a bend downstream of the knuckle.
 // Keep the broader V11 estimate only for detecting a deliberate release.
 function finger(f){
  const base=pt(f,1),hinge=pt(f,2),dip=pt(f,3),end=pt(f,4)||dip;
  if(!base||!hinge||gap(base,hinge)<.009)return {};
  const axis=unit(sub(hinge,base)),towardsPalm=dot(axis,normal);
  if(!end||gap(end,hinge)<.005)return {legacy:towardsPalm>.63 ? .68 : null};
  const distal=unit(sub(end,hinge)),bend=dot(axis,distal);
  const legacy=clamp(Math.max((.97-bend)/.82,(towardsPalm-.32)/.62),0,1);
  // For the index, require both segments at the PIP. A curled fingertip
  // alone is not evidence, and an untracked tip is fine if the DIP is seen.
  if(f===1&&!dip)return {legacy};
  const next=dip||end;
  if(gap(next,hinge)<.005)return {legacy};
  const middle=unit(sub(next,hinge));
  const inward=dot(axis,forward)*dot(middle,normal)-towardsPalm*dot(middle,forward);
  // Index threshold: more than 60 degrees of flexion, directed inward.
  const folded=dot(axis,middle)<(f===1 ? .5 : .81)&&inward>.28&&
   dot(distal,forward)<(f===1 ? .30 : .46)&&dot(sub(end,base),normal)>.12*width;
  return {legacy,folded};
 }
 const pointer=finger(1),support=[2,3,4].map(finger);
 const index=pointer.legacy,others=support.map(v=>v.legacy).filter(v=>v!=null);
 const bent=others.filter(v=>v>.38).length;
 const alignment=thumbTip?dot(thumbAxis,unit(sub(thumbTip,thumbIP))):1;
 const known=support.filter(v=>v.folded!==undefined);
 const straightThumb=thumbUV&&thumbUV[1]>.42&&alignment>.55&&dot(thumbAxis,forward)>.22;
 const tip=pt(1,4);
 const pinching=tip&&thumbTip&&gap(tip,thumbTip)<Math.max(.27*width,gap(contact,pad)*.94);
 // Across points from the index to the little finger. A thumb resting
 // across a fist is on the wrong side even if the two joints are close.
 const beside=separation<.50&&dot(sub(contact,pad),across)>-.055*width;
 let issue='';
 if(pointer.folded===undefined){
  issue='左の人差し指が見える位置へ';
 }else if(!pointer.folded){
  issue='左の人差し指を第2関節から内側へ曲げます';
 }else if(pinching){
  issue='指先同士を離し、親指を人差し指の横へ';
 }else if(!straightThumb){
  issue='左の親指を伸ばします';
 }else if(!beside){
  issue='親指の腹を人差し指の横に近づけます';
 }else if(!pairOnly&&known.length<2){
  issue='中指・薬指・小指が見える位置へ';
 }else if(!pairOnly&&known.some(v=>!v.folded)){
  issue='中指・薬指・小指を丸めます';
 }
 const grip=!issue,hint=issue||'その形を少し保ちます';
 // Entry is deliberately stricter than release. A failed entry test
 // (e.g. an occluded finger during wrist roll) never opens the hand.
 const open=!grip&&((index!=null&&index<.16&&bent<2)||
  (separation>1.05&&!!thumbTip&&bent===0&&others.length>=2));
 const quality=Number(!!pointer.folded)*(
  .4+.2*Number(!!straightThumb)+.2*Number(beside&&!pinching)+
  .2*Number(pairOnly||(known.length>=2&&known.every(v=>v.folded))));
 if(![...basis,...center,quality].every(Number.isFinite))return null;
 // Relative to the contact, in the palm plane and in physical millimetres.
 // The thumb joint is a proxy for the crease. No skin contour is tracked.
 const ipDelta=sub(thumbIP,[x,y,z]);
 const ipUV=[dot(ipDelta,across)*1000,dot(ipDelta,forward)*1000];
 return {center,basis,thumbUV,grip,open,hint,quality,ipUV,widthMM:width*1000,mm:.001/scale};
}

export {readHand,leftPose};
