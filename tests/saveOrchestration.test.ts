import test from 'node:test';
import assert from 'node:assert/strict';
import { createSaveOrchestrator, type SaveOrchestrationHost } from '../src/game/save/saveOrchestration.ts';

function makeHost(overrides: Partial<SaveOrchestrationHost> = {}): {
  host: SaveOrchestrationHost;
  writes: () => number;
  note: () => string;
} {
  let writes = 0;
  let note = '';
  const host: SaveOrchestrationHost = {
    testMode: false,
    elPauseSaveNote: null,
    isPlayerBusy: false,
    backup: () => {},
    writeNow: () => {
      writes += 1;
      return { ok: true };
    },
    cancelPending: () => {},
    onSaved: () => {
      note = 'saved';
    },
    ...overrides,
  };
  return { host, writes: () => writes, note: () => note };
}

test('save() menulis setelah debounce dan melaporkan jam simpan', async () => {
  const { host, writes, note } = makeHost();
  const orchestrator = createSaveOrchestrator(host);
  orchestrator.save();
  assert.equal(writes(), 0);
  await new Promise((resolve) => setTimeout(resolve, 260));
  assert.equal(writes(), 1);
  assert.equal(note(), 'saved');
});

test('tulis save ditunda selama pemain menekan gerak', async () => {
  const { host, writes } = makeHost({ isPlayerBusy: true });
  const orchestrator = createSaveOrchestrator(host);
  orchestrator.save();
  await new Promise((resolve) => setTimeout(resolve, 260));
  assert.equal(writes(), 0, 'belum boleh menulis saat pemain masih bergerak');
});

test('flushSaveNow() tetap menulis segera walau pemain bergerak', () => {
  const { host, writes } = makeHost({ isPlayerBusy: true });
  const orchestrator = createSaveOrchestrator(host);
  orchestrator.flushSaveNow();
  assert.equal(writes(), 1, 'lifecycle (pagehide/background) harus selalu menulis');
});

test('tulis save ditunda selama ganti hari berjalan, lalu ditulis setelah selesai', async () => {
  let advancing = true;
  const { host, writes } = makeHost({ isDayAdvancing: () => advancing });
  const orchestrator = createSaveOrchestrator(host);
  orchestrator.save();
  await new Promise((resolve) => setTimeout(resolve, 260));
  assert.equal(writes(), 0, 'state setengah jadi saat ganti hari belum boleh disimpan');
  advancing = false;
  await new Promise((resolve) => setTimeout(resolve, 600));
  assert.equal(writes(), 1, 'setelah ganti hari selesai save langsung ditulis');
});

test('flushSaveNow() tetap menulis saat ganti hari berjalan (pagehide/background)', () => {
  const { host, writes } = makeHost({ isDayAdvancing: () => true });
  const orchestrator = createSaveOrchestrator(host);
  orchestrator.flushSaveNow();
  assert.equal(writes(), 1);
});

test('Mode Tes tidak pernah menulis save asli', () => {
  const { host, writes } = makeHost({ testMode: true });
  const orchestrator = createSaveOrchestrator(host);
  orchestrator.flushSaveNow();
  assert.equal(writes(), 0);
});
