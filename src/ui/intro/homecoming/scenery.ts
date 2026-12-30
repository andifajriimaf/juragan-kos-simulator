import * as T from 'three';
import { attachContactShadow } from '../../../world/characters/contactShadow';
import { disposeObject3D } from '../../../world/disposeObject';
import { buildOjolScooterMesh } from '../../../world/ojolScooterMesh';

// Borrow only the road, facades and bedroom. No gameplay NPCs, clock, or extra WebGL context.
export class Scenery {
  readonly street = new T.Scene();
  readonly room = new T.Scene();
  readonly bike = new T.Group();
  private readonly scooter = buildOjolScooterMesh(
    (color, roughness) => new T.MeshStandardMaterial({ color, roughness }),
    true,
  );
  private readonly streetSet = new T.Group();
  private readonly roomSet = new T.Group();
  private readonly door = new T.Group();
  private readonly sky = new T.HemisphereLight(0xabc7ff, 0x564891, 1);
  private readonly sun = new T.DirectionalLight(0x9bbaff, 1);
  private readonly rim = new T.DirectionalLight(0x89bcff, 1.24);
  private readonly key = new T.PointLight(0xffd9aa, 14, 7, 1.65);
  private readonly porch = new T.PointLight(0xffb752, 4, 4.5, 1.65);
  private readonly bedside = new T.PointLight(0xffbc61, 1.79, 4, 1.65);
  private readonly ceiling = new T.PointLight(0xffdaab, 4, 8, 1.65);
  private readonly fill = new T.HemisphereLight(0xadbaff, 0xbaa1af, 1.32);
  private readonly sunrise = new T.DirectionalLight(0xffdda1, 1);
  private readonly lamps: T.MeshStandardMaterial[] = [];
  private readonly fog = new T.FogExp2(0x122047, 0.051);
  private readonly daySky = new T.Color(0xfff2dc);
  private readonly daySun = new T.Color(0xffdb9c);
  private readonly dayFog = new T.Color(0xffebc7);
  private readonly bedShadow: T.Mesh;
  private readonly backWall = new T.Mesh(
    new T.BoxGeometry(7.5, 3.22, 0.1),
    new T.MeshLambertMaterial({ color: 0xeed3a2 }),
  );

  constructor(world: T.Scene, room: T.Group) {
    for (const part of world.children)
      if (part.userData.homecoming) this.borrow(part, this.streetSet, new T.Matrix4(), true);
    this.borrow(room, this.roomSet, new T.Matrix4(), false, true);
    this.street.background = this.fog.color;
    this.street.fog = this.fog;
    this.rim.position.set(6, 3, 6);
    this.porch.position.set(-1.5, 2.4, 21.45);
    this.street.add(this.streetSet, this.bike, this.sky, this.sun, this.rim, this.key, this.porch);
    const ground = new T.Mesh(new T.PlaneGeometry(140, 140), new T.MeshLambertMaterial({ color: 0x5a8949 }));
    ground.rotation.x = -Math.PI / 2;
    this.street.add(ground);
    this.bike.add(this.scooter.group);
    this.bike.rotation.y = -Math.PI / 2;
    const headlight = new T.PointLight(0xffd58f, 2.6, 3.1, 1.65);
    headlight.position.set(0, 0.79, 1.49);
    this.bike.add(headlight);
    this.room.background = new T.Color(0x2c2430);
    this.bedside.position.set(-1.22, 1.24, -1.95);
    this.ceiling.position.set(0.3, 2.68, 0.45);
    this.sunrise.position.set(-4, 3, -1);
    this.backWall.position.set(0, 1.5, 2.76);
    this.room.add(this.roomSet, this.door, this.backWall, this.fill, this.bedside, this.ceiling, this.sunrise);
    this.bedShadow = attachContactShadow(this.room, 0.57, 0.93);
    this.bedShadow.position.set(-2.15, 0.665, -1.38);
  }

  // Snapshot transforms only. Geometry, textures and regular materials belong to KosWorld.
  private borrow(src: T.Object3D, parent: T.Group, transform: T.Matrix4, outdoor: boolean, root = false) {
    if (src.name === 'ownerRoomExit') parent = this.door;
    if (!root) {
      if (src.matrixAutoUpdate) src.updateMatrix();
      transform = new T.Matrix4().multiplyMatrices(transform, src.matrix);
    }
    if (src instanceof T.Mesh && src.visible && !(src instanceof T.SkinnedMesh)) {
      const copy = src instanceof T.InstancedMesh ? src.clone(false) : new T.Mesh(src.geometry, src.material);
      copy.matrixAutoUpdate = false;
      copy.matrix.copy(transform);
      if (outdoor && copy.material instanceof T.MeshStandardMaterial && copy.material.emissive.getHex() !== 0) {
        const lamp = copy.material.clone();
        copy.material = lamp;
        this.lamps.push(lamp);
      }
      parent.add(copy);
    }
    for (const child of src.children) this.borrow(child, parent, transform, outdoor);
  }

  daylight(a: number, x: number) {
    this.sky.color.set(0xabc7ff).lerp(this.daySky, a);
    this.sky.intensity = 1 + 1.05 * a;
    this.sun.color.set(0x9bbaff).lerp(this.daySun, a);
    this.sun.position.set(-7, 9, 6 - 11 * a);
    this.sun.intensity = 1.18 + 1.13 * a;
    this.rim.intensity = 1.24 * (1 - a);
    this.fog.color.set(0x122047).lerp(this.dayFog, a);
    this.porch.intensity = 4 * (1 - a);
    this.key.position.set(x, 3.55, 14.55);
    this.key.intensity = 14 * (1 - a);
    for (const m of this.lamps) m.emissiveIntensity = 0.82 * (1 - a);
  }
  ride(x: number) {
    this.bike.position.set(x, 0.031, 15.66);
    for (const wheel of this.scooter.wheels) wheel.rotation.x = -x / 0.26;
  }
  indoors(night: boolean, lamp: number, exit: boolean, inBed: boolean) {
    this.fill.intensity = night ? 0.56 + lamp * 0.76 : 1.72;
    this.fill.color.set(night ? 0xadbaff : 0xfff4e7);
    this.sunrise.intensity = night ? 0.24 : 1.17;
    this.bedside.intensity = lamp * 1.79;
    this.ceiling.intensity = night ? 3.92 * lamp : 2.82;
    this.door.visible = this.backWall.visible = exit;
    this.bedShadow.visible = inBed;
  }
  dispose() {
    for (const part of [this.streetSet, this.roomSet, this.door]) {
      part.removeFromParent();
      for (const obj of part.children) if (obj instanceof T.InstancedMesh) obj.dispose();
    }
    for (const lamp of this.lamps) lamp.dispose();
    disposeObject3D(this.street);
    disposeObject3D(this.room);
  }
}
