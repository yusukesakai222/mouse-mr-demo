import * as T from './three.mjs'
import {build} from './anatomy.mjs'
const $=s=>document.getElementById(s), view=$('view'),stage=$('stage')
const renderer=new T.WebGLRenderer({canvas:view,antialias:true,alpha:true,powerPreference:'high-performance'})
renderer.setPixelRatio(Math.min(devicePixelRatio,2))
const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.1,2000)
const rig=new T.Group(),model=new T.Group()
scene.add(rig);rig.add(model)
const {layers,parts,ghost,hair,heart}=build()
model.add(...layers,ghost)
scene.add(new T.HemisphereLight(0xe3efff,0xffc3ae,1.39))
function light(color,intensity,x,y,z){const l=new T.DirectionalLight(color,intensity);l.position.set(x,y,z);scene.add(l)}
light(0xfff1df,2.08,-40,62,41);light(0x94dcff,2.38,35,26,-50);light(0xffd4c6,.51,-20,-10,30)
const tint=new T.Color('#253c50'),tmp=new T.Vector3(),ray=new T.Raycaster()
const modes=['外観','骨格','臓器'],en=['EXTERIOR','SKELETON','ORGANS']
const intro=['毛並みや耳、ひげを拡大して観察できます。','骨を選ぶと、選んだ部分を残して周囲の骨が薄くなります。','臓器を選択すると周囲が透けます。胸部の心臓はゆっくり拍動します。']
const tabs=[...document.querySelectorAll('nav button')],mark=$('mark')
let mode=0,selected='',yaw=-.32,pitch=.31,zoom=1,auto=false,dist=260,dragX=0,dragY=0,session=null
const fades=[100,19,26]
function opacity(){
 const a=fades[mode]/100
 $('value').textContent=fades[mode]+'%'
 ghost.visible=mode!==0&&a>0
 ghost.children.forEach(o=>o.material.uniforms.opacity.value=a)
 hair.visible=a>0;hair.geometry.setDrawRange(0,3*Math.floor(a*hair.geometry.index.count/3))
}
function select(name){
 selected=name
 const item=parts[mode][name],box=$('desc')
 box.replaceChildren()
 const strong=document.createElement('b')
 strong.textContent=name||['白いマウス','全身骨格','内部の構造'][mode]
 box.append(strong,item?item.userData.txt:intro[mode])
 for(const [i,b] of [...$('items').children].entries()){
  const on=b.dataset.name===name;b.setAttribute('aria-pressed',String(on))
  if(on)$('items').scrollLeft=Math.max(0,b.offsetLeft-$('items').offsetLeft-65)
 }
 for(const group of layers[mode].children){
  group.traverse(m=>{
   if(!m.isMesh)return
   const fade=name&&name!==group.name
   m.material.opacity=fade?(mode===0?.46:.115):1
   m.material.transparent=!!fade;m.material.depthWrite=!fade
   m.material.emissive.set(group.name===name?0x361e0d:0x000000)
   m.material.needsUpdate=true
  })
 }
 mark.hidden=!name
 if(item)mark.lastElementChild.textContent=name
}
function change(i){
 mode=i;layers.forEach((l,j)=>l.visible=j===i)
 tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
 $('number').textContent='0'+(i+1)+' / 03　 '+en[i];$('title').textContent=modes[i]
 $('label').textContent=i?'外形の濃さ':'毛並み'
 $('fade').value=fades[i];opacity()
 $('items').replaceChildren()
 for(const name of ['',...Object.keys(parts[i])]){
  const b=document.createElement('button');b.dataset.name=name
  if(name){const dot=document.createElement('i');dot.style.background=parts[i][name].userData.c;b.append(dot)}
  b.append(name||'全体');b.onclick=()=>select(selected===name?'':name)
  $('items').append(b)
 }
 select('')
}
function fromHash(){return ({'#bones':1,'#organs':2})[location.hash]||0}
window.addEventListener('hashchange',()=>change(fromHash()))
tabs.forEach((b,i)=>b.onclick=()=>{
 history.replaceState(null,'',location.pathname+location.search+['','#bones','#organs'][i])
 change(i)
})
$('fade').oninput=e=>{fades[mode]=Number(e.target.value);opacity()}
function spin(value){auto=value;$('spin').setAttribute('aria-pressed',String(value));$('spin').style.color=value?'#78ffdc':''}
$('spin').onclick=()=>spin(!auto)
function reset(){zoom=1;dragX=dragY=0;yaw=-.32;pitch=.31;spin(false);select('')}
$('reset').onclick=reset
function magnify(f,cx=0,cy=0){
 const z=T.MathUtils.clamp(zoom*f,.62,5)
 const ratio=z/zoom
 dragX=cx+(dragX-cx)*ratio;dragY=cy+(dragY-cy)*ratio;zoom=z
}
for(const [id,f] of [['in',1.32],['out',1/1.32]])$(id).onclick=()=>{
 const p=parts[mode][selected]?.userData.point
 if(p){tmp.copy(p).applyMatrix4(model.matrixWorld).project(camera);magnify(f,tmp.x*view.clientWidth/2,-tmp.y*view.clientHeight/2)}
 else magnify(f)
}
const pointers=new Map()
let travel=0,initial,gesture=false
function pair(){
 const [a,b]=pointers.values()
 return [(a.x+b.x)*.5,(a.y+b.y)*.5,Math.hypot(a.x-b.x,a.y-b.y)]
}
const point=e=>{const r=view.getBoundingClientRect();return {x:e.clientX-r.left-r.width/2,y:e.clientY-r.top-r.height/2}}
view.onpointerdown=e=>{
 view.setPointerCapture(e.pointerId);spin(false)
 pointers.set(e.pointerId,point(e))
 if(pointers.size===1){travel=0;gesture=false}
 if(pointers.size===2){gesture=true;initial=pair()}
}
view.onpointermove=e=>{
 const p=pointers.get(e.pointerId)
 if(!p)return
 const q=point(e),dx=q.x-p.x,dy=q.y-p.y;travel+=Math.hypot(dx,dy);pointers.set(e.pointerId,q)
 if(pointers.size===2){
  const now=pair();magnify(now[2]/Math.max(initial[2],1),initial[0],initial[1])
  dragX+=now[0]-initial[0];dragY+=now[1]-initial[1];initial=now
 }else if(e.shiftKey||e.buttons===2){dragX+=dx;dragY+=dy}
 else {yaw-=dx*.009;pitch=T.MathUtils.clamp(pitch+dy*.009,-1.568,1.568)}
}
view.oncontextmenu=e=>e.preventDefault()
view.onpointerup=e=>{
 if(!pointers.has(e.pointerId))return
 pointers.delete(e.pointerId)
 if(gesture||travel>6)return
 const p=point(e);ray.setFromCamera({x:2*p.x/view.clientWidth,y:-2*p.y/view.clientHeight},camera)
 const obj=ray.intersectObjects(layers[mode].children,true).find(h=>h.object.visible)?.object
 const name=obj?.parent.name||''
 select(name===selected?'':name)
}
view.onlostpointercapture=view.onpointercancel=e=>pointers.delete(e.pointerId)
view.addEventListener('wheel',e=>{e.preventDefault();const p=point(e);magnify(Math.exp(-e.deltaY*.0014),p.x,p.y)},{passive:false})
view.ondblclick=reset
function resize(){
 if(session)return
 const w=stage.clientWidth,h=stage.clientHeight
 renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()
 dist=Math.max(81,(w<760?148:164)/camera.aspect)/.5735
}
new ResizeObserver(resize).observe(stage)
function place(){
 const scale=dist*.5735/stage.clientHeight/zoom
 const w=stage.clientWidth,h=stage.clientHeight
 dragX=T.MathUtils.clamp(dragX,-w*zoom*.51,w*zoom*.51);dragY=T.MathUtils.clamp(dragY,-h*zoom*.41,h*zoom*.41)
 camera.position.set(0,0,dist);camera.zoom=zoom;camera.updateProjectionMatrix()
 rig.rotation.set(pitch,-yaw,0,'XYZ')
 rig.position.set(dragX*scale,(-dragY-(w<760?8:3))*scale,0)
 model.position.set(-11,-17,5)
}
const base=heart.scale.clone()
let last=0
function draw(t){
 const dt=Math.min(.05,(t-last)*.001);last=t
 if(auto&&!session)yaw+=dt*.36
 if(!session)place()
 const beat=(t%970)/970
 heart.scale.copy(base).multiplyScalar(1+.055*Math.exp(-((beat-.16)**2)/.003)+.026*Math.exp(-((beat-.38)**2)/.007))
 renderer.render(scene,camera)
 if(selected&&!session){
  tmp.copy(parts[mode][selected].userData.point).applyMatrix4(model.matrixWorld).project(camera)
  const x=(tmp.x+1)*stage.clientWidth/2,y=(1-tmp.y)*stage.clientHeight/2
  mark.hidden=Math.abs(tmp.x)>.97||Math.abs(tmp.y)>.94
  mark.classList.toggle('rev',x>stage.clientWidth*.52)
  mark.classList.toggle('down',y<stage.clientHeight*.44)
  mark.style.left=x+'px';mark.style.top=y+'px'
 }
}
change(fromHash())
resize();renderer.setAnimationLoop(draw);$('err').hidden=true
// Optional tabletop viewer. Choose the display first. The WebXR overlay
// is independent of the handling lesson and does not require a controller.
const xr=$('mr')
if(navigator.xr)navigator.xr.isSessionSupported('immersive-ar').then(ok=>{
 xr.hidden=!ok
 if(ok)document.querySelector('.help').textContent='MR中はピンチで切替 · 1.3秒以上つまんで離すと終了'
}).catch(()=>{})
xr.onclick=async()=>{
 if(session)return
 try{
  const s=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['local'],optionalFeatures:['hand-tracking']})
  session=s
  s.addEventListener('end',()=>{
   session=null;renderer.xr.enabled=false;rig.scale.setScalar(1);camera.quaternion.identity();camera.near=.1;camera.far=2000
   resize();place()
  },{once:true})
  let press=null
  s.addEventListener('selectstart',()=>press=performance.now())
  s.addEventListener('selectend',()=>{if(press===null)return;if(performance.now()-press>1300)s.end();else change((mode+1)%3);press=null})
  renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local')
  camera.position.set(0,0,0);camera.zoom=1;camera.near=.025;camera.far=8;camera.updateProjectionMatrix()
  rig.position.set(0,-.11,-.52);rig.scale.setScalar(.0035);rig.rotation.set(0,.28,0);model.position.set(-11,-17,5)
  await renderer.xr.setSession(s)
 }catch(e){if(session)await session.end().catch(()=>{});$('err').hidden=false;$('err').textContent='MRを開始できませんでした。';setTimeout(()=>$('err').hidden=true,3000)}
}
