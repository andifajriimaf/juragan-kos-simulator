import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { computeAtmosphereColors } from '../src/world/atmosphereColors.ts';
import { shouldRebuildEnvMap } from '../src/world/proceduralEnvMap.ts';
import { WeatherSkySystem, type WeatherSkyHost } from '../src/world/weatherSkySystem.ts';
import {
  disposeRoomSurfaceTextures,
  getRoomSurfaceBumpTexture,
  getRoomSurfaceRoughnessTexture,
  getRoomSurfaceTexture,
} from '../src/world/roomSurfaceTextures.ts';
import {
  disposePatternTextures,
  getPatternNormalTexture,
  getPatternRoughnessTexture,
} from '../src/world/textureNormals.ts';
import { makeAsphaltRoughnessTexture } from '../src/world/stylized.ts';

function withMockCanvas(fn: () => void): void {
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const makeCtx = () =>
    new Proxy(Object.create(null) as object, {
      get: (target, property) => {
        if (property === 'createLinearGradient') {
          return () => ({ addColorStop: () => undefined });
        }
        if (property === 'getImageData') {
          return (_x: number, _y: number, w: number, h: number) => ({
            data: new Uint8ClampedArray(w * h * 4).fill(180),
          });
        }
        if (property === 'createImageData') {
          return (w: number, h: number) => ({
            data: new Uint8ClampedArray(w * h * 4),
          });
        }
        return Reflect.get(target, property) ?? (() => undefined);
      },
    }) as unknown as CanvasRenderingContext2D;

  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => ({ width: 64, height: 64, getContext: () => makeCtx() }),
    },
  });

  try {
    fn();
  } finally {
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
}

test('computeAtmosphereColors membedakan pagi, siang, golden hour, malam, & hujan', () => {
  const morning = computeAtmosphereColors('morning', 0.2, 1.8, false, 0.8);
  const day = computeAtmosphereColors('day', 0.5, 2.42, false, 0);
  const golden = computeAtmosphereColors('evening', 0.85, 1.2, false, 0);
  const night = computeAtmosphereColors('night', 1, 0.18, false, 0);
  const rain = computeAtmosphereColors('day', 0.5, 1.65, true, 0);

  // Siang lebih cerah pantulannya daripada malam
  assert.ok(day.envIntensity > night.envIntensity * 3);
  assert.ok(day.envIntensity <= 0.65);
  assert.ok(night.envIntensity >= 0.1 && night.envIntensity <= 0.2);

  // Golden hour punya pendar hangat & mempertahankan pantulan cukup tinggi
  assert.ok(golden.warmBounceStrength > day.warmBounceStrength);
  assert.ok(golden.envIntensity >= 0.42);
  assert.notEqual(golden.hemiSkyHex, day.hemiSkyHex);
  assert.notEqual(golden.fillColorHex, day.fillColorHex);

  // Malam punya pendar lampu hangat tertinggi dan tanah lebih gelap dari siang
  assert.ok(night.warmBounceStrength > golden.warmBounceStrength);
  const dayGroundR = (day.hemiGroundHex >> 16) & 0xff;
  const nightGroundR = (night.hemiGroundHex >> 16) & 0xff;
  assert.ok(nightGroundR < dayGroundR * 0.5);

  // Pagi berkabut & hujan valid tanpa NaN
  assert.ok(Number.isFinite(morning.envIntensity));
  assert.ok(rain.envIntensity > 0.3 && rain.envIntensity <= 0.56);
});

test('WeatherSkySystem menyelaraskan warna hemiLight, fillLight, & ground PMREM mengikuti jam', () => {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x9bd6f2, 28, 78);
  const host = {
    scene,
    skyDomeMat: {
      uniforms: {
        topColor: { value: new THREE.Color(0x3a8fd8) },
        horizonColor: { value: new THREE.Color(0xffe9cf) },
        sunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52) },
        sunStrength: { value: 1 },
        lightningDir: { value: new THREE.Vector3(0, 1, 0) },
        lightningPower: { value: 0 },
      },
    },
    sunLight: new THREE.DirectionalLight(),
    hemiLight: new THREE.HemisphereLight(),
    ambientLight: new THREE.AmbientLight(),
    fillLight: new THREE.DirectionalLight(),
    porchLights: [],
    streetLight: new THREE.PointLight(),
    nightLampHalos: { set: () => {} },
    cozyWindowMats: [],
    porchBulbMats: [],
    roofEdgeLights: null,
    gardenLamps: null,
    markShadowDirty: () => {},
  } as unknown as WeatherSkyHost;

  const sys = new WeatherSkySystem();
  sys.updateDayNightLighting(host, 12, false, 'sunny');
  const dayHemiSky = host.hemiLight.color.getHex();
  const dayHemiGround = host.hemiLight.groundColor.getHex();

  sys.updateDayNightLighting(host, 17.5, false, 'sunny');
  const eveHemiSky = host.hemiLight.color.getHex();
  assert.notEqual(eveHemiSky, dayHemiSky);
  assert.ok(sys.warmBounceStrength > 0);

  sys.updateDayNightLighting(host, 23, false, 'sunny');
  const nightHemiGround = host.hemiLight.groundColor.getHex();
  assert.notEqual(nightHemiGround, dayHemiGround);
  assert.equal(sys.currentGroundColor.getHex(), nightHemiGround);
  assert.ok(sys.warmBounceStrength >= 0.8);
});

