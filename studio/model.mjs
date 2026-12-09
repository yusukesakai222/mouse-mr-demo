import * as T from '../atlas/three.mjs'
import {makeFur} from './fur.mjs?v=021'
import {makeFace} from './face.mjs'
import {makeEars} from './ears.mjs'
import {makeTail} from './tail.mjs?v=021'
export function mouse(quality=1){
 const animal=new T.Group(),fur=makeFur(animal,quality)
 const head=new T.Group(),pivot=new T.Group()
 pivot.position.set(-21,21,0);head.position.copy(pivot.position).negate()
 animal.add(pivot);pivot.add(head)
 const move=[fur.update,makeFace(head),makeEars(head),makeTail(animal)]
 return {animal,fur,animate(t){
  for(const update of move)update(t)
  // Rotate the head about a shared local pivot. The coat blends this
  // rigid transform into the thorax instead of opening a seam.
  const look=Math.pow(.5+.5*Math.sin(t*.92+.5),5)
  const sniff=.5+.5*Math.sin(1.77*t)
  pivot.rotation.set(.022*Math.sin(2*t),.091*look+.024*Math.sin(2.6*t),
    -.085*look+.022*Math.sin(3*t)+.01*sniff*Math.sin(16*t))
  pivot.updateMatrix();head.updateMatrix()
  fur.headMotion.value.multiplyMatrices(pivot.matrix,head.matrix)
 }}
}
