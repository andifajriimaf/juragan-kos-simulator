import * as THREE from 'three';
import type { PetParts } from './petMeshes';
import type { OwnerLayout } from './ownerLayout';
import type { GameState } from '../types';
import { catRoutine } from '../game/core/homeCat.ts';
import { catRoute } from './catRoute.ts';

// One indexed mesh per purchase. The room owns its geometry and material.
function makeGood(bed: boolean) {
  const profile = bed
    ? [[0,.085],[.25,.082],[.32,.064],[.35,.13],[.4,.145],[.43,.09],[.405,0],[0,0]]
    : [[0,.035],[.115,.035],[.145,.105],[.16,.105],[.19,.02],[.18,0],[0,0]];
  const geometry = new THREE.LatheGeometry(profile.reverse().map(([x,y]) => new THREE.Vector2(x,y)), 18);
  const color = new THREE.Color();
  const colors: number[] = [];
  for (let i = 0; i < geometry.attributes.position.count; i++) {
    const inner = i % profile.length >= profile.length - 3;
    color.setHex(bed ? (inner ? 0xffdda4 : 0xb96845) : (inner ? 0xffebca : 0x468980));
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 }));
  mesh.name = bed ? 'cat-bed' : 'cat-bowl';
  return mesh;
}

export class PetRest {
  private editing = false;
  private route?: ReturnType<typeof catRoute> | null;
  private bed?: ReturnType<typeof makeGood>;
  private bowl?: ReturnType<typeof makeGood>;
  private pet?: THREE.Group;
  private targets?: THREE.Object3D[];
  private current = -1;
  private destination = -1;
  private path: {x:number; z:number}[] = [];
  private pause = 0;
  private meal = 0;
  private goods = -1;

  invalidate(editing = this.editing) {
    this.editing = editing;
    this.goods = -1;
    this.route = undefined;
    if (this.bed) this.bed.visible = false;
    if (this.bowl) this.bowl.visible = false;
    this.leave();
  }

  leave() {
    if (this.pet && this.targets) {
      const i = this.targets.indexOf(this.pet);
      if (i >= 0) this.targets.splice(i, 1);
      this.pet.visible = false;
    }
    this.pet = undefined;
    this.targets = undefined;
    this.meal = 0;
  }

  step(group: THREE.Group, layout: OwnerLayout, cat: THREE.Group | null, state: GameState, dt: number) {
    if (this.editing) return;
    if (!state.hasPetCat) {
      if (this.pet || this.route) this.invalidate();
      return;
    }
    if (this.route === undefined) this.route = catRoute(layout) ?? null;
    const route = this.route;
    if (!route) return;
    const goods = Number(!!state.catBed) + 2 * Number(!!state.catBowl);
    if (this.goods !== goods) {
      this.goods = goods;
      if (state.catBed && !this.bed) group.add(this.bed = makeGood(true));
      if (state.catBowl && !this.bowl) group.add(this.bowl = makeGood(false));
      if (this.bed) {
        const p = route.point(route.bed);
        this.bed.position.set(p.x,.05,p.z);
        this.bed.visible = !!state.catBed;
      }
      if (this.bowl) {
        const p = route.point(route.bowl);
        this.bowl.position.set(p.x,.05,p.z);
        this.bowl.visible = !!state.catBowl && route.bowl !== route.bed;
      }
    }
    if (!cat) { if (this.pet) this.leave(); return; }
    if (this.pet !== cat) {
      this.leave();
      this.pet = cat;
      this.targets = layout.indoorTargets;
      if (!this.targets.includes(cat)) this.targets.push(cat);
      const entry = route.point(route.greeting);
      cat.position.set(entry.x,.055,entry.z);
      cat.scale.setScalar(.8);
      cat.rotation.set(0,Math.PI/2,0);
      cat.visible = true;
      this.current = route.greeting;
      this.destination = route.door;
      this.path = route.path(this.current, this.destination);
      this.pause = 4;
    }
    const phase = catRoutine(state.timeOfDay);
    const parts = cat.userData.petParts as PetParts;
    if (cat.userData.mealPending) {
      delete cat.userData.mealPending;
      this.meal = 3;
    }
    const happy = cat.userData.petHappyTimer ?? 0;
    if (happy > 0) {
      cat.userData.petHappyTimer = Math.max(0, happy - dt);
      parts.animation?.step('Play', dt);
      return;
    }
    if (!this.path.length) {
      const target = this.meal > 0 && state.catBowl ? route.eat :
        this.pause > 0 || phase === 'yard' ? route.door : route[phase];
      if (this.current !== target) {
        this.destination = target;
        this.path = route.path(this.current, target);
      }
    }
    const next = this.path[0];
    if (next) {
      const dx = next.x - cat.position.x, dz = next.z - cat.position.z;
      const distance = Math.hypot(dx,dz);
      const ratio = distance ? Math.min(1, 1.25 * dt / distance) : 1;
      cat.position.x += dx * ratio;
      cat.position.z += dz * ratio;
      cat.position.y = .055;
      cat.rotation.y = Math.atan2(dx,dz);
      if (ratio === 1) {
        this.path.shift();
        if (!this.path.length) this.current = this.destination;
      }
      parts.animation?.step('Walk',dt);
      return;
    }
    const sleep = this.pause <= 0 && this.meal <= 0 && (phase === 'bed' || phase === 'sofa');
    cat.position.y = state.catBed && this.current === route.bed ? .132 : .055;
    cat.rotation.y = this.meal > 0 && this.bowl?.visible
      ? Math.atan2(this.bowl.position.x - cat.position.x, this.bowl.position.z - cat.position.z)
      : this.current === route.door ? 1.85 : .48;
    parts.animation?.step(this.meal > 0 ? 'Play' : sleep ? 'Sleep' : 'Sit',dt);
    this.pause = Math.max(0,this.pause-dt);
    this.meal = Math.max(0,this.meal-dt);
  }
}
