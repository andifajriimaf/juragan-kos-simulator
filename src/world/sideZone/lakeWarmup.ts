import * as THREE from 'three';
import { createLakeCloudReflectionTexture, createLakeWaterNormalTexture, createLakeWaterRippleTexture } from './lakeWaterSurface.ts';

export interface LakeMaps {
  ripple: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  cloud: THREE.CanvasTexture;
}

// Give the loading overlay a chance to paint between procedural texture jobs.
// Timers also settle if the browser suspends animation frames.
export async function prepareLakeMaps<T>(create: (maps: LakeMaps) => T, cancelled: () => boolean): Promise<T | undefined> {
  const pending: THREE.Texture[] = [];
  try {
    const ripple = createLakeWaterRippleTexture();
    pending.push(ripple);
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    if (cancelled()) return;
    const normal = createLakeWaterNormalTexture();
    pending.push(normal);
    const cloud = createLakeCloudReflectionTexture();
    pending.push(cloud);
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    if (cancelled()) return;
    const zone = create({ ripple, normal, cloud });
    pending.length = 0; // FishingPondBuilder now owns disposal.
    return zone;
  } finally {
    for (const texture of pending) texture.dispose();
  }
}

type WarmRenderer = Pick<THREE.WebGLRenderer,
  'getRenderTarget' | 'getScissor' | 'getScissorTest' | 'setScissor' | 'setScissorTest' | 'render'
> & { shadowMap: { autoUpdate: boolean; needsUpdate: boolean } };

// compileAsync prepares programs but does not upload every geometry. Submit one
// zero-area pass after the real entry frame, using the same lights and camera.
// No pixels or shadow maps are written, even if an object is temporarily shown.
export function warmLakeDraws(
  renderer: WarmRenderer, scene: THREE.Scene, camera: THREE.Camera, rain: THREE.Points
): boolean {
  if (renderer.getRenderTarget() || renderer.shadowMap.autoUpdate || renderer.shadowMap.needsUpdate) return false;
  const scissor = renderer.getScissor(new THREE.Vector4());
  const test = renderer.getScissorTest();
  const culled: THREE.Object3D[] = [];
  const hidden: THREE.Object3D[] = [];
  const skipped = new Map<THREE.Object3D, number>();
  const selected = new Set<THREE.Object3D>();
  let canopy: THREE.Mesh | undefined;
  let original: THREE.Material | undefined;
  try {
    const action = scene.getObjectByName('left_lot_fishing_action');
    const ripples = scene.getObjectByName('lake_rain_ripples');
    // All cast ripples share a single geometry. One ring is sufficient.
    const ring = action?.children.find(obj => obj instanceof THREE.Mesh && obj.geometry instanceof THREE.RingGeometry);
    const rainBatch = ripples?.children[0];
    for (const obj of [action, ring, rain, ripples, rainBatch]) {
      if (obj && !obj.visible) {
        hidden.push(obj);
        obj.visible = true;
      }
    }
    // Keep the real lights/environment, but omit unrelated garden and player draws.
    for (const root of [action, rain, ripples, scene.getObjectByName('left_lot_fishing_lake'),
      scene.getObjectByName('seasonal-scatter-danau')]) {
      root?.traverseVisible(obj => selected.add(obj));
    }
    // The upgrade sign and instanced lamps can enter the dock orbit at its edges.
    scene.getObjectByName('garden_field_cozy_v3')?.traverseVisible(obj => {
      if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.BoxGeometry) selected.add(obj);
    });
    scene.traverseVisible(obj => {
      if (!(obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line)) return;
      // One representative non-instanced canopy prepares both faces of the
      // camera occlusion shader. SideZoneLightOcclusion owns the cached clone.
      if (!canopy && obj instanceof THREE.Mesh && !(obj instanceof THREE.InstancedMesh) &&
          obj.material instanceof THREE.MeshStandardMaterial && obj.material.name === 'cozy_leaf_summer' &&
          obj.material.visible && !obj.userData.__sideOccOrigMat) {
        canopy = obj;
        original = obj.material;
        const fade = obj.material.clone();
        fade.transparent = true;
        fade.depthWrite = false;
        fade.userData.shared = false;
        obj.userData.__sideOccOrigMat = original;
        obj.userData.__sideOccFadeMat = fade;
        obj.material = fade;
      }
      const smallBatch = obj instanceof THREE.InstancedMesh && obj.geometry instanceof THREE.BoxGeometry;
      if (obj !== canopy && !smallBatch && !selected.has(obj)) {
        skipped.set(obj, obj.layers.mask);
        obj.layers.mask = 0;
      } else if (obj.frustumCulled) {
        culled.push(obj);
        obj.frustumCulled = false;
      }
    });
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, 0, 0);
    renderer.render(scene, camera);
    return true;
  } finally {
    if (canopy && original) canopy.material = original;
    for (const [obj, mask] of skipped) obj.layers.mask = mask;
    for (const obj of culled) obj.frustumCulled = true;
    for (const obj of hidden) obj.visible = false;
    renderer.setScissor(scissor);
    renderer.setScissorTest(test);
  }
}