test('shouldRebuildEnvMap hanya memicu rebuild saat langit, tanah, matahari, atau pendar lampu berubah jauh', () => {
  assert.equal(
    shouldRebuildEnvMap(0.3, 0.5, 0.8, 0.31, 0.51, 0.8, 0.9, 0.8, 0.7, 0.9, 0.8, 0.71, 0.05, 1.0, 1.0),
    false
  );
  assert.equal(
    shouldRebuildEnvMap(0.3, 0.5, 0.8, 0.1, 0.2, 0.4, 0.9, 0.8, 0.7, 0.9, 0.8, 0.7, 0.05, 1.0, 1.0),
    true
  );
  assert.equal(
    shouldRebuildEnvMap(0.3, 0.5, 0.8, 0.3, 0.5, 0.8, 0.9, 0.8, 0.7, 0.9, 0.8, 0.7, 0.05, 1.0, 0.05),
    true
  );
  // Transisi senja -> malam (warna langit & sunStrength tetap, tapi ground & warmBounce berubah)
  assert.equal(
    shouldRebuildEnvMap(
      0.04, 0.07, 0.17, 0.04, 0.07, 0.17,
      0.12, 0.18, 0.31, 0.12, 0.18, 0.31,
      0.02, 0.05, 0.05,
      0.66, 0.45, 0.3, 0.12, 0.17, 0.26,
      0.55, 0.55
    ),
    true
  );
  assert.equal(
    shouldRebuildEnvMap(
      0.04, 0.07, 0.17, 0.04, 0.07, 0.17,
      0.12, 0.18, 0.31, 0.12, 0.18, 0.31,
      0.02, 0.05, 0.05,
      0.12, 0.17, 0.26, 0.12, 0.17, 0.26,
      0.55, 0.85
    ),
    true
  );
});

test('roomSurfaceTextures menyediakan diffuse, bumpMap, & roughnessMap yang di-cache & bisa di-dispose', () => {
  withMockCanvas(() => {
    disposeRoomSurfaceTextures();
    for (const kind of ['bathTile', 'woodPlank', 'plaster'] as const) {
      const diff1 = getRoomSurfaceTexture(kind);
      const diff2 = getRoomSurfaceTexture(kind);
      assert.equal(diff1, diff2);
      assert.equal(diff1.colorSpace, THREE.SRGBColorSpace);
      assert.equal(diff1.userData.shared, true);
      assert.equal(diff1.userData.relief, true);

      const bump1 = getRoomSurfaceBumpTexture(kind);
      const bump2 = getRoomSurfaceBumpTexture(kind);
      assert.equal(bump1, bump2);
      assert.equal(bump1.colorSpace, THREE.NoColorSpace);
      assert.equal(bump1.userData.shared, true);

      const rough1 = getRoomSurfaceRoughnessTexture(kind);
      const rough2 = getRoomSurfaceRoughnessTexture(kind);
      assert.equal(rough1, rough2);
      assert.equal(rough1.colorSpace, THREE.NoColorSpace);
      assert.equal(rough1.userData.shared, true);
    }
    const prevPlaster = getRoomSurfaceBumpTexture('plaster');
    disposeRoomSurfaceTextures();
    const nextPlaster = getRoomSurfaceBumpTexture('plaster');
    assert.notEqual(prevPlaster, nextPlaster);
    disposeRoomSurfaceTextures();
  });
});

