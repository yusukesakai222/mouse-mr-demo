import * as T from '../atlas/three.mjs'
import {surface} from './base.mjs?v=021'
const {sin,cos,exp,abs,sqrt}=Math
const smooth=(a,b,x)=>{const s=Math.max(0,Math.min(1,(x-a)/(b-a)));return s*s*(3-2*s)}
const breathe=`
uniform float breath;
uniform mat4 headMotion;
vec3 animateCoat(vec3 p) {
 float thorax = smoothstep(-23.,-8.,p.x)*(1.-smoothstep(9.,34.,p.x))*smoothstep(3.,18.,p.y);
 p.y+=breath*thorax*.47;
 p.z*=1.+breath*thorax*.019;
 // The forefeet overlap the muzzle along X. Keep all distal limb
 // vertices stationary, including the coat above the wrists.
 float neck=(1.-smoothstep(-24.,-12.,p.x))*smoothstep(7.5,12.,p.y);
 return mix(p,(headMotion*vec4(p,1.)).xyz,neck);
}`
function shadows(x,y,z){
 z=abs(z)
 const fall=(a,b,c,h,w,d)=>exp(-(((x-a)/h)**2+((y-b)/w)**2+((z-c)/d)**2))
 return (.66+.34*smooth(1,16,y))*(1-.30*fall(-26,28,8.4,4,3.4,4)
 -.14*fall(-35.7,23,8,3.35,3,3)-.27*fall(-18,4,4,4.5,6,5)
 -.23*fall(26,5,9,6,6,6)-.18*fall(44,12,0,5,3,4))
}
// Follicle density follows triangle area. Store one root per strand and
// bend a tapered camera-facing ribbon on the GPU, including in stereo.
export function makeFur(parent,quality=1){
 const {vertices:v,indices:ix,parts,keratin}=surface(),n=parts.length
 const pos=new Float32Array(n*3),norm=new Float32Array(n*3),tint=new Float32Array(n*3)
 const breath={value:0},headMotion={value:new T.Matrix4()}
 let seed=178313
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 for(let i=0;i<n;i++){
  const k=i*9,[x,y,z]=v.slice(k,k+3),oc=shadows(x,y,z)
  pos.set([x,y,z],i*3);norm.set(v.slice(k+3,k+6),i*3)
  const tip=smooth(-43,-46.4,x),toe=parts[i]===0?0:1-smooth(3,9,y)
  const mottled=(.97+.028*sin(x*6+z*2)*cos(y*9-z*5)+.027*rand())
  const warmth=Math.max(tip,toe)
  let pad=0
  const nail=keratin[i]
  if(parts[i]>=4 && y<3.4){
   const hind=x>0,side=Math.sign(z),dx=(hind?26:-18)+2*side-1-x
   // Sculpt the sole on the continuous surface, with soft recesses
   // between the cushions. Keep the heel in the local frame of each foot.
   const width=abs(z)-(hind?14:8)-.07*dx
   const palm=dx/(hind?1.44:1),across=width/(hind?1.19:1)
   const underside=smooth(-.18,-.78,norm[i*3+1])*(1-smooth(1.1,1.48,y))
   const lobe=(u,w,r,h)=>exp(-(((palm-u)/r)**2+((across-w)/h)**2))
   const base=smooth(-1.84,-.72,palm)*(1-smooth(1.92,2.56,palm))
   pad=Math.max(lobe(1.50,1.10,.69,.55),lobe(1.65,-.10,.67,.56),
     lobe(1.31,-1.25,.75,.56),lobe(-.16,.73,.87,.69),lobe(-.25,-.78,.91,.63))*underside
   pos[i*3+1]+=.245*base*underside-.59*pad
   const toeWeight=smooth(hind?3:2,hind?6:4.5,dx)
   const phase=(dx+.13*cos(z*4.3))*(hind?3.25:4.0)
   const fold=.5+.5*cos(phase)
   pos[i*3+1]-=smooth(3.4,1.55,y)*(.055+.235*toeWeight)
   pos[i*3+1]+=.069*toeWeight*fold*smooth(.6,1.42,y)*(1-nail)
   pos[i*3+2]+=norm[3*i+2]*.046*toeWeight*fold*(1-nail)
  }
  if(parts[i]>=4 && y<1.8){
   // Flatten the contact patch and round the lower margin of the pads.
   const py=pos[i*3+1]
   pos[i*3+1]=.012+.5*(py-.049+sqrt((py-.049)**2+.004))
  }
  const c=[.735,.7,.644]
  for(let j=0;j<3;j++){
   const skin=Math.pow(v[k+6+j]*([.99,.93,.955][j]+nail*[.01,.07,.045][j]),2.2)
   tint[3*i+j]=(oc+.10*nail)*mottled*(c[j]*(1-warmth)+warmth*skin)*(1+pad*[.25,-.12,-.075][j])
  }
 }
 const geom=new T.BufferGeometry()
 for(const [key,a] of [['position',pos],['normal',norm],['color',tint]])geom.setAttribute(key,new T.BufferAttribute(a,3))
 geom.setIndex(ix)
 geom.setAttribute('keratin',new T.Float32BufferAttribute(keratin,1))
 // Refit normals where the pads have settled on the floor. Preserve the
 // original stitched normals at the dorsal seam and limb roots.
 geom.computeVertexNormals()
 const fitted=geom.attributes.normal
 for(let i=0;i<n;i++){
  if(parts[i]===0||pos[3*i+1]>4.5)fitted.setXYZ(i,v[9*i+3],v[9*i+4],v[9*i+5])
 }
 const under=new T.MeshStandardMaterial({vertexColors:true,roughness:.91,side:T.DoubleSide})
 under.onBeforeCompile=s=>{
  s.uniforms.breath=breath;s.uniforms.headMotion=headMotion
  s.vertexShader='attribute float keratin; varying float nail; varying vec3 coatPoint;\n'+breathe+'\n'+s.vertexShader.replace('#include <begin_vertex>','vec3 transformed=animateCoat(position);coatPoint=position;nail=keratin;')
  s.fragmentShader='varying float nail; varying vec3 coatPoint;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float paw=(1.-smoothstep(2.2,5.1,coatPoint.y))*(1.-nail);
   float groove=sin(coatPoint.x*4.1+sin(coatPoint.z*3.25)+.5*coatPoint.y);
   float pores=sin(coatPoint.x*43.+coatPoint.y*18.)*cos(coatPoint.z*37.5+coatPoint.y*32.);
   diffuseColor.rgb*=1.-paw*(.082*pow(max(groove,0.),10.)+.036*pores);
   diffuseColor.rgb+=paw*vec3(.042,.028,.021)*max(-groove,0.);
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor=mix(roughnessFactor,.33,smoothstep(.08,.96,nail));
  `)
 }
 const skin=new T.Mesh(geom,under)
 skin.name='Coat base & articulated paws';parent.add(skin)
 const accum=new Float64Array(ix.length/3)
 let total=0
 for(let i=0;i<ix.length;i+=3){
  const a=3*ix[i],b=3*ix[i+1],c=3*ix[i+2]
  const x=pos[b]-pos[a],y=pos[b+1]-pos[a+1],z=pos[b+2]-pos[a+2],u=pos[c]-pos[a],w=pos[c+1]-pos[a+1],d=pos[c+2]-pos[a+2]
  total+=Math.hypot(y*d-z*w,z*u-x*d,x*w-y*u)*.5
  accum[i/3]=total
 }
 const max=Math.floor(174000*quality),roots=new Float32Array(max*3),dirs=new Float32Array(max*3),norms=new Float32Array(max*3),attrs=new Float32Array(max*4)
 const N=new T.Vector3(),D=new T.Vector3(),B=new T.Vector3()
 let count=0
 for(let j=0;j<max;j++){
  const at=rand()*total
  let lo=0,hi=accum.length-1
  while(lo<hi){let m=(lo+hi)>>1;if(accum[m]<at)lo=m+1;else hi=m}
  const a=3*ix[3*lo],b=3*ix[3*lo+1],c=3*ix[3*lo+2]
  const r=sqrt(rand()),u=1-r,w=r*rand(),d=r-w
  const coord=(arr,k)=>arr[a+k]*u+arr[b+k]*w+arr[c+k]*d
  const x=coord(pos,0),y=coord(pos,1),z=coord(pos,2),Z=abs(z),s=z>0?1:-1
  const orbit=((x+35.6)/2.52)**2+((y-23.2)/2.31)**2
  const down=coord(norm,1)
  const vellus=y<4.2 && y>1.38 && down>.32 && j%6===0
  const mask=smooth(1.0,1.68,orbit)*smooth(-45.6,-41.6,x)*(vellus?.18:smooth(2.75,7.75,y))
  if(mask<.04)continue
  N.set(coord(norm,0),coord(norm,1),coord(norm,2)).normalize()
  const head=1-smooth(-32,-19,x),leg=1-smooth(4,14,y)
  // Continuous comb direction with superimposed clump-scale variation.
  const wave=.32*sin(.32*y+z*.28+.1*x)+.12*sin(.53*x-.73*y+.4*z)
  const swirl=.21*sin(1.49*y+.79*z+.25*x+wave)+.14*sin(2.28*z-1.16*y+.12*x)
  const tuft=.5+.5*sin(1.47*y-.2*x+1.75*Z+2*wave)
  D.set(1-.74*leg,-.43+.57*head-1.06*leg+wave*.46,s*(.5+.16*head+.18*wave)*smooth(0,6,Z))
  D.addScaledVector(N,-D.dot(N))
  if(D.lengthSq()<.00001)D.set(0,-1,0)
  D.normalize();B.crossVectors(N,D).normalize()
  D.addScaledVector(B,s*(swirl*.52+.22*wave)+(rand()-.5)*.45).normalize()
  const guard=rand()<.041 && !vellus
  const len=(vellus?.52:1)*(guard?4.55+1.8*rand():1.66+1.73*rand()+.57*tuft)*(1-.63*head)*(1-.44*leg)*(.25+.75*mask)
  const lift=(.26+.17*rand()+.05*wave)*len
  D.multiplyScalar(len)
  const shade=shadows(x,y,z)*(.68+.27*rand()+.088*tuft+.053*wave)
  const width=(vellus?.48:1)*(guard?.018:.019+rand()*.026)*(1-.27*head)*(1.16-.16*quality)
  roots.set([x,y,z],3*count);D.toArray(dirs,3*count);N.toArray(norms,3*count)
  attrs.set([lift,width,shade,rand()-.5],4*count);count++
 }
 const g=new T.InstancedBufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,-1,.42,0,1,.42,0,-1,.78,0,1,.78,0,0,1,0],3))
 g.setIndex([0,1,2,2,1,3,2,3,4,4,3,5,4,5,6])
 for(const [name,buf,size] of [['root',roots,3],['shaft',dirs,3],['axisN',norms,3],['detail',attrs,4]])
  g.setAttribute(name,new T.InstancedBufferAttribute(buf.subarray(0,size*count),size))
 g.instanceCount=count
 g.boundingSphere=new T.Sphere(new T.Vector3(0,20,0),62)
 const mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{breath,headMotion},vertexShader:breathe+`
 attribute vec3 root,shaft,axisN;
 attribute vec4 detail;
 varying vec3 fiber;
 void main(){
  float t=position.y;
  vec3 bend=cross(axisN,shaft)*detail.w*.32;
  vec3 p=root+shaft*t+axisN*(detail.x*(1.7*t-.7*t*t)-.042)+bend*t*t;
  vec3 V=normalize((inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz-p);
  vec3 tangent=normalize(shaft+axisN*detail.x*(1.7-1.4*t)+2.*bend*t);
  vec3 across=normalize(cross(V,tangent));
  float width=detail.y*(1.-.74*t);
  vec3 N=normalize(axisN);
  float ndv=clamp(dot(N,V),0.,1.);
  p+=across*position.x*width;
  vec3 L=normalize(vec3(-.59,.79,.48));
  vec3 rim=normalize(vec3(.45,.55,-.86));
  float key=clamp(.42+.58*dot(N,L),0.,1.);
  float back=clamp(dot(N,rim),0.,1.);
  float sheen=pow(1.-abs(dot(tangent,normalize(V+L))),5.);
  vec3 lit=vec3(.286,.272,.28)+vec3(.693,.676,.649)*key+vec3(.36,.425,.51)*back;
  lit+=vec3(.09,.095,.12)*sheen*key;
  lit+=vec3(.21,.24,.275)*pow(1.-ndv,3.)*(.24+.76*key);
  fiber=lit*detail.z*(.74+.38*t);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(animateCoat(p),1.);
 }`,fragmentShader:`
 varying vec3 fiber;
 void main(){
  gl_FragColor=vec4(fiber,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`})
 const hair=new T.Mesh(g,mat);hair.name='Groomed guard hairs and underfur';parent.add(hair)
 return {skin,hair,count,headMotion,update(t){
  breath.value=.56*Math.sin(t*8.05+.4*sin(t*1.7))+.085*sin(16.1*t)+.25*sin(t*2.18)
 }}
}
