import * as T from '../atlas/three.mjs'

const {sin,cos,PI,pow}=Math, tau=2*PI, V=(...args)=>new T.Vector3(...args)
const clamp=x=>Math.max(0,Math.min(1,x))

// Scales are laid down in staggered courses around the shaft. The same
// tile drives both the pigmentation and grazing-light relief.
function scaleTile(random){
  const w=384,h=192,pixels=new Uint8Array(w*h*4)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=i/w*30,y=j/h*12
    const v=y%1,u=(x+Math.floor(y)*.5+.045*sin(v*tau))%1
    const row=pow(.5+.5*cos(v*tau),10)
    const side=pow(.5+.5*cos(u*tau),9)*sin(v*PI)
    const scute=.94-.105*row-.063*side+.04*sin(v*PI)+.04*(random()-.5)
    const p=4*(j*w+i)
    pixels[p]=pixels[p+1]=pixels[p+2]=Math.floor(255*clamp(scute));pixels[p+3]=255
  }
  const map=new T.DataTexture(pixels,w,h)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true
  return map
}

function nails(parent){
  // Same foot-local frame and digital fan as the resting limb cage.
  const pos=[],colors=[],idx=[],n=10,m=10
  for(const s of [-1,1])for(const hind of [false,true]){
    const x0=(hind?26:-18)+2*s-1,z0=hind?14:8,split=hind?-3.24:-2.23
    const toes=hind?5:4
    for(let j=0;j<toes;j++){
      const a=(toes-1)*.5-j,spread=a*(hind?1.67:1.71)
      const length=(hind?9.9:7.9)-.43*a*a+.13*s*a
      const start=pos.length/3
      for(let k=0;k<=n;k++){
        const q=k/n,t=.864+.34*q
        const w=.223*pow(1-q,.66)*(.78+.28*sin(PI*q))
        const b=new T.Color(0xf2b59f).lerp(new T.Color(0xfff4e4),Math.sqrt(q))
        for(let l=0;l<m;l++){
          const rad=tau*l/m,dx=cos(rad)*w
          const x=split+(-length-split)*t+.11*a*dx
          const y=-.28+.036*sin(PI*q)-.78*pow(q,2.12)+.69*w*sin(rad)
          const z=a*1.08+(spread-a*1.08)*t+dx
          pos.push(x0+x*cos(.07)+z*sin(.07),1.30+y,s*(z0-x*sin(.07)+z*cos(.07)))
          colors.push(b.r,b.g,b.b)
          if(k<n){
            const i=start+k*m+l,h=start+k*m+(l+1)%m
            if(s<0)idx.push(i,i+m,h,h,i+m,h+m)
            else idx.push(i,h,i+m,h,h+m,i+m)
          }
        }
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(idx);g.computeVertexNormals()
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.34,side:T.DoubleSide}))
  mesh.name='Claws';parent.add(mesh)
}

export function makeTail(parent){
  let seed=0x9244
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const path=new T.CatmullRomCurve3([
    [43,13,0],[52,7.5,-.52],[61,3.14,-.6],[71,1.64,.65],
    [83,1.49,1.3],[94,1.24,-1.8],[100,1.06,-10.5],[98,.92,-22.4],
    [88,.75,-31.3],[74,.55,-35.4],[63,.37,-40.3],[58,.29,-47]
  ].map(a=>V(...a)))
  path.arcLengthDivisions=450
  const N=848,M=28,positions=[],colors=[],normals=[],uv=[],indices=[],flex=[]
  const hairs=[],hc=[],hn=[],hf=[]
  const warmth=new T.Color(0xe7ab9e),rose=new T.Color(0xda948b)
  const soft=new T.Color(0xffcfbc),pale=new T.Color(0xffe1cd)
  const frames=path.computeFrenetFrames(N,false)
  const at=(arr,v)=>arr.push(v.x,v.y,v.z)
  function movement(t){
    const f=clamp((t-.48)/.52)
    return V(1.55*f*f,0,-.35*f*f)
  }
  for(let i=0;i<=N;i++){
    const t=i/N,p=path.getPointAt(t),n=frames.normals[i],b=frames.binormals[i]
    const d=frames.tangents[i],move=movement(t)
    const scale=2.12-1.68*t-.21*Math.sqrt(t)
    const ripple=cos(tau*t*174),r=scale*(.993+.009*ripple)*Math.sqrt(clamp((1-t)*235))
    p.y=Math.max(r+.005,p.y)
    for(let j=0;j<=M;j++){
      const v=j/M,angle=tau*v
      const radial=n.clone().multiplyScalar(cos(angle)).addScaledVector(b,sin(angle))
      const vtx=p.clone().addScaledVector(radial,r)
      const normal=radial.clone().addScaledVector(d,.049*sin(tau*t*174)+.021).normalize()
      const color=warmth.clone().lerp(rose,.3+.15*sin(tau*t*7)+.12*cos(angle*3+t*18))
      color.lerp(soft,.18+.35*t+.18*radial.y).multiplyScalar(.93+.045*ripple+.047*random())
      at(positions,vtx);at(normals,normal);colors.push(color.r,color.g,color.b)
      uv.push(v,t*174/12);at(flex,move)
      if(i<N&&j<M){
        const k=i*(M+1)+j
        indices.push(k,k+1,k+M+1,k+1,k+M+2,k+M+1)
      }
      if(j<M&&i<N-10&&radial.y>-.65&&random()<.056*(1.1-.61*t)){
        const side=V().crossVectors(d,radial).multiplyScalar(.014+.016*random())
        const end=vtx.clone().addScaledVector(d,.23+.47*random()).addScaledVector(radial,.12+.23*random())
        const root=vtx.clone().addScaledVector(radial,-.015)
        for(const a of [root.clone().sub(side),root.clone().add(side),end]){
          at(hairs,a);at(hn,radial);at(hf,move)
          const c=a===end?pale:soft;hc.push(c.r,c.g,c.b)
        }
      }
    }
  }
  function geometry(pos,norm,color,morph){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
    g.setAttribute('color',new T.Float32BufferAttribute(color,3))
    g.morphTargetsRelative=true
    g.morphAttributes.position=[new T.Float32BufferAttribute(morph,3)]
    return g
  }
  const g=geometry(positions,normals,colors,flex)
  g.setIndex(indices);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const map=scaleTile(random)
  const tail=new T.Mesh(g,new T.MeshStandardMaterial({
    vertexColors:true,map,bumpMap:map,bumpScale:.058,roughness:.63,
  }))
  const bristles=new T.Mesh(geometry(hairs,hn,hc,hf),new T.MeshLambertMaterial({
    vertexColors:true,side:T.DoubleSide
  }))
  tail.name='Tail';bristles.name='Tail guard hairs'
  parent.add(tail,bristles);nails(parent)
  return seconds=>{
    const slow=sin(seconds*1.17)*.24+sin(seconds*.65)*.18
    const tip=slow+.51*sin(seconds*3.6)*pow(.5+.5*sin(seconds*.811),12)
    tail.morphTargetInfluences[0]=bristles.morphTargetInfluences[0]=tip
  }
}
