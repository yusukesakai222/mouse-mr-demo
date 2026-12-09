import * as T from './three.mjs'
import {coatData} from './coat.mjs'
const V=(...p)=>new T.Vector3(...p), {sin,cos,PI}=Math
export function build(){
 const layers=[new T.Group(),new T.Group(),new T.Group()], parts=[{}, {}, {}]
 let k=0,target,color
 function group(n,c,p,txt){
  target=new T.Group();target.name=n;target.userData={point:V(...p),txt,c};layers[k].add(target);parts[k][n]=target;color=c;return target
 }
 function mesh(g,c=color,options={}){
  const mat=new T.MeshStandardMaterial({color:c,roughness:k===2?.44:.69,side:T.DoubleSide,...options})
  const m=new T.Mesh(g,mat);target.add(m);return m
 }
 function ball(p,r,c=color,rot=[0,0,0],warp=null){
  const g=new T.SphereGeometry(1,32,22)
  if(warp){
   const a=g.attributes.position
   for(let i=0;i<a.count;i++)a.setXYZ(i,...warp(a.getX(i),a.getY(i),a.getZ(i)))
   g.computeVertexNormals()
  }
  const b=mesh(g,c);b.position.set(...p);b.scale.set(...r);b.rotation.set(...rot);return b
 }
 function tube(path,r,c=color,n=24,m=10){
  const curve=new T.CatmullRomCurve3(path.map(p=>V(...p))),g=new T.TubeGeometry(curve,n,1,m,false)
  const a=g.attributes.position
  for(let i=0;i<=n;i++){
   const p=curve.getPointAt(i/n),rr=typeof r==='function'?r(i/n):r
   for(let j=0;j<=m;j++){
    const ix=i*(m+1)+j,v=new T.Vector3().fromBufferAttribute(a,ix).sub(p).multiplyScalar(rr).add(p)
    a.setXYZ(ix,v.x,v.y,v.z)
   }
  }
  return mesh(g,c)
 }
 const tail=new T.CatmullRomCurve3([[43,13,0],[56,6,-1],[70,2,-6],[85,1.5,-18],[88,1,-33],[78,.87,-44],[58,.6,-45],[42,.53,-40]].map(a=>V(...a)))
 const tp=t=>tail.getPointAt(t).toArray()
 const data=coatData(),v=data.vertices,ix=data.indices,tag=data.parts
 const shells=[[],[],[],[],[],[]]
 for(let i=0;i<ix.length;i+=3){
  const a=ix[i],b=ix[i+1],d=ix[i+2],p=tag[a],x=v[a*9]
  const which=p===3?3:p===1?1:p===2?2:p>=4?4:a>=91*57&&v[a*9+6]>.70&&v[a*9+7]>.67&&b===a+1&&d===a+2&&x>-45?5:0
  shells[which].push(a,b,d)
 }
 const geo=new T.BufferGeometry()
 for(const [name,start] of [['position',0],['normal',3],['color',6]]){
  const arr=new Float32Array(tag.length*3)
  for(let i=0;i<tag.length;i++){
   for(let j=0;j<3;j++)arr[3*i+j]=start===6?Math.pow(v[i*9+start+j],2.2):v[i*9+start+j]
  }
  geo.setAttribute(name,new T.BufferAttribute(arr,3))
 }
 function skin(i,roughness=.78){
  const g=new T.BufferGeometry();g.attributes={...geo.attributes};g.setIndex(shells[i])
  return mesh(g,0xffffff,{vertexColors:true,roughness})
 }
 group('体毛','#f8ead7',[14,34,9],'毛の一本ずつに長さや色の差をつけています。スライダーで毛並みの違いを比べられます。')
 const body=skin(0),hair=skin(5)
 hair.material.alphaHash=false
 group('耳介','#efa09b',[-27,33,9],'薄い耳の表面に、縁の丸みと枝分かれした血管を表現しました。');skin(1,.6)
 for(const s of [-1,1]){
  const ear=(w,h)=>[-26.8+3.6*w+1.65*h+2*(1-w*w-h*h)-.035,30.7+7.6*h,s*(9.4+4.8*w+2*h-1.8*(1-w*w-h*h)+.04)]
  for(let i=-2;i<=2;i++){
   const p=Array.from({length:9},(_,j)=>ear(-.28+i*.16*j/8+.06*sin(j*.8+i),-.68+j*(.17-.018*Math.abs(i))))
   tube(p,t=>.066*(1-t)+.014,0xcd7977,20,5)
  }
 }
 group('眼','#b75353',[-36,23,8.6],'眼球と光の反射を重ねた、アルビノをイメージした表現です。');skin(3,.15)
 group('ひげ','#d7c6b8',[-45,20,14],'鼻先の左右から、長さの違うひげが扇状に広がります。');skin(2)
 group('四肢','#eec4b1',[27,3,14],'お腹側に回すと、前足と後ろ足の指の違いが見えます。');skin(4)
 group('尾','#eaada2',tp(.225),'骨格表示に切り替えると、尾に沿って並ぶ尾椎を確認できます。')
 const tailRadius=t=>.25+2.32*(1-t)**1.28
 const tailMesh=tube(Array.from({length:65},(_,j)=>tp(j/64)),t=>tailRadius(t)*(1+.032*cos(t*PI*192)),0xe8aba4,576,14)
 const ghost=new T.Group()
 for(const m of [body,parts[0]['四肢'].children[0],parts[0]['耳介'].children[0],tailMesh]){
  const g=new T.Mesh(m.geometry,new T.ShaderMaterial({
   uniforms:{opacity:{value:.22}},transparent:true,side:T.DoubleSide,depthWrite:false,
   vertexShader:'varying vec3 n; void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec3 n;uniform float opacity;void main(){float f=1.-abs(normalize(n).z);gl_FragColor=vec4(.58,.84,.93,opacity*(.06+.8*pow(f,2.4)));}'
  }));g.renderOrder=3;ghost.add(g)
 }
 k=1
 const ivory='#eddbb9',edge='#fff0d6'
 group('頭蓋骨',edge,[-30,26,5],'眼窩と頬骨弓の空間を立体で表現しています。細かい縫合線や孔は省略しています。')
 // Implicit skull with bilateral orbital and nasal recesses. Surface nets.
 const field=(X,Y,Z)=>{
  const z=Math.abs(Z)
  const e=(x,y,w,a,b,c)=>Math.hypot((X-x)/a,(Y-y)/b,(z-w)/c)-1
  const union=(a,b,k=.21)=>Math.min(a,b)-Math.max(0,k-Math.abs(a-b))**2/(4*k)
  let d=union(e(-28,22.6,0,7.3,6.45,7.55),e(-35,21.8,0,6.6,4.3,4.5))
  d=union(d,e(-40.6,19.5,0,5.6,3.35,3.4))
  d=union(d,e(-30,18.6,4.3,3.3,2.8,2.3))
  return Math.max(d,-e(-34.5,22.2,6.4,4.5,4,4),-e(-44.9,20.1,1.28,2.6,1.15,.84))
 }
 function skull(){
  const h=.39,n=76,m=47,l=46,grid=new Float32Array(n*m*l),ids=new Int32Array(grid.length).fill(-1),pos=[],faces=[],stride=[1,n,n*m]
  for(let z=0;z<l;z++)for(let y=0;y<m;y++)for(let x=0;x<n;x++)grid[x+n*(y+m*z)]=field(x*h-48,y*h+14,z*h-8.8)
  for(let z=0;z<l-1;z++)for(let y=0;y<m-1;y++)for(let x=0;x<n-1;x++){
   const a=x+n*(y+m*z),p=[0,0,0];let count=0
   for(let i=0;i<8;i++)for(let j=0;j<3;j++){
    if(i&(1<<j))continue
    const idx=a+(i&1)+((i>>1)&1)*n+(i>>2)*n*m,b=grid[idx],c=grid[idx+stride[j]]
    if((b<0)===(c<0))continue
    for(let k=0;k<3;k++)p[k]+=k===j?b/(b-c):(i>>k)&1
    count++
   }
   if(!count)continue
   ids[a]=pos.length/3;pos.push((x+p[0]/count)*h-48,(y+p[1]/count)*h+14,(z+p[2]/count)*h-8.8)
   for(let i=0;i<3;i++){
    if((grid[a]<0)===(grid[a+stride[i]]<0))continue
    const u=stride[(i+1)%3],v=stride[(i+2)%3],q=[ids[a],ids[a-u],ids[a-u-v],ids[a-v]]
    if(q.some(k=>k<0))continue
    if(grid[a]>=0)q.reverse()
    faces.push(q[0],q[1],q[2],q[0],q[2],q[3])
   }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(faces);g.computeVertexNormals();mesh(g)
 }
 skull()
 for(const s of [-1,1]){
  tube([[-39,19,3*s],[-36,18.4,6*s],[-32,19,7.9*s],[-28,22,6*s]],t=>.54+.42*cos(t*PI)**2)
  tube([[-43,16.5,s],[-38,15,3*s],[-32,14.6,4.5*s],[-28,16,5*s],[-29,18,5*s]],t=>.6+1.05*sin(t*PI))
  tube([[-33,14,5*s],[-32,16,5*s],[-31,19,5*s]],t=>1.4*(1-t)+.25)
  for(let i=0;i<3;i++)ball([-36+i*1.5,16.85,s*4],[.8,.95,.62],edge)
  tube([[-44,18,s*.75],[-45.5,17.1,s*.75],[-45.6,15.6,s*.75]],.46,'#f2b55d')
  tube([[-42,16,s*.7],[-44,15.9,s*.7],[-45.3,16.45,s*.7]],.38,'#f2b55d')
 }
 const spine=new T.CatmullRomCurve3([[-23,21,0],[-16,23.8,0],[-5,26.8,0],[11,31,0],[21,32,0],[33,26,0],[44,13,0]].map(a=>V(...a)))
 group('脊柱',ivory,[10,31,0],'頭蓋骨から骨盤へ続く椎骨の列です。背中側から見ると、左右の肋骨とのつながりが分かります。')
 const spineAt=i=>spine.getPointAt(i<=7?i*.135/7:i<=20?.135+(i-7)*.353/13:i<=26?.488+(i-20)*.249/6:.737+(i-26)*.263/5)
 for(let i=0;i<31;i++){
  const a=spineAt(i),b=spineAt(i+1),p=a.clone().lerp(b,.5),[x,y]=p.toArray(),r=i<7?1.32:i<20?1.42:i<27?1.8:1.34
  ball(p.toArray(),[a.distanceTo(b)*.52,r,r*1.2],ivory,[0,0,Math.atan2(b.y-a.y,b.x-a.x)])
  tube([[x,y,0],[x+.5,y+r,0],[x+1.2,y+2.3*r,0]],t=>.88*(1-t)+.19,edge,5,7)
  for(let s of [-1,1])tube([[x,y,0],[x+.25,y+.4,s*r*1.42],[x+.66,y+.84,s*r*2]],t=>.73-.37*t,ivory,4,7)
 }
 group('胸郭','#f1d3a6',[-4,18,10],'左右13対の肋骨が胸部を囲みます。手前の骨を選んで、回転させてみてください。')
 for(let i=0;i<13;i++){
  const [x,y]=spineAt(i+7.5).toArray(),f=i/12,w=5.1+6.4*sin(f*2.26),h=10+10.7*sin(f*2.06),sweep=2+f*6
  for(const s of [-1,1]){
   const path=[[x,y,1.2*s],[x+.65,y-.85,w*.58*s],[x+sweep*.56,y-h*.26,w*.94*s],[x+sweep*.81,y-h*.56,w*s],[x+sweep*.62,y-h*.84,w*.74*s],[x+sweep*.25,y-h*.965,w*.45*s],[x+.25,y-h,w*.05*s]]
   tube(path.slice(0,i<7?7:i<10?6:i<12?5:4),t=>.5-.24*t,edge,28,8)
  }
 }
 tube([[-17,14,0],[-14,11.6,0],[-9,9.3,0],[-3,8.4,0],[1,9,0]],.69,ivory)
 function bone(a,b,r){
  tube([a,b],t=>r*(.68+.67*Math.abs(2*t-1)**3),ivory,12,10)
  for(const p of [a,b])ball(p,[1.28*r,1.15*r,1.26*r],edge)
 }
 group('四肢骨','#e9c592',[20,14,12],'前肢と後肢の長い骨や、足先の細い指骨を簡略化しています。')
 for(const s of [-1,1]){
  ball([-10,22,s*8],[6,3.4,.61],ivory,[.32*s,0,.76],(x,y,z)=>[x,y*(1+.49*x),z+.32*y*y])
  bone([-15,17,s*8],[-10,10,10*s],1.02)
  for(const d of [-1,1])bone([-10+d,10,s*10],[-16+d*.55,3.2,s*8.8],.53)
  bone([29,21,8*s],[18,12,12*s],1.33)
  bone([18,12,s*12],[31,4,14*s],.96)
  bone([20,12,s*12.5],[31,5,15*s],.41)
  for(const hind of [false,true]){
   const x=(hind?26:-18)+2*s,z=(hind?14:8)*s,n=hind?5:4
   for(let i=0;i<n;i++){
    const d=i-(n-1)/2,tip=x-(hind?7:5)+Math.abs(d)*.7
    tube([[x+3,3,z],[x,1.9,z+d*.85],[tip+2,1.1,z+1.4*d],[tip,.74,z+1.8*d]],t=>.39-.22*t,edge,12,6)
   }
  }
 }
 group('骨盤',ivory,[29,20,7],'脊柱と後肢をつなぐ左右の骨を表しています。')
 for(const s of [-1,1]){
  ball([25.7,25.3,6*s],[7.8,1.97,1.2],ivory,[0,-.3*s,-.8])
  tube([[26,25,6*s],[29,21,8*s],[34,16,7*s],[38,15,5*s],[35,13,2*s],[30,14,.5*s],[29,21,8*s]],t=>1.06+.43*cos(t*PI*2))
  bone([30,21,s*8],[32,24,s*2],1.32)
 }
 group('尾椎','#dfc4a4',tp(.24),'尾の軸に沿う小さな骨の列です。先端に向かって細く描いています。')
 for(let i=0;i<28;i++){
  const u=i/28,t=(i+.94)/28,r=tailRadius(u)*.55
  tube([tp(u),tp((u+t)/2),tp(t)],f=>r*(.72+.28*cos(2*PI*f)),ivory,8,8)
 }
 k=2
 const signs=[-1,1]
 group('脳','#e6a3ab',[-29,26,4],'左右の大脳半球、小脳、前方へ伸びる嗅球の位置関係を示しています。')
 for(const s of signs){
  ball([-29.6,24.3,s*2.76],[5.92,4.35,3.54],color,[0,0,.15],(x,y,z)=>[x,y*(1+.14*x),z*(1+.16*x)])
  ball([-36,23.4,1.52*s],[2.8,1.84,1.39],'#f0b1b0',[0,0,.31])
  for(let j=0;j<5;j++)ball([-24.8+j*.55,23.3-.35*j,s*1.55],[1.11,2.76-.11*j,3.43-.13*j],'#cf888f',[0,.08*s,-.25])
  for(let j=0;j<3;j++){
   const q=[]
   for(let i=0;i<=10;i++){
    const a=i*.235+.13,x=(j-1)*.36+.046*sin(i*.8+j),r=Math.sqrt(1-x*x)
    q.push([-29.6+5.92*x-.62*r*cos(a),24.3+.89*x+4.36*r*cos(a)*(1+.14*x),s*(2.76+3.56*r*sin(a)*(1+.16*x))])
   }
   tube(q,t=>.021+.05*sin(t*PI),'#bd6973',16,5)
  }
 }
 tube([[-25,22,0],[-21,21,0],[-16,22,0],[-5,25,0]],t=>1.56-t,'#f0cab9')
 group('気管','#c0d6ce',[-18,17,0],'首から胸部に向かい、左右の気管支に分かれます。')
 tube([[-27,16,0],[-21,16.6,0],[-12,18.5,0],[-8,19,0]],1.04)
 for(let j=0;j<16;j++)ball([-25+j,16.36+j*.165,0],[.28,1.13,1.13],'#e7dad0',[0,0,.17])
 for(const s of signs)tube([[-11,18.6,0],[-8,19.5,s*2],[-3,19,s*6]],t=>.97-.5*t)
 group('肺','#d98791',[-4,19,7],'左肺と複数の葉に分かれた右肺を示しています。裏側へ回すと左右の形を比較できます。')
 const lobe=(x,y,z)=>[x,y*(.87+.28*x),z*(.86+.24*x)]
 ball([-5.1,18.4,5.7],[10.5,7.45,4.1],color,[.1,.08,.11],lobe)
 for(const [x,y,z,w,h,d] of [[-10.7,18,-4,4.7,5,3.2],[-5.5,15.7,-6,4.5,4,3.2],[-1,19.6,-5.3,6.9,7.9,4.7],[-2,14.4,-1.5,5,3,2.6]])ball([x,y,z],[w,h,d],'#e29599',[.12,0,.33],lobe)
 group('心臓','#cd4c5d',[-9,13.5,2.2],'左右の肺の間にある心臓です。拍動は位置を見つけやすくするための演出です。')
 const heart=ball([-9,14.7,0],[5.7,4.95,4.25],color,[0,-.11,-.55],(x,y,z)=>[x,y*(.9-.34*x),z*(.94-.24*x)])
 for(const s of signs)ball([-11.8,16.9,2.1*s],[2.75,2,1.96],'#972c43')
 tube([[-12,16,2.7],[-10,14,3.82],[-8,13,3.23],[-6,12,2.35]],t=>.3-.21*t,'#ff8a72')
 group('主要血管','#6994b8',[9,24,0],'動脈を赤、静脈を青で示した概略図です。枝分かれや走行は一部を省略しています。')
 const red='#b93847',blue='#507baa'
 tube([[-10,17,0],[-12.3,20.3,1],[-10.5,22,1],[-4,23,1],[10,26.5,1],[21,27,1],[32,21.3,1]],t=>1.12-.59*t,red,55)
 tube([[-12,16,-1],[-4,19,-.9],[6,23,-1],[21,25,-1],[32,20,-1]],t=>1.15-.54*t,blue)
 for(const s of signs){
  tube([[-11,21,1],[-15,21,2*s],[-22,18.7,2.1*s],[-28,18,3*s]],t=>.58-.3*t,red)
  tube([[-12,17,-1],[-18,18,3*s],[-25,17,3*s]],t=>.71-.32*t,blue)
  for(const j of [-1,1]){
   tube([[18,26,j],[17,23,3*s+j],[19,21,7*s]],.42,j>0?red:blue)
   tube([[31,21,j],[32,19,3*s+j],[28,16,8*s]],t=>.57-.28*t,j>0?red:blue)
  }
 }
 group('肝臓','#9c4540',[6,14,9],'胸部のすぐ後ろに広がる肝臓です。いくつかの葉に分けて描いています。')
 for(const [x,y,z,w,h,d,tilt] of [[6,15,7,6.6,9,5.3,-.1],[6,12,0,5.8,6.8,6,.11],[7,16,-7,6.74,9.7,5.6,.23],[11,21,-3,5.48,5.64,5,.6]]){
  ball([x,y,z],[w,h,d],z>3?'#aa4a41':'#923b39',[0,0,tilt],(x,y,z)=>[x*(1-.14*y)+.14*y*y,y,z*(1-.26*y*y)])
 }
 ball([7,6.8,-3.6],[1.7,2.31,1.3],'#86a15d',[0,0,.42])
 group('胃','#e4a77a',[15,16,9],'左側の肝臓の後ろで、食道から続く袋状の部分です。')
 tube([[-27,17.8,0],[-13,20.8,-1],[0,22,0],[10,21,2],[14,19,6]],t=>.91+.7*t,'#e8ba93')
 ball([15,16.8,6.5],[6.81,6.88,5.5],color,[0,.28,.6],(x,y,z)=>[x+.28*y*y,y,z*(1+.18*y)])
 tube([[16,14,6],[15,11,2],[13,11,-2],[14,11,-7],[19,11,-8]],t=>2.67-1.44*t)
 group('脾臓','#9e4263',[16,18,12],'胃の外側に沿う細長い臓器です。')
 tube([[14,21,10],[16,20,12],[19,16,12.4],[21,13,11.8],[22,12,10.5]],t=>.34+1.12*sin(t*PI)**.58)
 group('腎臓','#b66550',[22,23,8],'背中側に左右一対あります。背側から回して左右の位置を比べられます。')
 for(const s of signs){
  const x=s>0?22:18.6
  ball([x,23.5,s*7.1],[6.03,3.84,3.61],color,[.16*s,.08*s,-.23],(x,y,z)=>[x,y+.32*Math.exp(-x*x*11)*Math.max(0,-y),z])
  ball([x-5.7,24,6*s],[1.41,1.62,1.39],'#ebc981')
 }
 group('小腸','#e6ad91',[22,10,8],'腹部の中で折り重なる腸管です。長さと折り返しの数は見やすく簡略化しています。')
 const loops=[[19,11,-8],[21,9,-10]]
 for(let j=0;j<6;j++){
  const z=-9+j*3.65
  for(let i=0;i<=16;i++){
   const t=j%2?1-i/16:i/16
   loops.push([16+14*t+2.5*sin(z*.38)+Math.abs(z)*.12,9.6+2.46*sin(7*t+j*.67)+.029*z*z,z+sin(8*t+1.5*j)*.74])
  }
 }
 loops.push([16,14,10],[22,17,9.6],[27,15,9],[27,12,5])
 tube(loops,t=>1.47+.09*cos(PI*124*t),'#e9ae90',460,12)
 group('盲腸','#be8879',[30,15,-6],'小腸と大腸の境目につながる袋状の部分です。腹側からも確認できます。')
 tube([[24,14,1],[26,16,-6],[30,15,-8],[33,12,-6],[32,11,-1],[29,13,2]],t=>.42+3.64*sin(t*PI)**.56,color,56,18)
 group('大腸','#cd8c77',[29,18,1],'腹部を通って骨盤側へ続く腸管です。')
 tube([[27,14,2],[24,17,1],[20,17,-2],[18,18,-6],[23,19,-7],[29,19,-2],[34,17,0],[42,10,0]],t=>1.58+.13*cos(PI*34*t),color,132,12)
 group('膀胱','#efd39b',[36,9,1],'骨盤の近くにあります。細い管は左右の腎臓から続く尿管を示しています。')
 ball([36.5,9.5,0],[4.74,3.36,3.48],color,[0,0,-.3],(x,y,z)=>[x,y*(1-.38*x),z*(1-.38*x)])
 for(const s of signs)tube([[s>0?22:18.6,21,s*6],[28,19,s*4],[34,15,s*3],[38,10,s*1.6]],.29,'#edd5ae')
 return {layers,parts,ghost,hair,heart}
}
