import type { Group } from 'three';
import {
  quaterniusChars,
  type AnimatedFbxCharacter,
  type QuaterniusCharOptions,
} from './QuaterniusCharacterLoader';

export const rtPortrait: QuaterniusCharOptions = {
  gender: 'male',
  outfitStyle: 'batik',
  accessory: 'peci',
  skinColor: 0xd9a074,
  hairColor: 0x334155,
  shirtColor: 0x7c2d12,
  pantsColor: 0x1e293b,
  bodyBuild: 62,
  heightRatio: 52,
  isPakRw: true,
};

export class OwnerGuest {
  private generation = 0;
  private rig?: AnimatedFbxCharacter;

  show(room: Group, portrait: QuaterniusCharOptions=rtPortrait) {
    this.hide();
    const generation = this.generation;
    void quaterniusChars
      .createAsync({ ...portrait })
      .then((rig) => {
        if (generation !== this.generation) {
          rig.dispose?.();
          return;
        }
        this.rig = rig;
        rig.group.position.set(0.14, 0.01, 2.18);
        rig.group.rotation.y = Math.PI;
        rig.setWalking(false);
        room.add(rig.group);
      })
      .catch(() => {
        /* Dialog tetap tersedia bila model belum termuat. */
      });
  }
  update(dt: number) {
    this.rig?.update(dt);
  }
  hide() {
    this.generation++;
    this.rig?.group.removeFromParent();
    this.rig?.dispose?.();
    this.rig = undefined;
  }
}
