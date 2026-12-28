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

test('preview title tanpa run terkonfirmasi tidak membuat autosave saat lifecycle atau debounce', async () => {
  let confirmed = false;
  let backups = 0;
  const { host, writes } = makeHost({ canPersist: () => confirmed, backup: () => { backups++; } });
  const orchestrator = createSaveOrchestrator(host);
  orchestrator.flushSaveNow();
  orchestrator.save();
  await new Promise(resolve => setTimeout(resolve, 260));
  assert.equal(writes(), 0);
  assert.equal(backups, 0);
  // Setelah karakter disetujui atau save lama dimuat, lifecycle tetap menulis.
  confirmed = true;
  orchestrator.flushSaveNow();
  assert.equal(writes(), 1);
  assert.equal(backups, 1);
});

test('flush tertunda dibatalkan jika run tidak lagi boleh disimpan', async () => {
  let confirmed = true;
  const { host, writes } = makeHost({ canPersist: () => confirmed });
  const orchestrator = createSaveOrchestrator(host);
  orchestrator.save();
  confirmed = false;
  await new Promise(resolve => setTimeout(resolve, 260));
  assert.equal(writes(), 0);
});

test('dispose membatalkan debounce dan retry, tidak menulis ulang sesudah game dibuang', async () => {
  let cancels = 0;
  const { host, writes } = makeHost({ cancelPending: () => { cancels++; } });
  const orchestrator = createSaveOrchestrator(host);
  orchestrator.save();
  orchestrator.dispose();
  orchestrator.save();
  orchestrator.flushSaveNow();
  await new Promise(resolve => setTimeout(resolve, 260));
  assert.equal(writes(), 0);
  assert.ok(cancels >= 1);
});

test('flush sinkron mengembalikan hasil aktual untuk penyimpanan slot manual', () => {
  const { host } = makeHost({ writeNow: () => ({ ok: false, reason: 'unavailable' }) });
  const orchestrator = createSaveOrchestrator(host);
  assert.equal(orchestrator.flushSaveNow(), false);
  const success = createSaveOrchestrator(makeHost().host);
  assert.equal(success.flushSaveNow(), true);
});

test('continuous actions cannot keep postponing the same pending save', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 100 });
  const { host, writes } = makeHost();
  const orchestrator = createSaveOrchestrator(host);
  try {
    orchestrator.save();
    for (let i = 0; i < 39; i++) {
      t.mock.timers.tick(100);
      orchestrator.save();
    }
    assert.equal(writes(), 0);
    t.mock.timers.tick(100);
    assert.equal(writes(), 1);
  } finally {
    orchestrator.dispose();
    t.mock.timers.reset();
  }
});
