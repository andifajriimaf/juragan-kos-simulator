import { walkProgress } from './walk';
import * as T from 'three';
import { disposeObject3D } from '../../../world/disposeObject';
import { quaterniusChars } from '../../../world/QuaterniusCharacterLoader';
import type { RiggedGlbBundle } from '../../../world/characters/types';
import { Actor } from './actors';
import { Scenery } from './scenery';
import { passengerHelmet } from './helmet';
import { clamp, ease, CUES } from './timeline';

export async function loadCast(female: boolean) {
  return quaterniusChars.loadHomecomingCast(female);
}

export class HomecomingDirector {
  private readonly camera = new T.PerspectiveCamera(36, 16 / 9, 0.035, 90);
  private readonly set: Scenery;
  private readonly owner: Actor;
  private readonly rider: Actor;
  private readonly rt: Actor;
  private readonly helmet: T.Group;
  private readonly marker = new T.Vector3();

  constructor(world: T.Scene, room: T.Group, female: boolean, cast: RiggedGlbBundle[]) {
    this.set = new Scenery(world, room);
    this.owner = new Actor(cast[0], true);
    this.rider = new Actor(cast[1]);
    this.rt = new Actor(cast[2]);
    this.helmet = passengerHelmet(female);
    this.owner.bone('Head').add(this.helmet);
    this.rider.place(this.set.bike, 0, 0.155, 0.043, 0);
  }

  private view(x: number, y: number, z: number, fx: number, fy: number, fz: number, fov: number) {
    this.camera.position.set(x, y, z);
    this.camera.lookAt(fx, fy, fz);
    this.camera.fov = fov * Math.max(1, Math.min(1.35, 1.78 / this.camera.aspect));
    this.camera.updateProjectionMatrix();
  }

  private outside(t: number) {
    const { owner, rider, rt, set, helmet } = this;
    const x = -2.06 + 13 * clamp(1 - t / 4.9) ** 2 - 3.2 * Math.max(0, t - 7.05) ** 2;
    set.daylight(ease((t - 15) / 2.65), Math.max(-2, x));
    set.bike.visible = t < 9;
    rt.root.visible = t >= 36;
    owner.root.visible = t < 15 || t >= 18;
    if (t < 9) {
      set.ride(x);
      rider.pose(t);
      rider.ride(1, true);
      rider.root.position.y = 0.155 + 0.005 * Math.sin(t * 24);
      rider.bone('Head').rotation.y = -0.99 * ease((t - 4) / 0.85) * (1 - ease((t - 6.4) / 0.6));
    }
    const walk = walkProgress((t - 7.6) / 3.9);
    if (t < 6.12) {
      const fall = ease((t - 4.9) / 1.12),
        swing = Math.sin(fall * Math.PI);
      owner.pose(t);
      owner.place(set.bike, 1.235 * fall, 0.11 + 0.038 * swing - 0.02 * fall, -0.435 - 0.12 * fall, -1.4 * fall);
      owner.ride(1 - fall);
      owner.bone('LeftUpLeg').rotation.z += 0.32 * swing;
      owner.bone('RightLeg').rotation.x += 0.81 * swing;
      owner.bone('RightUpLeg').rotation.x -= 0.41 * swing;
      owner.bone('LeftLeg').rotation.x -= 0.34 * swing;
      owner.bone('Head').rotation.y = 0.025 - 0.33 * ease((t - 2.1) / 1.46);
      owner.bone('Head').rotation.x = -0.095 * ease((t - 1.58) / 1.73);
      owner.bone('Spine').rotation.x = 0.067 * (1 - fall);
    } else if (t < 15) {
      if (helmet.parent !== set.bike) {
        set.bike.add(helmet);
        helmet.position.set(0, 0.72, -0.552);
        helmet.rotation.y = -0.35;
      }
      const u = ease((t - 7.2) / 0.64);
      owner.pose(t, ease(walk / 0.07) * ease((1 - walk) / 0.07), 4.99 * walk);
      owner.place(
        set.street,
        -1.49 + 0.32 * walk,
        0.121 + 0.12 * ease((walk - 0.82) * 7),
        16.9 + 4.98 * walk,
        -2.63 * (1 - u),
      );
      owner.bone('Head').rotation.x = -0.11 - 0.08 * Math.sin(t * 4);
    } else if (t >= 35) {
      const u = walkProgress((t - 35) / 1.46),
        v = ease((t - 36) / 1.96);
      owner.pose(t, ease(9 * u * (1 - u)), 1.59 * u);
      owner.place(
        set.street,
        -1.16 - 0.33 * u,
        0.244 - 0.12 * ease((u - 0.62) / 0.32),
        21.86 - 1.56 * u,
        Math.PI - 0.93 * ease((t - 36.1) / 0.75),
      );
      if (t >= 36) {
        rt.pose(t, clamp(5 * v * (1 - v)));
        rt.place(set.street, 1.86 - 2.33 * v, 0.127, 18.85 + 0.27 * v, -1.3 + 0.59 * v);
        const wave = Math.sin(Math.PI * clamp((t - 37.25) / 1.64));
        rt.bone('RightArm').rotation.z = -1.32 * wave;
        rt.bone('RightForeArm').rotation.z = -(1.18 + 0.26 * Math.sin(13 * t)) * wave;
        rt.bone('Head').rotation.x = 0.078 * Math.sin(t * 5);
      }
    }
    this.streetCamera(t, x, walk);
  }

