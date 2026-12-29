import test from 'node:test';
import assert from 'node:assert/strict';

// Kontrak minimal untuk runner Node (.mjs) tanpa menambah dependensi tipe Node.
interface Client {
  pending: ReadonlyMap<number, unknown>;
  eval(expression: string): Promise<unknown>;
  send(method: string): Promise<unknown>;
  navigate(url: string): Promise<void>;
  waitFor(expression: string, label: string, timeout: number): Promise<void>;
  close(): void;
}
const { CdpClient, runSmokeStages }: {
  CdpClient: new (socket: Socket) => Client;
  runSmokeStages(run: (stage: string) => Promise<void>, parallel: boolean): Promise<void>;
} = await import(new URL('../scripts/smoke-e2e.mjs', import.meta.url).href);

async function expectFailure(operation: Promise<unknown>, pattern: RegExp) {
  const [result] = await Promise.allSettled([operation]);
  if (result.status === 'fulfilled') assert.fail('Operasi seharusnya gagal');
  assert.match(String(result.reason), pattern);
}

class Socket extends EventTarget {
  sent: number[] = [];
  send(payload: string) {
    this.sent.push(JSON.parse(payload).id);
  }
  reply(id: number, value: boolean) {
    const data = JSON.stringify({ id, result: { result: { value } } });
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
  close() { this.dispatchEvent(new Event('close')); }
}

test('E2E lokal menutup sesi HP sebelum mulai gameplay', async () => {
  const log: string[] = [];
  await runSmokeStages(async (stage: string) => {
    log.push(stage);
    await Promise.resolve();
    log.push('tutup ' + stage);
  }, false);
  assert.deepEqual(log, ['HP', 'tutup HP', 'gameplay', 'tutup gameplay']);
});

test('Actions menunggu kedua sesi dan melaporkan kegagalan keduanya', async () => {
  const started: string[] = [];
  const run = runSmokeStages(async (stage: string) => {
    started.push(stage);
    await Promise.resolve();
    throw new Error(stage + ' gagal');
  }, true);
  assert.deepEqual(started, ['HP', 'gameplay']);
  await expectFailure(run, /HP gagal\ngameplay gagal/);
});

test('Deadline fixture juga berlaku untuk evaluasi CDP yang tidak menjawab', async () => {
  const socket = new Socket();
  const client = new CdpClient(socket);
  await expectFailure(client.waitFor('true', 'fixture HP', 25), /Timeout .*fixture HP/);
  assert.equal(client.pending.size, 0);
  const next = client.eval('true');
  socket.reply(socket.sent[0], false);
  socket.reply(socket.sent[1], true);
  assert.equal(await next, true);
  client.close();
});

test('Putus koneksi menolak seluruh perintah CDP tanpa menunggu timeout', async () => {
  const socket = new Socket();
  const client = new CdpClient(socket);
  const a = client.eval('true');
  const b = client.send('Page.enable');
  socket.close();
  await expectFailure(a, /Runtime.evaluate.*ditutup/);
  await expectFailure(b, /Page.enable.*ditutup/);
  await expectFailure(client.eval('true'), /ditutup/);
  assert.equal(client.pending.size, 0);
});

test('Kesalahan navigasi dilaporkan sebelum menunggu modul fixture', async () => {
  const socket = new Socket();
  const client = new CdpClient(socket);
  const navigation = client.navigate('http://127.0.0.1/phone-test.html');
  const data = JSON.stringify({ id: socket.sent[0], result: { errorText: 'net::ERR_FAILED' } });
  socket.dispatchEvent(new MessageEvent('message', { data }));
  await expectFailure(navigation, /phone-test.html.*ERR_FAILED/);
  client.close();
});
