import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { seatOnBed, seatOnBench } from '../src/world/tenantSeating.ts';
import { getYardBenchSeats } from '../src/world/tenantRoam.ts';

function tenant(seatContactY: number) {
  return {
    group: new Group(), seatContactY, sitting: false,
    setSitting(value: boolean) { this.sitting = value; },
  };
}

test('penghuni mengikuti sisi dan permukaan kasur yang dipindah atau diputar', () => {
  const beds = { kasur: new Group(), kasur_mewah: new Group() };
  beds.kasur.position.set(-1.07, 0.16, -7.1);
  beds.kasur_mewah.position.set(2, 3.44, -8.27);
  for (const premium of [false, true]) {
    const bed = premium ? beds.kasur_mewah : beds.kasur;
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      bed.rotation.y = yaw;
      for (const height of [0.339, 0.376, 0.393]) {
        const rig = tenant(height);
        seatOnBed(rig, beds, premium);
        const local = bed.worldToLocal(rig.group.position.clone());
        assert.ok(rig.sitting);
        assert.ok(Math.abs(local.y + height - (premium ? 0.722 : 0.592)) < 1e-6);
        assert.ok(Math.abs(local.x - (premium ? 0.675 : 0.59)) < 1e-6);
        assert.ok(Math.abs(local.z) < 1e-6);
        assert.equal(rig.group.rotation.y, yaw + Math.PI / 2);
      }
    }
  }
});

test('bangku taman dan kolam mengikuti tinggi bilah dan arah kursi tanpa pergeseran', () => {
  const rig = tenant(0.376);
  for (const pond of [false, true]) {
    for (const seat of getYardBenchSeats(pond)) {
      seatOnBench(rig, seat, pond);
      seatOnBench(rig, seat, pond);
      const { position, rotation } = rig.group;
      assert.deepEqual([position.x, position.z, rotation.y], seat);
      assert.ok(Math.abs(position.y + rig.seatContactY - (pond ? 0.48 : 0.4725)) < 1e-6);
    }
  }
});
