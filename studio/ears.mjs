import * as T from '../atlas/three.mjs'

const {sin,cos,exp,PI}=Math
const clamp=x=>Math.min(1,Math.max(0,x))
const bell=(x,spread)=>exp(-(x*x)/(spread*spread))

// A pigment field inside the pinna. Gaussian falloff keeps even the smallest
// branches beneath the surface rather than drawing raised lines on the skin.
function pigment(rng) {
  const size=384, pixels=new Uint8Array(size*size*4), blood=new Float32Array(size*size)
  function branch(x,y,angle,len,w,depth,turn){
    const phase=2*PI*rng(), count=Math.ceil(size*len*.54)
    for(let k=0;k<count;k++){
      const t=k/count, a=angle+turn*t+.052*sin(phase+11*t)+.021*sin(24*t)
      x+=len/count*sin(a); y+=len/count*cos(a)
      if(x*x+y*y>.87)break
      const px=(x+1)*.5*size, py=(y+1)*.5*size
      const width=(w*(1-t*.63)+.48), radius=Math.ceil(2.6*width)
      for(let j=Math.floor(py)-radius;j<=py+radius;j++)for(let i=Math.floor(px)-radius;i<=px+radius;i++){
        const d=((px-i)**2+(py-j)**2)/(width*width)
        const a=(1-t*.93)*(1-depth*.23)*(.63*exp(-d*.86)+.37*exp(-d*.18))
        blood[i+size*j]=Math.max(blood[i+size*j],a)
      }
      if(depth<2 && k>count*.14 && rng()<4/count){
        const sign=rng()<.5?-1:1
        branch(x,y,a+sign*(.36+rng()*.58),(.18+rng()*.24)*len,w*.5,depth+1,-.47*sign)
      }
    }
  }
  for(let j=0;j<6;j++){
    branch(-.06+.062*j,-.74+.04*rng(),-.86+.3*j+.11*rng(),1.2+rng()*.55,1+rng()*.8,0,.57-.22*j)
  }
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=2*i/size-1,y=2*j/size-1,p=i+size*j
    const d=Math.hypot(x,y), rim=clamp((d-.76)*4.6), vein=blood[p]*clamp(1.85-1.3*d)
    const grain=(rng()-.5)*9+2.1*sin(21*x+3.5*sin(16*y))*cos(17*y)+1.4*sin(54*y+23*x)
    const shade=14*bell(x-.05,.32)*bell(y+.4,.33)+6*bell(y+.17,.55)
    const v=grain-shade
    pixels[4*p]=Math.min(255,237+rim*11+.65*v-19*vein)
    pixels[4*p+1]=162+47*rim+10*y+v-46*vein
    pixels[4*p+2]=151+39*rim+7*y+v-28*vein
    pixels[4*p+3]=255
  }
  const tex=new T.DataTexture(pixels,size,size)
  tex.colorSpace=T.SRGBColorSpace
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=true;tex.needsUpdate=true
  return tex
}

function pinnaMaterial(random) {
  const skin=new T.MeshStandardMaterial({map:pigment(random),roughness:.68,vertexColors:true})
  // Wrap the lighting across the thin cartilage. The membrane passes more
  // warm light than the dense rolled rim and the deeply folded base.
  skin.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      #if NUM_DIR_LIGHTS > 0
        float radius = length(vMapUv-.5)*2.;
        float thin = (.22+.78*smoothstep(.18,.64,vMapUv.y))*(1.-.72*smoothstep(.79,1.,radius));
        vec3 warmTransmission = vec3(0.);
        #pragma unroll_loop_start
        for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
          warmTransmission += directionalLights[i].color * pow(max(0.,dot(-normal,directionalLights[i].direction)),1.35);
        }
        #pragma unroll_loop_end
        outgoingLight+=diffuseColor.rgb*vec3(.15,.064,.051)*thin*warmTransmission;
      #endif
      #include <opaque_fragment>`)
  }
  return skin
}

