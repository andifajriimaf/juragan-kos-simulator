import * as THREE from 'three';

// Shared lightweight radial contact shadow (1 texture + 1 geometry + 1 material for all characters/vehicles)
let sharedContactShadowGeo: THREE.PlaneGeometry | null = null;
let sharedContactShadowMat: THREE.MeshBasicMaterial | null = null;

export function attachContactShadow(
  parent: THREE.Object3D,
  radiusX = 0.44,
  radiusZ = 0.44,
  yOffset = 0.022
): THREE.Mesh {
  if (!sharedContactShadowGeo) {
    sharedContactShadowGeo = new THREE.PlaneGeometry(2, 2);
    sharedContactShadowGeo.rotateX(-Math.PI / 2);
    sharedContactShadowGeo.userData.shared = true;
  }
  if (!sharedContactShadowMat) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.56)');
      grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.24)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    tex.userData.shared = true;
    sharedContactShadowMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    sharedContactShadowMat.userData.shared = true;
  }
  const mesh = new THREE.Mesh(sharedContactShadowGeo, sharedContactShadowMat);
  mesh.name = '__contactShadow';
  mesh.scale.set(radiusX, 1, radiusZ);
  mesh.position.set(0, yOffset, 0);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 1;
  parent.add(mesh);
  return mesh;
}
