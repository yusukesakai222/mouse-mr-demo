// Preserve the mesh's model-space coordinates. The second row of the hand
// rotation is world up expressed in that space, so only the root height must
// be transformed. Both eyes receive the same chain, with the first ring fixed.
const heldTailBends=new WeakMap();
export function heldTailPath(animal,t,restPath){
 const carry=animal.carry||animal.roam?.liftPose;
 if(!carry||restPath.length<2)return restPath;
 const {matrix:m,pivot,shift}=carry,root=restPath[0];
 const ux=m[1],uy=m[4],uz=m[7];
 let height=pivot[1]+shift[1]+ux*(root[0]-pivot[0])+uy*(root[1]-pivot[1])+uz*(root[2]-pivot[2]);
 const blend=Math.min(1,Math.max(0,(height-root[1])/44)+(1-uy)*.9+Math.abs(ux)*1.6);
 if(blend<1e-6){heldTailBends.delete(animal);return restPath}
 const lift=blend*blend*(3-2*blend);
 // Rotate the outgoing tangent from the rump axis toward gravity. Use a
 // wider bend if the rump points up, so the chain goes around the trunk.
 const lateral=Math.hypot(uy,uz),arc=Math.atan2(lateral,-ux);
 // When the rump points vertically up the bend plane is ambiguous.
 // Carry the previous plane through that pole so crossing it cannot flip
 // the tail from one side of the trunk to the other in a single frame.
 const old=heldTailBends.get(animal),elapsed=old?t-old.time:Infinity;
 const sample=lateral>1e-6?Math.atan2(-uz,-uy):Math.PI;
 let phase=sample;
 if(elapsed>=0&&elapsed<250&&arc>1.62){
  const diff=Math.atan2(Math.sin(sample-old.phase),Math.cos(sample-old.phase));
  const step=elapsed*.005*Math.min(1,lateral/.18);
  const keep=Math.min(1,(arc-1.62)/.45);
  phase=sample-keep*(diff-Math.max(-step,Math.min(step,diff)));
 }
 heldTailBends.set(animal,{time:t,phase});
 const by=Math.cos(phase),bz=Math.sin(phase);
 const reach=12+23*Math.max(0,(arc-Math.PI/2)/(Math.PI/2));
 const n=restPath.length-1,result=[root.slice()];
 let [x,y,z]=root,travel=0;
 for(let i=1;i<=n;i++){
  const a=restPath[i-1],b=restPath[i];
  let dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
  const length=Math.hypot(dx,dy,dz);
  if(length<1e-8){result.push([x,y,z]);continue}
  const u=i/n;
  // In a tail drag, gravity acts on the free section past the fingers.
  const free=Math.max(0,travel+length*.5-(carry.ring||0)*length);
  const bend=arc*(1-Math.exp(-free/reach));
  travel+=length;
  const curl=Math.sin(bend),sway=.024*u*Math.sin(t*.0024-3*u);
  if(carry.ring&&i<=carry.ring){
   x+=dx;y+=dy;z+=dz;height+=ux*dx+uy*dy+uz*dz;
   result.push([x,y,z]);continue;
  }
  dx=dx/length*(1-lift)+lift*Math.cos(bend);
  dy=dy/length*(1-lift)+lift*(by*curl-bz*sway);
  // A relaxed root curves slightly to one side when the body hangs vertically.
  // Apply before normalisation so the curve does not stretch the tail.
  const bow=Math.max(0,-ux)**4*.29*Math.sin(6.3*u+.22)*Math.exp(-1.35*u);
  dz=dz/length*(1-lift)+lift*(bz*curl+by*sway+bow);
  const norm=Math.hypot(dx,dy,dz)||1;
  dx/=norm;dy/=norm;dz/=norm;
  const vertical=dx*ux+dy*uy+dz*uz;
  // Ease into a horizontal tangent as each ring approaches the tabletop.
  // Limit the drop itself as well, keeping the tapered mesh above the plane.
  const radius=.24+2.56*(1-u)**1.23;
  const clearance=Math.max(0,height-radius);
  const depth=Math.min(1,clearance/12);
  const floorSlope=-Math.min(clearance/length,Math.sqrt(depth*(2-depth)));
  const rise=Math.max(vertical,floorSlope);
  if(rise>vertical){
   let hx=dx-vertical*ux,hy=dy-vertical*uy,hz=dz-vertical*uz;
   let horizontal=Math.hypot(hx,hy,hz);
   if(horizontal<1e-5){
    // A perfectly vertical tangent still needs a stable sliding direction.
    hx=0;hy=-uz;hz=uy;horizontal=lateral;
    if(horizontal<1e-5){hx=0;hy=1;hz=0;horizontal=1}
   }
   const run=Math.sqrt(Math.max(0,1-rise*rise))/horizontal;
   dx=hx*run+ux*rise;dy=hy*run+uy*rise;dz=hz*run+uz*rise;
  }
  x+=dx*length;y+=dy*length;z+=dz*length;height+=rise*length;
  result.push([x,y,z]);
 }
 return result;
}
