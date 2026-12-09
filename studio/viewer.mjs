import * as T from '../atlas/three.mjs'
import {mouse} from './model.mjs?v=021'
const $=s=>document.getElementById(s),view=$('view'),V=(...p)=>new T.Vector3(...p)
const renderer=new T.WebGLRenderer({canvas:view,alpha:true,antialias:true,powerPreference:'high-performance'})
const scene=new T.Scene(),camera=new T.PerspectiveCamera(29,1,.1,4000)
const mobile=matchMedia('(pointer:coarse)').matches
renderer.setPixelRatio(Math.min(mobile?2.25:2,devicePixelRatio))
const {animal,animate,fur}=mouse(mobile?.68:1)
scene.add(animal)
scene.add(new T.HemisphereLight(0xf6fbff,0xd7bac0,1.23))
for(const [col,power,x,y,z] of [[0xfff4e3,2.03,-56,75,46],[0xc4e4ff,2.4,42,52,-79],[0xffe1d3,.48,-38,-3,45]]){
 const l=new T.DirectionalLight(col,power);l.position.set(x,y,z);scene.add(l)
}
// Soft contact and penumbra in model space, so the studio floor fades
// continuously to the background from any azimuth.
function floorShadow(){
 const c=document.createElement('canvas');c.width=1536;c.height=1024
 const ctx=c.getContext('2d')
 ctx.setTransform(6,0,0,6,636,580)
 function blob(x,z,rx,rz,a,angle=0){
  ctx.save();ctx.translate(x,z);ctx.rotate(angle);ctx.scale(rx,rz)
  const g=ctx.createRadialGradient(0,0,0,0,0,1)
  for(const [f,k] of [[0,1],[.2,.87],[.52,.39],[.78,.082],[1,0]])g.addColorStop(f,'rgba(0,0,0,'+a*k+')')
  ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore()
 }
 blob(15,-7,84,44,.46,-.16);blob(9,0,60,27,.63)
 blob(22,0,35,23,.49);blob(-16,0,29,17,.42);blob(-34,0,26,16,.25)
 // Bake the resting sole contours once. Use the strongest occluder at
 // each texel so dense nail tips do not cast darker shadows than pads.
 const paw=fur.skin.geometry.attributes.position
 const feet=Array.from({length:4},()=>new T.Box3())
 const contact=document.createElement('canvas'),scale=6
 contact.width=84*scale;contact.height=50*scale
 const stamp=contact.getContext('2d'),mask=stamp.createImageData(contact.width,contact.height)
 for(let i=0;i<paw.count;i++){
  const y=Math.max(0,paw.getY(i))
  if(y>1.25)continue
  const x=paw.getX(i),z=paw.getZ(i)
  feet[(x>0?2:0)+(z>0?1:0)].expandByPoint(V(x,y,z))
  const u=(x+42+.28*y)*scale-.5,v=(z+25-.18*y)*scale-.5
  const radius=(.59+.95*y)*scale,k=1/(radius*radius),alpha=245/(1+2.6*y)
  for(let j=Math.ceil(v-radius);j<=v+radius;j++){
   const row=1-(j-v)*(j-v)*k
   for(let l=Math.ceil(u-radius);l<=u+radius;l++){
    const f=row-(l-u)*(l-u)*k
    if(f<=0)continue
    const p=4*(j*contact.width+l)+3
    mask.data[p]=Math.max(mask.data[p],alpha*f*f)
   }
  }
 }
 for(const box of feet){
  if(box.isEmpty())continue
  const mid=box.getCenter(V()),extent=box.getSize(V())
  blob(mid.x+1,mid.z,extent.x*1.05,extent.z*.93,.56)
  blob(mid.x+1.5,mid.z,extent.x*.68,extent.z*.56,.53)
 }
 stamp.putImageData(mask,0,0)
 ctx.drawImage(contact,-42,-25,84,50)
 const tail=animal.getObjectByName('Tail').geometry.attributes.position
 for(let i=0;i<=848;i+=2){
  const k=i*29,y=(tail.getY(k)+tail.getY(k+14))/2
  const x=(tail.getX(k)+tail.getX(k+14))/2,z=(tail.getZ(k)+tail.getZ(k+14))/2
  blob(x+y*.25,z-y*.17,1.35+y*1.13,1.35+y*1.13,.1/(1+y*.38))
 }
 const tex=new T.CanvasTexture(c)
 const plane=new T.Mesh(new T.PlaneGeometry(256,1024/6),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,color:0x000000,opacity:.85}))
 plane.rotation.x=-Math.PI/2;plane.position.set(22,-.021,-68/6);plane.renderOrder=-2;scene.add(plane)
 return plane
}
const floor=floorShadow()
const tabs=[...document.querySelectorAll('nav button')]
let w,h,mode=0,auto=false,paused=matchMedia('(prefers-reduced-motion:reduce)').matches,session=null,time=0,last=0
const target=V(),focus=V()
let yaw,angle,pitch,elevation,span,size
function spin(on){auto=on;$('spin').setAttribute('aria-pressed',String(on))}
function motion(on){
 paused=!on
 const label=paused?'動きを再開':'動きを止める'
 $('pause').setAttribute('aria-label',label);$('pause').title=label
 $('pause').setAttribute('aria-pressed',String(paused))
 $('pause').querySelector('path').setAttribute('d',paused?'M7 5 18 12 7 19Z':'M8 5v14M16 5v14')
}
motion(!paused)
function choose(i,snap=false){
 mode=i;spin(false);document.body.dataset.detail=i
 const narrow=w/h<1.12,shallow=h<550
 const presets=[
  [narrow?15:13,19,-4,narrow?-.82:-.66,narrow?.33:.23,narrow?129:181,shallow?88:82],
  [-35,22,3,-1.035,.13,50,shallow?53:46],
  [-20,3,narrow?5:7,-.47,.43,33,21],
  [23,3.15,14,-.44,.41,28,19],
  [70,3,-13,.38,.94,99,76]]
 const [x,y,z,a,b,sx,sy]=presets[i]
 target.set(x,y,z);elevation=b;angle=yaw==null?a:yaw+Math.atan2(Math.sin(a-yaw),Math.cos(a-yaw))
 size=Math.max(sx*h/w,sy)
 if(snap){yaw=angle;pitch=elevation;span=size;focus.copy(target)}
 tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)))
 if(!snap)history.replaceState(null,'',location.pathname+location.search+['','#face','#paws','#hind','#tail'][i])
}
tabs.forEach((b,i)=>b.onclick=()=>choose(i))
function resize(){
 if(session)return
 w=view.clientWidth;h=view.clientHeight;renderer.setSize(w,h,false)
 camera.aspect=w/h;camera.updateProjectionMatrix();choose(mode,true)
}
const hashMode=()=>({'#face':1,'#paws':2,'#hind':3,'#tail':4})[location.hash]||0
mode=hashMode();window.onhashchange=()=>choose(hashMode())
resize();new ResizeObserver(resize).observe(view)
function pose(dt){
 if(auto)angle+=dt*.29
 const amount=1-Math.exp(-dt*10)
 focus.lerp(target,amount);yaw+=(angle-yaw)*amount;pitch+=(elevation-pitch)*amount
 span+=(size-span)*amount
 const d=span/(2*Math.tan(camera.fov*Math.PI/360))
 const dir=V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
 camera.position.copy(focus).addScaledVector(dir,d);camera.lookAt(focus)
 camera.translateY(span*(h<560?-.005:-.029))
 floor.material.opacity=.87*T.MathUtils.smoothstep(camera.position.y,0,12)
}
function pan(x,y){
 const o=V(-x*size/h,y*size/h,0).applyQuaternion(camera.quaternion)
 target.add(o).clamp(V(-64,-12,-65),V(117,55,48));focus.copy(target)
}
function zoom(r,x=0,y=0){
 const s=size;size=T.MathUtils.clamp(size*r,Math.max(12,16*h/w),Math.max(210,236*h/w))
 if(x||y)pan(x*(size-s)/size,y*(size-s)/size)
}
$('plus').onclick=()=>zoom(.76);$('minus').onclick=()=>zoom(1.32)
$('reset').onclick=()=>choose(0);$('spin').onclick=()=>spin(!auto)
$('pause').onclick=()=>motion(paused)
view.ondblclick=()=>choose(0)
view.oncontextmenu=e=>e.preventDefault()
const pointers=new Map()
function pair(){
 const [a,b]=pointers.values();return [(a.x+b.x)/2,(a.y+b.y)/2,Math.hypot(a.x-b.x,a.y-b.y)]
}
view.onpointerdown=e=>{
 spin(false);view.setPointerCapture(e.pointerId)
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
}
view.onpointermove=e=>{
 const p=pointers.get(e.pointerId);if(!p)return
 const a=pointers.size===2?pair():null,dx=e.clientX-p.x,dy=e.clientY-p.y
 p.x=e.clientX;p.y=e.clientY
 if(a){const b=pair();zoom(a[2]/Math.max(1,b[2]),a[0]-w/2,a[1]-h/2);pan(b[0]-a[0],b[1]-a[1])}
 else if(e.shiftKey||e.buttons===2)pan(dx,dy)
 else{angle-=dx*.008;elevation=T.MathUtils.clamp(elevation+dy*.007,-1.55,1.55);pitch=elevation;yaw=angle}
}
view.onpointerup=view.onpointercancel=view.onlostpointercapture=e=>pointers.delete(e.pointerId)
view.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(e.deltaY*.0012),e.clientX-w/2,e.clientY-h/2)},{passive:false})
function render(t){
 const dt=Math.min(.065,(t-last)*.001);last=t
 if(!paused)time+=dt
 if(!session)pose(dt)
 animate(time);renderer.render(scene,camera)
}
render(0);$('loading').hidden=true
renderer.setAnimationLoop(render)
const mr=$('mr')
if(navigator.xr)navigator.xr.isSessionSupported('immersive-ar').then(ok=>{
 mr.hidden=!ok
 if(ok)$('tip').textContent='MR中はピンチで倍率変更 · 1.3秒以上つまんで離すと終了'
}).catch(()=>{})
mr.onclick=async()=>{
 if(session)return
 try{
  const s=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['local'],optionalFeatures:['hand-tracking']})
  session=s
  let start=null,i=0
  s.addEventListener('end',()=>{
   session=null;renderer.xr.enabled=false;floor.visible=true;animal.scale.setScalar(1);animal.position.set(0,0,0);animal.rotation.y=0
   fur.hair.geometry.instanceCount=fur.count;camera.near=.1;camera.far=4000;resize()
  },{once:true})
  s.addEventListener('selectstart',()=>start=performance.now())
  s.addEventListener('selectend',()=>{
   if(start==null)return
   if(performance.now()-start>1300)s.end()
   else animal.scale.setScalar([.002,.0035,.001][i=(i+1)%3])
   start=null
  })
  floor.visible=false;animal.rotation.y=.47;animal.scale.setScalar(.002);animal.position.set(-.013,-.145,-.45)
  fur.hair.geometry.instanceCount=Math.min(58000,fur.count)
  renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local')
  camera.position.set(0,0,0);camera.quaternion.identity();camera.near=.02;camera.far=12;camera.updateProjectionMatrix()
  await renderer.xr.setSession(s)
 }catch(e){
  if(session)await session.end().catch(()=>{})
  $('notice').hidden=false;$('notice').textContent='MRを開始できませんでした。ブラウザの権限をご確認ください。'
  setTimeout(()=>$('notice').hidden=true,4400)
 }
}
