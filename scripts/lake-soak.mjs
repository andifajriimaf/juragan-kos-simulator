// npm run test:e2e -- --lake-soak
// Add --quick for 5 returns + simulated cache expiry instead of the 30-minute run.
// Chromium simulation only. A conditional breakpoint exposes the instance in
// this test tab without shipping debug globals or editing the production bundle.
import assert from 'node:assert/strict';
import { SOAK_HEAP_GROWTH_WARN_MB, SOAK_GPU_GROWTH_WARN } from '../src/game/core/soakAudit.ts';
import { readFileSync, readdirSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

async function boot(cdp, baseUrl) {
  const file = readdirSync('dist/assets').find(name => /^main-.*\.js$/.test(name));
  const code = readFileSync('dist/assets/' + file, 'utf8');
  const marker = 'this.elStartOverlay.dataset.ready';
  assert.ok(code.includes(marker), 'Title initialization marker missing');
  const prefix = code.slice(0, code.indexOf(marker)).split('\n');
  await cdp.send('Network.setUserAgentOverride', {
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Redmi Pad SE) AppleWebKit/537.36 Chrome/132.0.0.0 Safari/537.36',
  });
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1152, height: 720, deviceScaleFactor: 1.67, mobile: true,
    screenOrientation: { type: 'landscapePrimary', angle: 90 },
  });
  await cdp.send('Debugger.enable');
  await cdp.send('Debugger.setBreakpointByUrl', {
    url: baseUrl + '/assets/' + file, lineNumber: prefix.length - 1, columnNumber: prefix.at(-1).length,
    condition: '(window.qaLake=this,false)',
  });
  await cdp.navigate(baseUrl + '/?seed=42');
  await cdp.waitFor('!!window.qaLake', 'title ready', 90000);
  await cdp.send('Debugger.disable');
  // Unlike Runtime.evaluate, a trusted touch unlocks mobile audio. With a
  // suspended audio clock, every transition can queue nodes that never finish.
  await cdp.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x:2,y:2}]});
  await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
  await cdp.eval(`(async () => {
    const g = qaLake;
    g.state.testMode = true;
    await g.finishWorldBoot(() => {});
    g.world.setGameStarted(true);
    g.world.syncState(g.state);
    document.querySelector('#start-overlay').classList.add('hidden');
    g.started = true;
    g.timeSpeed = 0;
    g.state.weather = 'sunny';
    g.state.timeOfDay = 12;
    g.applyGraphicsPreset('standar', false, false);
    g.controls.setEnabled(true);
    g.animate();
  })()`);
}

async function switchTo(cdp, zone) {
  await cdp.eval(`qaLake.transitionToZone('${zone}')`);
  await cdp.waitFor(`qaLake.activeZone === '${zone}' && !qaLake.zoneTransitioning`, zone, 90000);
}

async function snapshot(cdp, label, gc = false) {
  if (gc) await cdp.send('HeapProfiler.collectGarbage');
  const {usedSize, backingStorageSize} = await cdp.send('Runtime.getHeapUsage');
  const data = await cdp.eval(`(() => {
    const g = qaLake, r = g.renderer;
    return { zone:g.activeZone, ...r.info.memory, programs:r.info.programs.length,
      frames:r.info.render.frame, gl:r.getContext().getError(), preset:g.graphicsPreset,
      ratio:r.getPixelRatio(), shadow:r.shadowMap.enabled, weather:g.state.weather,
      hour:g.state.timeOfDay, paused:g.recoveryPaused || g.modalOpen || g.contextLost || g.isBackgrounded };
  })()`);
  console.log(JSON.stringify({label, usedSize, backingStorageSize, ...data}));
  assert.equal(data.gl, 0);
  assert.equal(data.preset, 'standar');
  assert.equal(data.ratio, 1.25);
  assert.ok(data.shadow && !data.paused);
  return { ...data, usedSize };
}

async function soak(cdp, started, quick) {
  const cycles = quick ? 5 : 50;
  let baseline;
  for (let i = 1; i <= cycles; i++) {
    await switchTo(cdp, 'kos');
    await switchTo(cdp, 'left_lot');
    const sample = await snapshot(cdp, 'return-' + i, true);
    // Compare the same view at noon after warmup. Do not mix in other maps,
    // weather variants, or restoration of a new WebGL context.
    if (i === 3) baseline = sample;
    if (i === cycles) {
      const growth = (sample.usedSize - baseline.usedSize) / 1048576;
      console.log('Post-GC growth since return 3 (MiB)', growth);
      assert.ok(growth <= SOAK_HEAP_GROWTH_WARN_MB, 'Excessive retained heap after map switches');
      for (const key of ['geometries', 'textures']) {
        assert.ok(sample[key] - baseline[key] <= SOAK_GPU_GROWTH_WARN, 'Excessive growth in ' + key);
      }
    }
  }
  await switchTo(cdp, 'kos');
  const cached = await snapshot(cdp, 'cached', true);
  if (quick) await cdp.eval("qaLake.sideZoneDisposer.touch('left_lot', Date.now()-300000);qaLake.maybeDisposeIdleSideZones(5)");
  // Leave the map inactive for the actual mobile TTL, including the idle gate.
  await cdp.waitFor('qaLake.leftLotZone === null', 'lake release', 300000, 2000);
  const released = await snapshot(cdp, 'released', true);
  assert.ok(released.geometries < cached.geometries && released.textures < cached.textures,
    'Expired lake did not release renderer resources');
  await switchTo(cdp, 'left_lot');
  await snapshot(cdp, 'rebuilt', true);
  await profileFrames(cdp);
  if (quick) return;
  await cdp.eval('qaLake.controls.playerPos.set(8,0,-8);qaLake.controls.isoYaw=0;void 0');
  const conditions = [[12,'sunny'],[21,'sunny'],[12,'rain'],[21,'rain'],[16,'cloudy']];
  const until = Math.max(started + 1800000, Date.now() + 150000);
  let i = 0;
  let lastFrame = -1;
  while (Date.now() < until) {
    const [hour, weather] = conditions[i++ % conditions.length];
    await cdp.eval(`qaLake.state.timeOfDay=${hour};qaLake.state.weather='${weather}';qaLake.controls.isoYaw+=Math.PI/4`);
    await delay(30000);
    const sample = await snapshot(cdp, 'weather-' + i, i % conditions.length === 0);
    assert.equal(sample.zone, 'left_lot');
    assert.ok(sample.frames > lastFrame, 'Drawing stalled during weather changes');
    lastFrame = sample.frames;
  }
  console.log('session seconds', (Date.now()-started)/1000);
}

