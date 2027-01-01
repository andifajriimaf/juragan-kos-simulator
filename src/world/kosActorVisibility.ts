import * as THREE from 'three';
import { actorViews, type ActorPart } from './characters/actorLod.ts';
import type { KosShadowVolume } from './kosShadowVolume.ts';
import { seatedViews, type RoomSight } from './roomSight.ts';
import { KosScene } from './kosScene.ts';
import { KosPanel } from './kosOccluders.ts';

// Render-only decisions. Never detach the actor, pause its mixer or hide the
// interaction root. An off-screen actor can still cast a visible shadow.
export class KosActorVisibility {
  readonly building: KosPanel[] = [];
  readonly shop: KosPanel[] = [];
  private readonly active: KosPanel[] = [];
  private readonly hidden: THREE.Object3D[] = [];
  private readonly partBox = new THREE.Box3();
  private readonly phoneBox = new THREE.Box3();
  private readonly packed: readonly THREE.Mesh[];
  private readonly suppressed: THREE.SkinnedMesh[] = [];
  private readonly casters: ActorPart[] = [];
  private lightView?: THREE.Frustum;
  private readonly eye = new THREE.Vector3();
  private readonly ray = new THREE.Vector3();
  private readonly center = new THREE.Vector3();
  private readonly half = new THREE.Vector3();
  private readonly sphere = new THREE.Sphere();
  private volume?: KosShadowVolume;
  private camera?: THREE.Camera;
  private view?: THREE.Frustum;
  private scene?: THREE.Scene;
  private refresh = false;

  constructor(packed: readonly THREE.Mesh[] = []) {
    this.packed = packed;
  }

  get shadowView() { return this.lightView; }

  begin(scene: THREE.Scene, camera: THREE.PerspectiveCamera, view: THREE.Frustum,
        volume: KosShadowVolume, refresh: boolean, type: THREE.ShadowMapType) {
    if (camera.layers.mask !== 1 || (refresh && type !== THREE.PCFShadowMap)) return;
    this.scene = scene;
    this.volume = volume;
    const { sun } = volume;
    this.camera = camera;
    this.view = view;
    this.refresh = refresh;
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.ray.subVectors(sun.position, sun.target.position).normalize();
    const cast = refresh && sun.castShadow && sun.parent === scene && sun.shadow.camera.layers.mask === 1;
    this.lightView = cast ? sun.shadow.getFrustum() : undefined;
    for (let k = 0; k < 2; k++) {
      const panels = k ? this.shop : this.building;
      for (let i = 0; i < panels.length; i++) {
        const panel = panels[i];
        if (panel.prepare(scene, this.eye, view, sun, this.ray, cast)) this.active.push(panel);
      }
    }
    actorViews.set(camera, this.filter);
    return this.active;
  }

  private readonly filter = (parts: ActorPart[], root: THREE.Object3D) => {
    if (!this.view || !this.volume || !this.scene) return;
    const front = seatedViews.get(root);
    let unseen = 0;
    for (let i = 0; i < parts.length; i++) {
      const { mesh, measure } = parts[i];
      if (!mesh.visible || mesh.children.length || mesh.layers.mask !== 1 || mesh.bindMode !== THREE.AttachedBindMode) continue;
      const body = measure();
      if (body.isEmpty()) continue;
      let color = this.view.intersectsBox(body);
      let shadow = this.refresh && mesh.castShadow;
      if (!color && shadow) shadow = this.volume.keepCaster(body.getBoundingSphere(this.sphere));
      if (!color && shadow && this.lightView) shadow = this.volume.keepPose(body) && this.volume.keepExteriorPose(body);
      body.getCenter(this.center);
      body.getSize(this.half).multiplyScalar(0.5);
      for (let j = 0; j < this.active.length && (color || shadow); j++) {
        const panel = this.active[j];
        if (color && panel.color && panel.covers(this.center, this.half, false)) color = false;
        if (shadow && panel.shadow && panel.covers(this.center, this.half, true)) shadow = false;
      }
      if (color && front?.covers(this.scene, this.eye, this.view.planes[5], body, this.packed)) color = false;
      if (!color) unseen++;
      if (!color && !shadow) {
        mesh.visible = false;
        this.hidden.push(mesh);
      } else if (shadow && this.lightView && (!color || this.scene instanceof KosScene)) {
        parts[i].filterShadow(this.lightView, color, this.scene instanceof KosScene ? body : undefined);
        this.casters.push(parts[i]);
      } else if (!shadow && this.refresh && mesh.castShadow) {
        mesh.castShadow = false;
        this.suppressed.push(mesh);
      }
    }
    if (front) {
      front.hidden = unseen === parts.length;
      if (front.hidden && front.phone?.visible && front.phone.parent === root) this.checkPhone(front, front.phone);
    }
  };

  // The small phone has its own position, outside the skinned body. Test
  // both its casing and screen, without assuming they follow skin bounds.
  checkPhone(front: RoomSight, phone: THREE.Object3D) {
    if (!this.view || !this.scene || !phone.children.length) return;
    const box = this.phoneBox.makeEmpty();
    for (let i = 0; i < phone.children.length; i++) {
      const part = phone.children[i];
      if (!(part instanceof THREE.Mesh) || part.children.length || (this.refresh && part.castShadow)) return;
      if (!part.visible || part instanceof THREE.SkinnedMesh || part instanceof THREE.InstancedMesh ||
          part.morphTargetInfluences || !(part.geometry instanceof THREE.BoxGeometry)) return;
      const geometry = part.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      if (!geometry.boundingBox) return;
      // The scene already propagated the hand prop's world matrix.
      box.union(this.partBox.copy(geometry.boundingBox).applyMatrix4(part.matrixWorld));
    }
    box.expandByScalar(0.01);
    let visible = this.view.intersectsBox(box) &&
      !front.covers(this.scene, this.eye, this.view.planes[5], box, this.packed);
    if (visible) {
      box.getCenter(this.center);
      box.getSize(this.half).multiplyScalar(0.5);
      for (let i = 0; i < this.active.length; i++) {
        const panel = this.active[i];
        if (panel.color && panel.covers(this.center, this.half, false)) {
          visible = false;
          break;
        }
      }
    }
    if (!visible) {
      phone.visible = false;
      this.hidden.push(phone);
    }
  }

  restore() {
    if (this.camera) actorViews.delete(this.camera);
    this.scene = this.camera = this.view = this.volume = this.lightView = undefined;
    for (let i = 0; i < this.casters.length; i++) this.casters[i].restore();
    for (let i = 0; i < this.hidden.length; i++) this.hidden[i].visible = true;
    for (let i = 0; i < this.suppressed.length; i++) this.suppressed[i].castShadow = true;
    this.active.length = this.hidden.length = this.suppressed.length = this.casters.length = 0;
  }
}
