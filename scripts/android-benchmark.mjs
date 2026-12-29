// Gunakan perangkat yang dipilih adb (-s via ANDROID_SERIAL). Jangan pakai tab pengguna.
import { execFileSync } from 'node:child_process';
import { benchmark } from './phase2-benchmark.mjs';
import { parseAndroidBattery } from './performance-validation.ts';

const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8' }).trim();

export async function runAndroid(connect) {
  if (adb('get-state') !== 'device') throw Error('Android belum siap untuk adb');
  const model = adb('shell', 'getprop', 'ro.product.model');
  if (adb('shell', 'getprop', 'ro.kernel.qemu') === '1') throw Error('Gunakan HP fisik');
  console.log('Android:', model);
  const readBattery = () => {
    try { return parseAndroidBattery(adb('shell', 'dumpsys', 'battery')); }
    catch { return null; }
  };
  const port = adb('forward', 'tcp:0', 'localabstract:chrome_devtools_remote');
  const base = 'http://127.0.0.1:' + port;
  let tab, cdp, reverse;
  try {
    const response = await fetch(base + '/json/new?about:blank', { method: 'PUT' });
    if (!response.ok) throw Error('Buka Chrome Android terlebih dahulu');
    tab = await response.json();
    cdp = await connect(port, tab.id);
    const errors = [];
    cdp.on('Runtime.exceptionThrown', e => errors.push(e.exceptionDetails.text));
    cdp.on('Runtime.consoleAPICalled', e => {
      if (e.type === 'error') errors.push(e.args.map(a => a.value ?? a.description).join(' '));
    });
    for (const method of ['Page.enable', 'Runtime.enable', 'Page.bringToFront']) await cdp.send(method);
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: 'if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {});',
    });
    await benchmark(cdp, serverPort => {
      reverse = adb('reverse', 'tcp:0', 'tcp:' + serverPort);
      if (!/^\d+$/.test(reverse)) throw Error('Port adb reverse tidak tersedia');
      return reverse;
    }, { model, readBattery });
    if (errors.length) throw Error(errors.join('\n'));
  } finally {
    cdp?.close();
    if (tab?.id) await fetch(base + '/json/close/' + tab.id).catch(() => {});
    try {
      if (reverse) adb('reverse', '--remove', 'tcp:' + reverse);
    } finally {
      adb('forward', '--remove', 'tcp:' + port);
    }
  }
}
