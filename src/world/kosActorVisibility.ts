import * as THREE from 'three';
import { actorViews, type ActorPart } from './characters/actorLod.ts';
import type { KosShadowVolume } from './kosShadowVolume.ts';
import { KosPanel } from './kosOccluders.ts';

// Render-only decisions. Never detach the actor, pause its mixer or hide the
// interaction root. An off-screen actor can still cast a visible shadow.
export class KosActorVisibility {
  readonly building: KosPanel[] = [];
  readonly shop: KosPanel[] = [];
  private readonly active: KosPanel[] = [];
  private readonly hidden: THREE.SkinnedMesh[] = [];
  private readonly suppressed: THREE.SkinnedMesh[] = [];
  private readonly eye = new THREE.Vector3();
  private readonly ray = new THREE.Vector3();
  private readonly center = new THREE.Vector3();
  private readonly half = new THREE.Vector3();
  private readonly sphere = new THREE.Sphere();
  private volume?: KosShadowVolume;
  private camera?: THREE.Camera;
  private view?: THREE.Frustum;
  private refresh = false;

  begin(scene: THREE.Scene, camera: THREE.PerspectiveCamera, view: THREE.Frustum,
        volume: KosShadowVolume, refresh: boolean, type: THREE.ShadowMapType) {
    if (camera.layers.mask !== 1 || (refresh && type !== THREE.PCFShadowMap)) return;
    this.volume = volume;
    const { sun } = volume;
    this.camera = camera;
    this.view = view;
    this.refresh = refresh;
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.ray.subVectors(sun.position, sun.target.position).normalize();
    const cast = refresh && sun.castShadow && sun.parent === scene && sun.shadow.camera.layers.mask === 1;
    for (let k = 0; k < 2; k++) {
      const panels = k ? this.shop : this.building;
      for (let i = 0; i < panels.length; i++) {
        const panel = panels[i];
        if (panel.prepare(scene, this.eye, view, sun, this.ray, cast)) this.active.push(panel);
      }
    }
    actorViews.set(camera, this.filter);
  }

  private readonly filter = (parts: ActorPart[]) => {
    if (!this.view || !this.volume) return;
    for (let i = 0; i < parts.length; i++) {
      const { mesh, measure } = parts[i];
      if (!mesh.visible || mesh.children.length || mesh.layers.mask !== 1 || mesh.bindMode !== THREE.AttachedBindMode) continue;
      const body = measure();
      if (body.isEmpty()) continue;
      let color = this.view.intersectsBox(body);
      let shadow = this.refresh && mesh.castShadow;
      if (!color && shadow) shadow = this.volume.keepCaster(body.getBoundingSphere(this.sphere));
      body.getCenter(this.center);
      body.getSize(this.half).multiplyScalar(0.5);
      for (let j = 0; j < this.active.length && (color || shadow); j++) {
        const panel = this.active[j];
        if (color && panel.color && panel.covers(this.center, this.half, false)) color = false;
        if (shadow && panel.shadow && panel.covers(this.center, this.half, true)) shadow = false;
      }
      // If the sun sees the actor, leave it available to Three's shadow pass.
      if (!color && !shadow) {
        mesh.visible = false;
        this.hidden.push(mesh);
      } else if (!shadow && this.refresh && mesh.castShadow) {
        mesh.castShadow = false;
        this.suppressed.push(mesh);
      }
    }
  };

  restore() {
    if (this.camera) actorViews.delete(this.camera);
    this.camera = this.view = this.volume = undefined;
    for (let i = 0; i < this.hidden.length; i++) this.hidden[i].visible = true;
    for (let i = 0; i < this.suppressed.length; i++) this.suppressed[i].castShadow = true;
    this.active.length = this.hidden.length = this.suppressed.length = 0;
  }
}