async function recovery(cdp) {
  await cdp.eval("window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))");
  await cdp.waitFor('qaLake.isBackgrounded', 'background');
  await delay(1000);
  await cdp.eval("window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))");
  await cdp.waitFor('!qaLake.isBackgrounded', 'resume');
  await snapshot(cdp, 'resumed');
  await cdp.eval("window.loss=qaLake.renderer.getContext().getExtension('WEBGL_lose_context');loss.loseContext()");
  await cdp.waitFor('qaLake.contextLost','context lost',20000);
  await delay(1500);
  await cdp.eval('loss.restoreContext()');
  await cdp.waitFor('!qaLake.contextLost && !qaLake.recoveryPaused','context recovery',60000);
  const before = await snapshot(cdp, 'restored');
  await cdp.waitFor('qaLake.renderer.info.render.frame > ' + before.frames, 'resume drawing',30000);
  await snapshot(cdp, 'rendering');
}

export async function lakeSoak(cdp, baseUrl) {
  await boot(cdp, baseUrl);
  await switchTo(cdp, 'left_lot');
  await snapshot(cdp,'first',true);
  await soak(cdp, Date.now(), process.argv.includes('--quick'));
  await recovery(cdp);
}

// Capture only a short natural-GC window. Keep explicit collections for heap
// checkpoints outside it, and retain trace metadata only for frames and GC.
async function profileFrames(cdp) {
  const frames = [];
  const collections = [];
  let rendererThread;
  const done = new Promise(resolve => cdp.on('Tracing.tracingComplete', resolve));
  cdp.on('Tracing.dataCollected', ({value}) => {
    for (const {name, ts, dur, pid, tid, ph} of value) {
      if (name === 'lake-draw' && ph !== 'E') {
        rendererThread = [pid, tid];
        frames.push(ts);
      } else if ((name === 'MajorGC' || name === 'MinorGC') && dur > 0) {
        collections.push({ts, dur, pid, tid});
      }
    }
  });
  await cdp.send('Tracing.start', {
    categories:'devtools.timeline,blink.user_timing,v8', transferMode:'ReportEvents',
  });
  try {
    await cdp.eval(`(() => {
      const g = qaLake;
      g.controls.playerPos.set(8,0,-8);
      window.originalLakeRender = g.renderScene;
      g.renderScene = function() {
        performance.mark('lake-draw');
        performance.clearMarks('lake-draw');
        return originalLakeRender.call(this);
      };
    })()`);
    for (const [hour,weather] of [[12,'sunny'],[21,'sunny'],[12,'rain']]) {
      await cdp.eval(`qaLake.state.timeOfDay=${hour};qaLake.state.weather='${weather}';qaLake.controls.isoYaw+=Math.PI/2`);
      await delay(15000);
    }
  } finally {
    await cdp.eval('qaLake.renderScene=window.originalLakeRender;delete window.originalLakeRender');
    await cdp.send('Tracing.end');
    await done;
  }
  assert.ok(frames.length > 2, 'Missing frame trace');
  const [pid, tid] = rendererThread;
  frames.sort((a,b) => a-b);
  const pauses = collections.filter(e => e.pid === pid && e.tid === tid && e.ts >= frames[0] && e.ts < frames.at(-1));
  const timings = frames.slice(1).map((end, i) => ({
    ms:(end-frames[i])/1000,
    gc:pauses.some(e => e.ts < end && e.ts+e.dur > frames[i]),
  })).sort((a,b) => a.ms-b.ms);
  const percentile = q => timings[Math.ceil(timings.length*q)-1].ms;
  console.log(JSON.stringify({
    label:'naturalGC', samples:timings.length, p50:percentile(.5), p95:percentile(.95), p99:percentile(.99),
    over33:timings.filter(t=>t.ms>33).length, over50:timings.filter(t=>t.ms>50).length,
    over50WithGC:timings.filter(t=>t.ms>50 && t.gc).length,
    events:pauses.length, maxPauseMs:Math.max(0,...pauses.map(e=>e.dur/1000)),
  }));
}
