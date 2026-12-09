// Alternate pose for the existing limb meshes. In the mouse's local frame
// the nose points along -X, the soles face -Y, and Z runs across the body.
// Shape and index order intentionally match the resting limb generator.
function buildLimbTargets(s){
 const near=s<0;
 const pad=[.96,.62,.59];
 for(const hind of [false,true]){
  // Each foot has its own yaw, pitch and slight roll. The two ankles do not
  // mirror each other exactly: one foot reaches further out, the other curls.
  const center=hind?(near?[32.9,5.4,-21.3]:[34.3,6.1,23.6]):
                    (near?[-29.1,8.3,-20.9]:[-27.8,9.1,20.5]);
  const yaw=s*(hind?(near ? .54 : 1.01):(near ? .80 : .99));
  const pitch=hind?(near ? .29 : .15):(near ? .18 : .26);
  const roll=s*(hind?(near ? .24 : -.13):(near ? -.15 : .18));
  const X=[cos(yaw)*cos(pitch),sin(pitch),-sin(yaw)*cos(pitch)];
  const lateral=[sin(yaw),0,cos(yaw)];
  const Y=add(mul(cross(lateral,X),cos(roll)),mul(lateral,sin(roll)));
  const Z=cross(X,Y),basis=[X,Y,Z];
  const foot=(x,y,z)=>add(center,add(mul(X,x),add(mul(Y,y),mul(Z,z))));
  const reach=hind?4.9:2.95;
  if(hind){
   // Thigh blends into the side of the pelvis, with the hock behind it.
   oval([near?27.2:28.6,12.8,s*12.4],[10.4,9.8,6.25],fur);
  }
  // A broad shoulder/hip narrows to a bent elbow/hock and a small wrist.
  // The last two rings are inside the foot, so rotation cannot open a seam.
  const arm=hind?[
   [25.5,14,s*10.5,5.2],
   [near?26:28,9.8,s*14.2,4.4],
   [near?32:33,7.4,s*16.1,3.0],
   [...foot(reach*.92,.42,0),1.96],
   [...foot(1.45,0,0),1.46]
  ]:[
   [-28,15.9,s*7.5,4.5],
   [-26.1,13.6,s*11.8,3.6],
   [near?-25.4:-24.1,10.7,s*15,2.45],
   [...foot(reach*.91,.18,0),1.66],
   [...foot(.68,0,0),1.23]
  ];
  tube(arm,u=>mul(u<.51?fur:skin,u<.51 ? .95 : 1),20,14);
  oval(center,[reach,hind?1.66:1.36,hind?2.58:2.24],skin,10,basis);
  oval(foot(-.6,hind?-1.39:-1.08,0),[hind?2.3:1.62,.41,1.43],pad,9,basis);
  const toes=hind?5:4;
  for(let j=0;j<toes;j++){
   const a=j-(toes-1)/2;
   const toeLength=(hind?8.55:6.6)-.44*a*a+.19*s*a;
   const spread=a*(hind?1.59:1.65);
   const arch=.12*cos(1.93*j+s);
   const tip=foot(-toeLength,-.44+arch,spread);
   oval(add(tip,mul(Y,-.27)),[.55,.30,.405],pad,6,basis);
   tube([
    [...foot(hind?-2.2:-1.25,0,a*.68),.78],
    [...foot(hind?-4.6:-2.94,-.12,a*1.14),.64],
    [...foot(-toeLength+.98,-.52+arch,spread*.93),.48],
    [...tip,.39],
    [...foot(-toeLength-.64,-.08+arch,spread*1.035),.06]
   ],pink,10,6);
  }
 }
}
