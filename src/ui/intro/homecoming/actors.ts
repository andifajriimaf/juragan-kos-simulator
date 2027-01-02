import { introWalkClip } from './walk';
import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { RiggedGlbBundle } from '../../../world/characters/types';
import { attachContactShadow } from '../../../world/characters/contactShadow';
import { ease, clamp } from './timeline';

const SIDES = ['Left', 'Right'] as const;

// Skeletons and animation bindings are local. Cached character meshes and textures stay shared.
export class Actor {
  readonly root: T.Object3D;
  private readonly mixer: T.AnimationMixer;
  private readonly idle: T.AnimationAction;
  private readonly walk: T.AnimationAction;
  private readonly bones = new Map<string, T.Bone>();
  private readonly skeletons = new Set<T.Skeleton>();
  private readonly shoes: T.Mesh[] = [];
  private readonly socks: T.Mesh[] = [];
  private readonly hair: { mesh: T.SkinnedMesh; normal: T.BufferGeometry; tucked: T.BufferGeometry }[] = [];
  private readonly eyes = { value: 0 };
  private face?: T.Material;
  readonly shadow: T.Mesh;
  constructor(bundle: RiggedGlbBundle, owner = false) {
    const female = bundle.modelUrl?.includes('pemilik-wanita');
    this.root = clone(bundle.scene);
    this.shadow = attachContactShadow(this.root);
    this.mixer = new T.AnimationMixer(this.root);
    this.idle = this.mixer.clipAction(bundle.clips[0]).play();
    this.walk = this.mixer.clipAction(owner ? introWalkClip(bundle.clips[1]) : bundle.clips[1]).play();
    this.root.traverse((o) => {
      if (o instanceof T.Bone) this.bones.set(o.name, o);
      if (!(o instanceof T.SkinnedMesh)) return;
      this.skeletons.add(o.skeleton);
      o.frustumCulled = false;
      if (!owner || !(o.material instanceof T.MeshStandardMaterial)) return;
      if (/^[acw](\.|$)/.test(o.material.name) && (o.geometry.boundingBox?.max.y ?? 1) < 0.16) this.shoes.push(o);
      // Tuck the top of the ponytail and bangs under the helmet on this clone only.
      if (female && /^[hH](\.|$)/.test(o.material.name)) {
        const normal = o.geometry;
        const tucked = normal.clone();
        const vertices = tucked.getAttribute('position');
        for (let i = 0; i < vertices.count; i++) {
          const y = vertices.getY(i);
          const blend = ease((y - 1.41) / 0.13);
          vertices.setXYZ(
            i,
            vertices.getX(i) * (1 - 0.23 * blend),
            y - 0.06 * blend,
            vertices.getZ(i) * (1 - 0.26 * blend),
          );
        }
        this.hair.push({ mesh: o, normal, tucked });
      }
      if (o.material.name === (female ? 'Face' : 'Portrait') && o.material.map) {
        this.face = o.material = o.material.clone();
        this.face.customProgramCacheKey = () => (female ? 'hc-eyes-woman' : 'hc-eyes-man');
        this.face.onBeforeCompile = (shader) => {
          shader.uniforms.blink = this.eyes;
          shader.fragmentShader =
            'uniform float blink;\n' +
            shader.fragmentShader.replace(
              '#include <map_fragment>',
              `
          #include <map_fragment>
          vec2 atlas=${female ? 'vec2(128.)' : 'vec2(936.,896.)'};
          vec2 xy=vMapUv*atlas;
          vec2 q=${female ? '(xy-vec2(xy.x<64.?45.:82.,67.))/vec2(12.,10.)' : '(xy-vec2(xy.x<196.?171.3:222.4,121.6))/vec2(14.7,15.6)'};

          if(length(q)<1.18 && blink>0.0){
            float line=(1.-smoothstep(.055,.15,abs(q.y-.18+.30*q.x*q.x)))*(1.-smoothstep(.64,.95,abs(q.x)));
            vec3 skin=texture2D(map,vec2(xy.x,${female ? '79.' : '142.'})/atlas).rgb;
            diffuseColor.rgb=mix(diffuseColor.rgb,mix(skin,vec3(.035,.016,.012),line),blink*(1.-smoothstep(1.,1.18,length(q))));
          }`,
            );
        };
      }
    });
    if (this.shoes.length)
      for (const side of SIDES) {
        const sock = new T.Mesh(new T.SphereGeometry(1, 12, 8), new T.MeshLambertMaterial({ color: 0x455363 }));
        sock.position.set(0, -0.063, 0.045);
        sock.scale.set(0.062, 0.065, 0.128);
        this.bone(side + 'Foot').add(sock);
        this.socks.push(sock);
      }
  }

