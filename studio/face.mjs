import * as T from '../atlas/three.mjs'

const {sin,cos,sqrt,exp,PI}=Math, tau=PI*2
const V=(...a)=>new T.Vector3(...a)
const tint=h=>new T.Color(h)
// Cranial cross sections of the atlas. Interpolate the same Catmull-Rom
// profile so follicles and both lid rims land on the skin rather than a plane.
const section=[[-47,18,19,.2],[-45,16,21,3],[-41,14.2,24,6.25],[-36,12.5,27.8,8.3],[-31,11.6,31.1,10.65],[-25,11.2,31.9,11.3],[-18,8,31,11.9]]
function sample(k,t,j){
 const a=section[Math.max(0,k-1)][j],b=section[k][j],c=section[k+1][j],d=section[k+2][j]
 return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
}
function crossSection(x){
 let k=0
 while(k<4&&x>section[k+1][0])k++
 let a=0,b=1,t
 for(let j=0;j<15;j++){t=.5*(a+b);if(sample(k,t,0)<x)a=t;else b=t}
 return [sample(k,t,1),sample(k,t,2),sample(k,t,3)]
}
function surface(x,y,s){
 const [l,h,w]=crossSection(x)
 const bump=(a,b,c,d)=>Math.exp(-(((x-a)/c)**2+((y-b)/d)**2))
 const relief=.085*bump(-33,17,4.7,4.1)+.118*bump(-42.3,17.6,2.65,2.2)+.047*bump(-36.5,25.8,3.2,1.45)
 return V(x,y,s*w*(1+relief)*sqrt(Math.max(0,1-((2*y-l-h)/(h-l))**2)))
}
function material(tone,roughness=.7,params={}){
 return new T.MeshStandardMaterial({color:tone,roughness,side:T.DoubleSide,...params})
}
function draw(parent,geo,mat,label){
 const obj=new T.Mesh(geo,mat)
 obj.name=label; parent.add(obj)
 return obj
}
function ringSurface(rows,cols,s,fn,blink=false){
 const pos=[],indices=[],c=[],shut=[]
 for(let j=0;j<=rows;j++)for(let i=0;i<cols;i++){
  const k=j*cols+i,l=j*cols+(i+1)%cols
  const [p,t,q]=fn(j/rows,i*tau/cols)
  pos.push(...p.toArray());c.push(t.r,t.g,t.b)
  if(blink)shut.push(...q.toArray())
  if(j<rows){
   if(s>0)indices.push(k,k+cols,l,l,k+cols,l+cols)
   else indices.push(k,l,k+cols,l,l+cols,k+cols)
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('color',new T.Float32BufferAttribute(c,3))
 g.setIndex(indices);g.computeVertexNormals()
 if(blink)g.morphAttributes.position=[new T.Float32BufferAttribute(shut,3)]
 return g
}
// Short, tapered tubes share a local draw call even for a large vibrissal fan.
function strands(parent,lines,mat,label,n=19,sides=5){
 let pts=[],idx=[],colors=[]
 for(const [path,width,tone] of lines){
  const c=new T.CatmullRomCurve3(path),frames=c.computeFrenetFrames(n,false)
  for(let j=0;j<=n;j++){
   const u=j/n,p=c.getPointAt(u),r=typeof width==='number'?width:width(u)
   const base=pts.length/3
   for(let k=0;k<sides;k++){
    const a=tau*k/sides,q=p.clone().addScaledVector(frames.normals[j],r*cos(a)).addScaledVector(frames.binormals[j],r*sin(a))
    pts.push(q.x,q.y,q.z);colors.push(tone.r,tone.g,tone.b)
    if(j<n){
     const x=base+k,y=base+(k+1)%sides
     idx.push(x,y,x+sides,y,y+sides,x+sides)
    }
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.setIndex(idx);g.computeVertexNormals()
 return draw(parent,g,mat,label)
}
function cornea(){
 const mat=material(0xffffff,.17,{vertexColors:true})
 mat.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   // Curved cornea reflects the broad studio source and a smaller return.
   vec3 rr=reflect(-normalize(vViewPosition),normal);
   float dome=smoothstep(.00,.95,rr.y);
   float key=length((rr.xy-vec2(-.43,.57))*vec2(.79,1.22));
   float dotLight=length((rr.xy-vec2(-.08,.54))*vec2(1.15,.96));
   float glint=(1.-smoothstep(.083,.151,key))+.52*(1.-smoothstep(.037,.085,dotLight));
   float strip=exp(-pow(abs(rr.y+.54+rr.x*.17)*16.,2.))*(1.-smoothstep(.1,.74,abs(rr.x-.29)));
   outgoingLight+=vec3(.062,.087,.12)*dome+vec3(.91,.96,1.)*(glint+.08*strip)*smoothstep(.10,.34,rr.z);
   #include <opaque_fragment>`)
 }
 return mat
}
export function makeFace(parent){
 const lids=[],fans=[],crease=[]
 let seed=74713
 const rnd=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
 const snout=new T.Group()
 snout.name='Nose';snout.position.set(-46.42,18.72,0);parent.add(snout)
 // The alae and central furrow are part of one surface, including the dark
 // recessed nares. Vertex pigmentation follows the groove as it curves.
 const nose=ringSurface(66,120,1,(r,a)=>{
  const angle=PI*r,b=sin(angle),f=cos(angle)
  const z=2.04*b*cos(a)*(1+.13*b*sin(a)),az=Math.abs(z)
  const y=1.43*b*sin(a)+.104*az-.08
  const groove=y-.246-.23*(az-.86)+.26*(az-.86)**2
  const hole=Math.hypot((az-.879)/.55,groove/.235)
  const d=exp(-(hole**2)*1.34)*Math.max(0,f)
  const rim=exp(-(((hole-1.12)*2.6)**2))*Math.max(0,f)
  const split=exp(-57*z*z)*Math.max(0,-y+.12)*Math.max(0,f)
  const x=-f*1.72+.64*d-.095*rim+.135*split+.055*y
  const color=tint('#e9918a').lerp(tint('#ffb9ab'),Math.max(0,.37*y+.33+.1*rim))
  color.lerp(tint('#61252a'),Math.min(1,1.7*d+.39*split)).multiplyScalar(.965+.06*rnd())
  return [V(x,y,z),color]
 })
 draw(snout,nose,material(0xffffff,.46,{vertexColors:true}),'Rhinarium')
 const iris=cornea(),skin=material(0xffffff,.58,{vertexColors:true})
 const vibrissae=material(0xffffff,.75,{vertexColors:true,transparent:true,opacity:.78,depthWrite:false})
 for(const s of [-1,1]){
  const N=V(-.52,.315,.792*s).normalize()
  function lidPoint(u,v,h){
   const p=surface(-35.35+.836*u+.174*v,23.13+.948*v,s)
   return p.addScaledVector(N,h)
  }
  function eye(r,a,isRim){
   const f=isRim?1+r*.16:r,ca=cos(a),sa=sin(a)
   const u=2.37*ca*f,v=2.04*sa*f*(1-.195*ca*ca)+.15*ca*f
   const h=isRim?.16+.195*sin(PI*r)-.23*r:.16+1.34*(sqrt(1-.89*r*r)-sqrt(.11))
   const p=lidPoint(u,v,h)
   const line=.15*ca*f-.18*(1-(ca*f)**2)
   const q=lidPoint(u,line+.035*sa*f+(isRim?r*.32*sa:0),isRim?h*.69:.055)
   let tone
   if(isRim){
    tone=tint('#8b4943').lerp(tint('#eeb4a2'),Math.min(1,r*2.1))
    tone.lerp(tint('#fef2da'),Math.max(0,2*(r-.5)))
   }else{
    const rays=(.53+.26*cos(65*a+7*r)+.14*sin(127*a-4*r)+.08*sin(83*a+6*r))
    tone=tint('#250a13').lerp(tint('#8c2028'),(.46-.21*sa+.29*rays)*T.MathUtils.smoothstep(r,.39,.61))
    tone.lerp(tint('#310c16'),T.MathUtils.smoothstep(r,.79,.99)*.95)
    tone.multiplyScalar(1-.41*Math.max(0,sa)*r)
   }
   return [p,tone,q]
  }
  for(const rim of [false,true]){
   const g=ringSurface(rim?8:28,84,s,(r,a)=>eye(r,a,rim),true)
   lids.push(draw(parent,g,rim?skin:iris,rim?'Eyelid margin':'Cornea and iris'))
  }
  const fan=new T.Group(),roots=[],hairs=[]
  fan.position.set(-42,18.8,5.1*s);fan.name='Whiskers';parent.add(fan);fans.push([fan,s])
  for(let row=0;row<4;row++)for(let j=0;j<5;j++){
   const x=-44.34+.917*j+.31*(row%2)+rnd()*.19,y=17.16+row*.96+.17*j+.2*rnd()
   const p=surface(x,y,s),a=p.clone().sub(fan.position)
   const len=(12.3+j*2.26+rnd()*3.7)*(row===0?.85:1)
   const sweep=-.85+j*.269+.18*rnd()+.051*row
   const height=(row-1.82)*.179+.10*(rnd()-.5)-.044*j
   const line=[a.clone().add(V(.04,0,-.15*s))]
   for(let k=1;k<=5;k++){
    const t=k/5
    line.push(a.clone().addScaledVector(V(sweep-.28*(1-t)+.12*sin(PI*t),height+.164-.265*t+.06*sin(j*2+row),s*(.93-.13*t)),len*t))
   }
   hairs.push([line,t=>.008+(.042+.006*row)*(1-t)**1.1,tint(j%4===2?'#c7bab0':'#f8f1e3')])
   roots.push([[p.clone().add(V(.07,0,-.14*s)),p.clone().add(V(-.025,0,.07*s)),p.clone().add(V(-.09,0,.15*s))],t=>.125-.10*t,tint('#ce978c')])
  }
  for(let i=0;i<4;i++){
   const p=surface(-36.6+i*.8,25.87+.24*sin(i),s).sub(fan.position)
   hairs.push([[p,p.clone().add(V(-1,1.3,1.8*s)),p.clone().add(V(-2.7+.8*i,5+1.1*i,5*s)),p.clone().add(V(-3+i,6+1.1*i,8*s))],t=>.007+.035*(1-t),tint('#eee3d8')])
  }
  strands(fan,hairs,vibrissae,'Tapered whiskers',21,5)
  strands(parent,roots,skin,'Follicles',4,6)
  const lip=[]
  for(let j=0;j<=14;j++){
   const u=j/14,x=-44.7+4.65*u,[lo,hi,w]=crossSection(x)
   const theta=.082+u*.678
   lip.push(V(x,lo+.5*(hi-lo)*(1-cos(theta))-.026,s*(w*sin(theta)*1.092+.022)))
  }
  crease.push([lip,t=>.037+.075*sin(t*PI),tint('#b7726d')])
 }
 const cleft=[]
 for(let j=0;j<11;j++){
  const x=-46.12+j*.153
  cleft.push(V(x,crossSection(x)[0]-.035,0))
 }
 crease.push([cleft,.085,tint('#b9706d')])
 strands(parent,crease,skin,'Lip and philtrum',19,7)
 return function update(seconds){
  const pulse=(seconds+2.27)%6.73
  const blink=.995*exp(-(((pulse-.96)/.072)**2))+.74*exp(-(((pulse-5.18)/.063)**2))
  for(const m of lids)m.morphTargetInfluences[0]=blink
  const sniff=.57*sin(25*seconds+.45*sin(5*seconds))+.27*sin(37.6*seconds)+.16*sin(12.1*seconds)
  snout.position.y=18.72+.142*sniff;snout.position.x=-46.42-.091*sniff
  snout.scale.z=1+.034*sniff
  for(const [fan,s] of fans){
   fan.rotation.y=s*(.051*sniff+.042*sin(8*seconds+.03*s))
   fan.rotation.x=-s*.024*sniff
  }
 }
}