export function makeEars(parent) {
  const hinges=[]
  for(const side of [-1,1]){
    let seed=side===1?729:233
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    const hinge=new T.Group()
    hinge.name='pinna-'+side
    hinge.position.set(-27.7,24.4,side*8.6)
    parent.add(hinge); hinges.push(hinge)
    function surface(u,v,depth) {
      const r=Math.hypot(u,v)
      const w=u*(1+.135*v-.095*v*v)*(1-.15*bell(v+.66,.28))
      const fold=.66*bell(u-.51+.23*v,.17)*bell(v+.35,.39)
          +.8*bell(u+.25+.21*v,.12)*bell(v+.46,.27)
          +.41*bell(r-.81,.075)*bell(v+.14,.76)
      const cup=2.65*(1-r*r)+.65*bell(u-.12,.45)*bell(v+.32,.26)-fold
          -.36*bell(r-.945,.055)+.12*sin(6*u+3*v)*r*r-depth
      const x=-26.7+4.68*w+1.74*v+.62*v*v+.70*cup
      const y=30.9+7.48*v+.53*w-.31*u*u+.11*sin(5*u)*r
      const z=9.9+4.36*w+2.06*v-.53*v*v-.735*cup
      return new T.Vector3(x,y,side*z).sub(hinge.position)
    }
    const positions=[],uv=[],colors=[],faces=[],N=100,rows=41
    const tri=(a,b,c)=>side>0?faces.push(a,b,c):faces.push(a,c,b)
    function vertex(u,v,depth,brightness){
      const p=surface(u,v,depth)
      positions.push(p.x,p.y,p.z);uv.push(.5+u*.5,.5+v*.5)
      const s=brightness*(1-.21*bell(u-.09,.3)*bell(v+.36,.3))
      colors.push(s,s,s)
    }
    let previous=0
    vertex(0,0,.135,.98)
    function ring(r,offset,tint){
      const start=positions.length/3
      for(let i=0;i<N;i++){
        const a=2*PI*i/N,u=cos(a)*r,v=sin(a)*r
        const thick=.115+.079*bell(r-.94,.12)+.19*bell(v+.53,.34)
        vertex(u,v,offset*thick,tint)
        const j=(i+1)%N
        if(!previous)tri(0,start+i,start+j)
        else {
          tri(previous+i,start+i,start+j)
          tri(previous+i,start+j,previous+j)
        }
      }
      previous=start
    }
    for(let j=1;j<=rows;j++)ring(.975*j/rows,1,1)
    for(let j=1;j<=7;j++)ring(.975+.025*sin(j*PI/8),cos(j*PI/8),1.015)
    for(let j=rows;j>0;j--)ring(.975*j/rows,-1,1.025)
    const end=positions.length/3
    vertex(0,0,-.135,1.02)
    for(let i=0;i<N;i++)tri(previous+i,end,previous+(i+1)%N)
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.setIndex(faces);geo.computeVertexNormals()
    const membrane=new T.Mesh(geo,pinnaMaterial(random))
    membrane.name='pinna-membrane';hinge.add(membrane)
    const hair=[]
    for(let j=0;j<1360;j++){
      const a=2*PI*random(),r=j<740?.944+.053*random():Math.sqrt(random())*.98
      const u=r*cos(a),v=r*sin(a)
      const back=j>=740 || random()<.42,depth=back?-.12:.125
      const p=surface(u,v,depth)
      const length=.16+random()*.54
      const q=surface(u+.019*length,v+.083*length,depth+(back?-.56:.56)*length)
      const dx=.009+.014*random(),dy=.009*random()
      hair.push(p.x-dx,p.y-dy,p.z-side*dx,p.x+dx,p.y+dy,p.z+side*dx,q.x,q.y,q.z)
    }
    const fluff=new T.BufferGeometry()
    fluff.setAttribute('position',new T.Float32BufferAttribute(hair,3))
    const fuzz=new T.Mesh(fluff,new T.MeshBasicMaterial({color:0xfff0dc,side:T.DoubleSide,transparent:true,opacity:.61,depthWrite:false,forceSinglePass:true}))
    fuzz.name='pinna-fuzz';hinge.add(fuzz)
  }
  return function update(t){
    for(let i=0;i<2;i++){
      const s=2*i-1,dt=(t+(i?1.77:4.9))%(i?7.77:10.3)-5.4
      const flick=bell(dt,.078)-.31*bell(dt-.104,.089)+.18*bell(dt-.21,.09)
      hinges[i].rotation.set(s*(.012*sin(2.4*t+i)+.087*flick),s*(.021*sin(t*1.45+i)-.147*flick),-.026*i-.057*flick)
    }
  }
}
