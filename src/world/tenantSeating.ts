import type { Group } from 'three';
import type { AnimatedFbxCharacter } from './characters/types';
import type { YardSeat } from './tenantRoam';

type Tenant = Pick<AnimatedFbxCharacter, 'group' | 'setSitting' | 'seatContactY'>;
export type TenantBeds = { kasur: Group; kasur_mewah: Group };

// CozyTenantKit duvet centre + half thickness. Sit just inside the long edge
// so the shortest tenant's knees still clear the wooden frame.
export function seatOnBed(rig: Tenant, beds: TenantBeds, premium: boolean) {
  const bed = premium ? beds.kasur_mewah : beds.kasur;
  const yaw = bed.rotation.y;
  const edge = (premium ? 1.62 : 1.45) / 2 - 0.135;
  const top = (premium ? 0.667 : 0.537) + 0.055;
  rig.group.position.set(
    bed.position.x + Math.cos(yaw) * edge,
    bed.position.y + top - (rig.seatContactY ?? 0.38),
    bed.position.z - Math.sin(yaw) * edge
  );
  rig.group.rotation.set(0, yaw + Math.PI / 2, 0);
  rig.setSitting(true);
}

export function seatOnBench(rig: Tenant, seat: YardSeat, pond: boolean) {
  const top = pond ? 0.48 : 0.4725;
  rig.group.position.set(seat[0], top - (rig.seatContactY ?? 0.38), seat[1]);
  rig.group.rotation.set(0, seat[2], 0);
  rig.setSitting(true);
}
