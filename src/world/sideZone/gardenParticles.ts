import * as THREE from 'three';

// Keep transforms on the CPU. Submit only the visible instances of each effect.
export class GardenParticles {
  readonly parts: THREE.Object3D[];
  readonly batch: THREE.InstancedMesh;

  constructor(parent: THREE.Group, count: number, geo: THREE.BufferGeometry, mat: THREE.Material) {
    this.batch = new THREE.InstancedMesh(geo,mat,count);
    this.batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.batch.frustumCulled = false;
    this.batch.visible = false;
    parent.add(this.batch);
    this.parts = Array.from({length:count},()=>{
      const part=new THREE.Object3D();
      part.visible=false;
      return part;
    });
  }

  sync(): void {
    let count=0;
    for(const part of this.parts) {
      if(!part.visible) continue;
      part.updateMatrix();
      this.batch.setMatrixAt(count++,part.matrix);
    }
    this.batch.visible=count>0;
    this.batch.count=count;
    if(count) this.batch.instanceMatrix.needsUpdate=true;
  }
}