  // V2 shot list: wheels, side tracking, stop, dismount, farewells, porch, dawn and Pak RT.
  private streetCamera(t: number, x: number, walk: number) {
    if (t < 1.84) {
      const u = ease(t / 1.84);
      this.view(
        x - 1.437 - 0.78 * u,
        0.275 + 0.67 * u,
        13.97 - 0.7 * u,
        x - 0.47,
        0.48 + 0.87 * u,
        15.62,
        26 + 7 * u,
      );
    } else if (t < 3.81) {
      const u = (t - 1.84) / 1.97;
      this.view(
        x - 0.68 + 0.92 * u,
        1.43 + 0.23 * u,
        13.22 + 0.22 * u,
        x + 0.27 - 0.15 * u,
        1.542,
        15.72,
        25.7 + 1.6 * u,
      );
    } else if (t < 5.03) {
      const u = t - 3.81;
      this.view(x - 1.78 + 0.6 * u, 1.23 + 0.25 * u, 11.25 - 0.15 * u, x + 0.18, 1.103, 15.77, 33);
    } else if (t < 6.12) {
      const u = (t - 5.03) / 1.09;
      this.view(-0.14 + 0.27 * u, 0.33 + 0.11 * u, 15.49, -1.49, 0.49 - 0.12 * u, 15.84 + 0.91 * u, 30);
    } else if (t < 7.55) {
      const u = (t - 6.12) / 1.43;
      this.view(0.48 - 0.21 * u, 1.51, 14.42, -1.79, 1.28, 16.36, 30);
    } else if (t < 8.92) {
      const u = (t - 7.55) / 1.37;
      this.view(1.04 - 0.75 * u, 1.31 + 0.15 * u, 14.33 + 0.9 * u, -1.57, 1.34, 18.8 + walk, 35);
    } else if (t < 15) {
      const u = (t - 8.92) / 2.08;
      this.view(-2.66 + 0.87 * u, 1.48 + 0.17 * u, 15.41 + 1.17 * u, -1.33, 1.73, 21.9, 37);
    } else if (t < 18) {
      const u = (t - 15) / 3;
      this.view(
        -2.66 + 0.87 + 1.2 * u,
        1.65 + 1.31 * u,
        16.58 - 5.3 * u,
        -1.33,
        1.73 + 0.47 * u,
        21.9,
        37 - 6 * u,
      );
    } else if (t < 37) {
      this.view(0.66 - 0.5 * (t - 35), 1.55, 16.38, -1.35, 1.22, 20.86, 33);
    } else {
      const u = (t - 37) / 3;
      this.view(-3.63 + 0.38 * u, 1.6, 17.11, -1.04, 1.16, 19.93, 30);
    }
  }

  private inside(t: number) {
    const { owner, set } = this;
    const night = t < 15;
    set.indoors(night, 1 - ease((t - 13.37) / 0.73), t >= CUES.leave, t < CUES.wake);
    if (t < CUES.wake) {
      owner.pose(t);
      owner.bedside(set.room, t);
      const v = night ? clamp((t - 11) / 4) : 1 - clamp((t - 18) / 2.82);
      this.view(
        1.59 - 1.05 * v,
        1.5 + 1.09 * v,
        1.35 - 2.19 * v,
        -1.74 - 0.33 * v,
        0.883 + 0.006 * v,
        -1.15 - 0.21 * v,
        36 - 5 * v,
      );
    } else if (t < CUES.leave) {
      const u = walkProgress((t - 20.96) / 3.17);
      owner.pose(t, ease(12 * u * (1 - u)), 2.41 * u);
      owner.place(set.room, -1.26 + 2.4 * u, 0, -1.13 - 0.23 * u ** 3, 1.56 + 0.96 * u ** 3);
      owner.bone('Head').rotation.x = 0.51 * ease((u - 0.76) / 0.24);
      // Follow the gaze from the seated-height camera down to the book.
      const focus = ease((t - CUES.desk) / (CUES.letter - CUES.desk));
      this.view(
        0.1 + 0.26 * u + 1.42 * focus,
        2.72 - 0.81 * u + 0.54 * focus,
        3.76 - 1.86 * u - 3.1 * focus,
        -0.05 + 1.34 * u + 0.55 * focus,
        1.01 - 0.14 * focus,
        -1.06 - 0.18 * u - 0.88 * focus,
        42 - 6 * u - 4 * focus,
      );
    } else {
      const u = walkProgress((t - 32.01) / 3.31);
      owner.pose(t, ease(14 * u * (1 - u)), 3.54 * u);
      owner.place(
        set.room,
        1.14 - 1.14 * u,
        0,
        -1.36 + 3.35 * u,
        2.52 * (1 - ease((t - 31.72) / 0.52)) - 0.31 * ease((t - 32.07) / 0.29),
      );
      this.view(-2.59 + 0.67 * u, 2.03, -2.3 + 0.86 * u, 0.44, 0.98, 0.44 + u * 1.34, 47 - 8 * u);
    }
  }

  draw(renderer: T.WebGLRenderer, aspect: number, t: number, target: HTMLElement) {
    this.camera.aspect = aspect;
    const room = (t >= 11 && t < 15) || (t >= 18 && t < 35);
    this.owner.root.visible = true;
    this.helmet.visible = t < 9;
    if (room) this.inside(t);
    else this.outside(t);
    renderer.render(room ? this.set.room : this.set.street, this.camera);
    if (t === CUES.wake || t === CUES.leave) {
      const marker = t === CUES.wake ? this.marker.set(1.84, 1.12, -2.12) : this.marker.set(0, 1.61, 2.51);
      marker.project(this.camera);
      target.style.left = (1 + marker.x) * 50 + '%';
      target.style.top = (1 - marker.y) * 50 + '%';
    }
  }

  dispose() {
    this.helmet.removeFromParent();
    disposeObject3D(this.helmet);
    this.owner.dispose();
    this.rider.dispose();
    this.rt.dispose();
    this.set.dispose();
  }
}
