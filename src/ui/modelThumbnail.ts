import * as THREE from 'three';
import { createCatalogModel } from '../world/ownerCatalogModels';
import type { FurnitureSku } from '../game/core/ownerFurniture';

const cache = new Map<FurnitureSku,string>();
let renderer: THREE.WebGLRenderer | undefined;
const size = 128;

// Only photograph visible procedural products, once per SKU.
export function modelThumbnail(node: HTMLElement, sku: FurnitureSku) {
  const show = (url:string) => { node.style.background=`center / contain no-repeat url(${url})`; };
  const cached = cache.get(sku);
  if (cached) return show(cached);
  const observer = new IntersectionObserver(entries => {
    if (!node.isConnected || entries.some(entry => entry.isIntersecting)) {
      observer.disconnect();
      if (node.isConnected) show(cache.get(sku) ?? photograph(sku));
    }
  });
  observer.observe(node);
}

function photograph(sku:FurnitureSku) {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({alpha:true,antialias:true});
    renderer.setSize(size,size,false);
  }
  const scene = new THREE.Scene();
  const model = createCatalogModel(sku);
  const light = new THREE.DirectionalLight(0xfff8eb,2);
  light.position.set(-3,5,4);
  scene.add(model,light,new THREE.HemisphereLight(0xffffff,0xffe8d8,1.85));
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,.01,30);
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  camera.position.set(4,box.max.y-box.min.y < .08 ? 12 : 3,8).add(center);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  const extent = box.applyMatrix4(camera.matrixWorldInverse).getSize(new THREE.Vector3());
  camera.zoom=1.9/Math.max(extent.x,extent.y);
  camera.updateProjectionMatrix();
  try {
    renderer.render(scene,camera);
    const url = renderer.domElement.toDataURL();
    cache.set(sku,url);
    return url;
  } finally {
    model.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.dispose();
      const materials: THREE.Material[] = Array.isArray(child.material)?child.material:[child.material];
      for (const material of materials) material.dispose();
    });
  }
}
