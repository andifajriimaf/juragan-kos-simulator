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
  const previous=renderer.domElement.width;
  if(previous!==size)renderer.setSize(size,size,false);
  try {
    renderer.render(scene,camera);
    const url = renderer.domElement.toDataURL();
    cache.set(sku,url);
    return url;
  } finally {
    if(previous!==size)renderer.setSize(previous,previous,false);
    model.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.dispose();
      const materials: THREE.Material[] = Array.isArray(child.material)?child.material:[child.material];
      for (const material of materials) material.dispose();
    });
  }
}

// Reuse the thumbnail context. Draw only on open and on an actual change of angle.
export function inspectModel(parent:HTMLElement,sku:FurnitureSku,assets?:import('../world/ownerRoomAssets').OwnerRoomAssets){
  if(!renderer){
    renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
    renderer.setSize(size,size,false);
  }
  const gl=renderer;
  const scene=new THREE.Scene(),model=createCatalogModel(sku,assets);
  const light=new THREE.DirectionalLight(0xfff3db,2);
  light.position.set(-3,5,4);
  scene.add(model,light,new THREE.HemisphereLight(0xffffff,0xffe8d8,1.85));
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,40);
  const bounds=new THREE.Box3().setFromObject(model);
  const center=bounds.getCenter(new THREE.Vector3());
  model.position.sub(center);
  camera.zoom=1.88/bounds.getSize(new THREE.Vector3()).length();
  camera.updateProjectionMatrix();
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=448;
  const ctx=canvas.getContext('2d')!;
  let angle=.38,frame=0,last=0;
  function draw(){
    frame=0;
    camera.position.set(5*Math.sin(angle),bounds.max.y<.1?11:2,5*Math.cos(angle));
    camera.lookAt(0,0,0);
    gl.render(scene,camera);
    ctx.clearRect(0,0,448,448);ctx.drawImage(gl.domElement,0,0);
  }
  function rotate(step:number){
    angle+=step;
    if(!frame)frame=requestAnimationFrame(draw);
  }
  canvas.onpointerdown=e=>{last=e.clientX;canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{
    if(canvas.hasPointerCapture(e.pointerId)){rotate((last-e.clientX)*.017);last=e.clientX}
  };
  for(const sign of [-1,1]){
    const b=document.createElement('button');
    b.textContent=sign<0?'↶':'↷';b.ariaLabel=sign<0?'Putar kiri':'Putar kanan';
    b.onclick=()=>rotate(sign*Math.PI/6);
    if(sign===1)parent.append(canvas);
    parent.append(b);
  }
  gl.setSize(448,448,false);
  draw();
  return ()=>{
    gl.setSize(size,size,false);
    cancelAnimationFrame(frame);
    model.traverse(obj=>{
      if(!(obj instanceof THREE.Mesh))return;
      obj.geometry.dispose();
      for(const m of Array.isArray(obj.material)?obj.material:[obj.material])m.dispose();
    });
  };
}
