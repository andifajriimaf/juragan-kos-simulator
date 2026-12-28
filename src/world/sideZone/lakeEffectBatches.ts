import * as THREE from 'three';

/** Multiple independently animated small meshes of one material, one draw call. */
export class LakeAnimatedParts {
  readonly mesh: THREE.InstancedMesh;
  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    // Count/poses change each frame; the owning effect group gates visibility.
    this.mesh.frustumCulled = false;
  }
  sync(parts: readonly THREE.Object3D[], world = false): void {
    let n = 0;
    for (const part of parts) {
      if (!part.visible) continue;
      if (!world) part.updateMatrix();
      this.mesh.setMatrixAt(n++,world ? part.matrixWorld : part.matrix);
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  hide(): void { this.mesh.count = 0; this.mesh.visible = false; }
}

/** Ring opacity is per vertex, so independent fades need no extra materials.
 * Transforms match the former horizontal RingGeometry meshes. */
export class LakeRippleBatch {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly base: THREE.BufferAttribute;
  private readonly positions: THREE.BufferAttribute;
  private readonly colors: THREE.BufferAttribute;
  private readonly count: number;
  constructor(capacity: number, inner: number, outer: number, segments: number, renderOrder: number) {
    const ring = new THREE.RingGeometry(inner,outer,segments);
    this.base = ring.getAttribute('position') as THREE.BufferAttribute;
    this.count = this.base.count;
    const geometry = new THREE.BufferGeometry();
    this.positions = new THREE.BufferAttribute(new Float32Array(capacity*this.count*3),3).setUsage(THREE.DynamicDrawUsage);
    this.colors = new THREE.BufferAttribute(new Float32Array(capacity*this.count*4),4).setUsage(THREE.DynamicDrawUsage);
    const rgb = new THREE.Color(0xe4f5ff);
    for (let i=0;i<capacity*this.count;i++) this.colors.setXYZW(i,rgb.r,rgb.g,rgb.b,0);
    geometry.setAttribute('position',this.positions);
    geometry.setAttribute('color',this.colors);
    const indices: number[] = [];
    const index = ring.index;
    if (index) for (let n=0;n<capacity;n++) for (let i=0;i<index.count;i++) indices.push(index.getX(i)+n*this.count);
    geometry.setIndex(indices);
    ring.dispose();
    this.mesh = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
      vertexColors:true, transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
    this.mesh.visible = false;
  }
  setRing(i: number,x: number,y: number,z: number,scale: number,opacity: number): void {
    for (let j=0;j<this.count;j++) {
      const k=i*this.count+j;
      this.positions.setXYZ(k,x+this.base.getX(j)*scale,y,z-this.base.getY(j)*scale);
      this.colors.setW(k,opacity);
    }
  }
  finish(): void {
    this.mesh.visible = true;
    this.positions.needsUpdate = true;
    this.colors.needsUpdate = true;
  }
}