test('getPatternNormalTexture & getPatternRoughnessTexture di-cache per tekstur sumber & linier', () => {
  withMockCanvas(() => {
    disposePatternTextures();
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = 64;
    srcCanvas.height = 64;
    const srcTex = new THREE.CanvasTexture(srcCanvas);

    const n1 = getPatternNormalTexture(srcTex, false);
    const n2 = getPatternNormalTexture(srcTex, false);
    assert.ok(n1);
    assert.equal(n1, n2);
    assert.equal(n1.colorSpace, THREE.NoColorSpace);
    assert.equal(n1.userData.shared, true);

    const r1 = getPatternRoughnessTexture(srcTex, false);
    const r2 = getPatternRoughnessTexture(srcTex, false);
    assert.ok(r1);
    assert.equal(r1, r2);
    assert.equal(r1.colorSpace, THREE.NoColorSpace);
    assert.equal(r1.userData.shared, true);

    disposePatternTextures();
    srcTex.dispose();
  });
});

test('makeAsphaltRoughnessTexture di-cache & memakai NoColorSpace linier', () => {
  withMockCanvas(() => {
    const a1 = makeAsphaltRoughnessTexture(20, 2);
    const a2 = makeAsphaltRoughnessTexture(20, 2);
    assert.equal(a1, a2);
    assert.equal(a1.colorSpace, THREE.NoColorSpace);
    assert.equal(a1.userData.shared, true);
  });
});

test('computeAtmosphereColors & WeatherSkySystem mendukung palet salju dingin lembut tanpa NaN', () => {
  const dayClear = computeAtmosphereColors('day', 0.5, 2.42, false, 0, false);
  const daySnow = computeAtmosphereColors('day', 0.5, 2.42, false, 0, true);
  const nanSafe = computeAtmosphereColors('day', Number.NaN, Number.NaN, false, Number.NaN, true);

  assert.notEqual(daySnow.hemiSkyHex, dayClear.hemiSkyHex);
  assert.notEqual(daySnow.hemiGroundHex, dayClear.hemiGroundHex);
  assert.notEqual(daySnow.fillColorHex, dayClear.fillColorHex);
  assert.ok(daySnow.envIntensity >= dayClear.envIntensity && daySnow.envIntensity <= 0.64);
  assert.ok(Number.isFinite(nanSafe.envIntensity));
  assert.ok(Number.isFinite(nanSafe.warmBounceStrength));

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x9bd6f2, 36, 96);
  const alleyBulb = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0 });
  const alleyLight = new THREE.PointLight(0xffd28a, 0, 14, 1.8);
  const host = {
    scene,
    skyDomeMat: {
      uniforms: {
        topColor: { value: new THREE.Color(0x3a8fd8) },
        horizonColor: { value: new THREE.Color(0xffe9cf) },
        sunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52) },
        sunStrength: { value: 1 },
        lightningDir: { value: new THREE.Vector3(0, 1, 0) },
        lightningPower: { value: 0 },
      },
    },
    sunLight: new THREE.DirectionalLight(),
    hemiLight: new THREE.HemisphereLight(),
    ambientLight: new THREE.AmbientLight(),
    fillLight: new THREE.DirectionalLight(),
    porchLights: [alleyLight],
    streetLight: new THREE.PointLight(),
    nightLampHalos: { set: () => {} },
    cozyWindowMats: [],
    porchBulbMats: [alleyBulb],
    roofEdgeLights: null,
    gardenLamps: null,
    markShadowDirty: () => {},
  } as unknown as WeatherSkyHost;

  const sys = new WeatherSkySystem();
  sys.updateDayNightLighting(host, 12, false, 'sunny');
  const sunnyFogFar = (scene.fog as THREE.Fog).far;
  const sunnySkyHex = sys.currentSky.getHex();
  // Siang cerah: PointLight lentera gang mati & bohlam redup
  assert.equal(alleyLight.intensity, 0);
  const dayBulbGlow = alleyBulb.emissiveIntensity;
  assert.ok(dayBulbGlow < 0.5);

  // Salju siang: langit bergeser dingin & fog sedikit merapat
  sys.updateDayNightLighting(host, 12, false, 'cloudy');
  assert.notEqual(sys.currentSky.getHex(), sunnySkyHex);
  assert.ok((scene.fog as THREE.Fog).far < sunnyFogFar);

  // Malam / hujan: lentera gang menyala hangat
  sys.updateDayNightLighting(host, 21.5, false, 'sunny');
  assert.ok(alleyLight.intensity > 0);
  assert.ok(alleyBulb.emissiveIntensity > dayBulbGlow);
});
