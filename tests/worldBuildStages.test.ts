import { it } from 'node:test';
import assert from 'node:assert/strict';
import { buildWorldStages } from '../src/world/worldBuildStages.ts';

it('pembangunan bertahap memberi kesempatan menggambar sebelum tiap tahap sesuai urutan', async () => {
  const events: string[] = [];
  const stages = ['lingkungan', 'bangunan', 'halaman'].map(label => () => { events.push(label); });
  await buildWorldStages(stages, async () => { events.push('frame'); });
  assert.deepEqual(events, ['frame', 'lingkungan', 'frame', 'bangunan', 'frame', 'halaman']);
});

it('desktop menjalankan tahap tanpa menunggu frame', async () => {
  let completed = 0;
  const done = buildWorldStages([() => completed++, () => completed++], undefined);
  assert.equal(completed, 2);
  await done;
});

it('kegagalan tahap menghentikan pembangunan sebelum tahap berikutnya', async () => {
  let continued = false;
  const result = await buildWorldStages([
    () => { throw new Error('gagal'); },
    () => { continued = true; },
  ], async () => {}).then(() => "berhasil", (error: Error) => error.message);
  assert.equal(result, "gagal");
  assert.equal(continued, false);
});