  bone(name: string) {
    return this.bones.get(name)!;
  }
  pose(t: number, walking = 0, distance?: number) {
    this.idle.weight = 1 - walking;
    this.walk.weight = walking;
    // Sample by distance so the feet follow the shot even after a skipped frame.
    const stride = 1.32;
    const duration = this.walk.getClip().duration;
    this.idle.time = t % this.idle.getClip().duration;
    this.walk.time = distance === undefined ? t % duration : ((distance / stride) % 1) * duration;
    this.mixer.update(0);
    const indoors = t >= 11 && t < 35;
    for (const piece of this.hair) piece.mesh.geometry = t < 6.12 ? piece.tucked : piece.normal;
    for (const shoe of this.shoes) shoe.visible = !indoors;
    for (const sock of this.socks) sock.visible = indoors;
    this.eyes.value = ease((t - 13.27) / 0.36) * (1 - ease((t - 18.18) / 0.23));
  }

  place(parent: T.Object3D, x: number, y: number, z: number, yaw: number) {
    if (this.root.parent !== parent) parent.add(this.root);
    this.root.position.set(x, y, z);
    this.root.rotation.set(0, yaw, 0, 'XYZ');
    this.shadow.visible = true;
  }

  ride(weight: number, driver = false) {
    this.shadow.visible = false;
    for (const side of SIDES) {
      const sign = side === 'Left' ? 1 : -1;
      this.bone(side + 'UpLeg').rotation.set(-1.42 * weight, 0, 0.42 * sign * weight);
      this.bone(side + 'Leg').rotation.x = 1.28 * weight;
      this.bone(side + 'Arm').rotation.set(-(driver ? 0.26 : 0.31) * weight, 0, (driver ? 0.26 : 0.1) * sign);
      this.bone(side + 'ForeArm').rotation.x = -(driver ? 0.93 : 1.18) * weight;
    }
  }

  // Sit on the open long edge. Swing both knees onto the mattress before reclining.
  // The inverse motion brings the feet back to that same edge in the morning.
  bedside(room: T.Scene, t: number) {
    const u = clamp(t < 15 ? (t - 11.16) / 2.68 : 1 - (t - 18.19) / 2.54);
    const sit = ease((u - 0.04) / 0.226),
      turn = ease((u - 0.385) / 0.346),
      lie = ease((u - 0.566) / 0.428);
    const yaw = (Math.PI / 2) * (1 - turn),
      lean = 0.206 * Math.sin(Math.PI * sit) - 0.2 * ease((u - 0.286) / 0.17) * (1 - lie) - (Math.PI / 2) * lie;
    const hip = 0.8 - 0.052 * sit + 0.052 * Math.sin(turn * Math.PI) + 0.002 * lie + 0.0025 * Math.sin(t * 4);
    const x = -1.265 - 0.398 * sit - 0.486 * turn,
      z = -1.132 - 0.205 * turn - 0.035 * lie;
    const pivot = this.bone('Hips').position.y;
    this.place(
      room,
      x - pivot * Math.sin(lean) * Math.sin(yaw),
      hip - pivot * Math.cos(lean),
      z - pivot * Math.sin(lean) * Math.cos(yaw),
      0,
    );
    this.shadow.visible = false;
    this.root.rotation.set(lean, yaw, 0, 'YXZ');
    for (const side of SIDES) {
      const sign = side === 'Left' ? 1 : -1,
        sw = ease((u - 0.32 + 0.045 * sign) / 0.215),
        settle = ease((u - 0.612 + 0.026 * sign) / 0.313);
      const thigh = -1.47 * sit - 0.677 * sw + 0.577 * settle;
      this.bone(side + 'UpLeg').rotation.set(thigh - lean, 0, sign * (0.037 + 0.123 * Math.sin(Math.PI * turn)));
      this.bone(side + 'Leg').rotation.x = 1.46 * sit - 0.614 * sw - 0.846 * settle;
      this.bone(side + 'Foot').rotation.x = 0.16 * Math.sin(Math.PI * sw) + 0.248 * lie;
      const brace = ease((u - 0.165) / 0.25) * (1 - ease((u - 0.54) / 0.34));
      this.bone(side + 'Arm').rotation.set(
        -0.39 * Math.sin(Math.PI * sit) + 0.54 * brace + 0.118 * lie,
        0,
        sign * (0.062 + 0.16 * brace),
      );
      this.bone(side + 'ForeArm').rotation.x = -0.06 - 0.32 * brace - 0.123 * lie;
    }
    this.bone('Head').rotation.x = 0.147 * sit + 0.16 * Math.sin(Math.PI * lie) - 0.057 * lie;
    this.bone('Head').rotation.y = 0.27 * Math.sin(Math.PI * turn) + 0.11 * lie;
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    for (const skeleton of this.skeletons) skeleton.dispose();
    this.face?.dispose();
    for (const piece of this.hair) piece.tucked.dispose();
    for (const sock of this.socks) {
      sock.geometry.dispose();
      (sock.material as T.Material).dispose();
    }
    this.root.removeFromParent();
  }
}
