// Left-hand gesture for the virtual model. Joint positions are measured in
// metres. Shape thresholds use palm width, independent of model size and yaw.
// grip starts a hold, open releases it. Neither flag means keep the last state.
function leftPose(sample,anchor,yaw,scale){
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
 // Most of the curl is visible from the knuckle and first hinge, even when
 // a tucked fingertip disappears. Unknown fingers never count as straight.
 function curl(f){
  const base=pt(f,1),hinge=pt(f,2),end=pt(f,4)||pt(f,3);
  if(!base||!hinge||gap(base,hinge)<.009)return null;
  const axis=unit(sub(hinge,base)),towardsPalm=dot(axis,normal);
  if(!end||gap(end,hinge)<.005)return towardsPalm>.63?.68:null;
  const bend=dot(axis,unit(sub(end,hinge)));
  return clamp(Math.max((.97-bend)/.82,(towardsPalm-.32)/.62),0,1);
 }
 const index=curl(1),others=[2,3,4].map(curl).filter(v=>v!==null);
 const bent=others.filter(v=>v>.38).length;
 const aligned=!thumbTip||dot(thumbAxis,unit(sub(thumbTip,thumbIP)))>.12;
 const extended=aligned&&dot(thumbAxis,forward)>-.3;
 const close=separation<.72;
 const grip=index!==null&&index>.38&&extended&&close&&bent>=Math.min(2,others.length)&&bent>0;
 const open=!grip&&((index!==null&&index<.16&&bent<2)||
  (separation>1.05&&!!thumbTip&&bent===0&&others.length>=2));
 const hint=grip?'左手を認識しました':
  index===null||!others.length?'左手を視野に入れてください':
  !extended?'左手の親指を伸ばしてください':
  !close?'親指を人差し指の横へ':
  index<.38?'左手の人差し指を曲げてください':'残りの指を軽く丸めてください';
 const quality=clamp(.32*(index??0)+.26*clamp((.95-separation)/.55,0,1)+
  .2*Number(extended)+.22*Math.min(1,bent/2),0,1);
 if(![...basis,...center,quality].every(Number.isFinite))return null;
 return {center,basis,thumbUV,grip,open,hint,quality};
}
