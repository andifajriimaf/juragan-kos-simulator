import { ActiveBuffer } from './activeBuffer.ts';
import * as THREE from 'three';
import type { SeasonId } from '../game/core/seasons.ts';

const RAINBOW_DURATION_SEC = 30;
const RAIN_SPLASH_COUNT = 16;
/** Pool kunang-kunang: 12 saat kos masih sepi, sampai 20 saat kos penuh & berkembang. */
const FIREFLY_MIN_COUNT = 12;
const FIREFLY_MAX_COUNT = 20;
/** Kunang-kunang aktif sebelum `setLiveliness` pertama (visual awal yang sudah ada). */
const FIREFLY_DEFAULT_COUNT = 14;
/** Pool kawanan burung: 4 saat kos sepi, sampai 7 saat halaman ramai. */
const BIRD_MIN_COUNT = 4;
const BIRD_MAX_COUNT = 7;
/** Burung aktif sebelum `setLiveliness` pertama (visual awal yang sudah ada). */
const BIRD_DEFAULT_COUNT = 5;
const LEAF_COUNT = 8;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/** Buat tekstur gradien pelangi 64×16 shared (tanpa mipmap, sangat hemat VRAM). */
function makeRainbowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  // Gradien vertikal dari tepi dalam (ungu) ke tepi luar (merah) dengan fade lembut di ujung.
  const grad = ctx.createLinearGradient(0, 0, 0, 16);
  grad.addColorStop(0.0, 'rgba(139, 92, 246, 0.0)');
  grad.addColorStop(0.16, 'rgba(139, 92, 246, 0.55)');
  grad.addColorStop(0.32, 'rgba(59, 130, 246, 0.65)');
  grad.addColorStop(0.48, 'rgba(34, 197, 94, 0.62)');
  grad.addColorStop(0.64, 'rgba(250, 204, 21, 0.68)');
  grad.addColorStop(0.8, 'rgba(249, 115, 22, 0.64)');
  grad.addColorStop(0.92, 'rgba(239, 68, 68, 0.52)');
  grad.addColorStop(1.0, 'rgba(239, 68, 68, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Kumpulan efek atmosfer ringan & zero-allocation di render loop:
 * - Pelangi pasca-hujan 30 detik (`fog: false`)
 * - Pool 16 cincin percikan rintik hujan di sekitar pemain
 * - Kunang-kunang malam cerah (`THREE.Points`, 1 draw call) — jumlahnya naik seiring
 *   perkembangan kos lewat `setLiveliness()`
 * - Kawanan burung melintas tinggi (`InstancedMesh`, 1 draw call) + 8 daun gugur sore
 */
export class WorldAtmosphereFx {
  private readonly leavesStream = new ActiveBuffer();
  private readonly birdsStream = new ActiveBuffer();
  private readonly opacityStream = new ActiveBuffer();
  private readonly splashesStream = new ActiveBuffer();
  // 1. Pelangi pasca-hujan
  private readonly rainbowMesh: THREE.Mesh;
  private readonly rainbowMat: THREE.MeshBasicMaterial;
  private rainbowTimer = 0;
  private wasRaining = false;

  // 2. Percikan rintik hujan (16 ring pooled)
  private readonly splashGroup: THREE.InstancedMesh;
  private readonly splashMat: THREE.MeshBasicMaterial;
  private readonly splashAlpha: THREE.InstancedBufferAttribute;
  private readonly splashOrigins = new Float32Array(RAIN_SPLASH_COUNT * 2);
  private readonly splashGeo: THREE.RingGeometry;
  private readonly splashAges = new Float32Array(RAIN_SPLASH_COUNT);
  private readonly splashDurs = new Float32Array(RAIN_SPLASH_COUNT);

  // 3. Kunang-kunang malam (pool 20 titik, 1 draw call, draw range mengikuti progres kos)
  private readonly fireflies: THREE.Points;
  private readonly fireflyMat: THREE.PointsMaterial;
  private readonly fireflyPos = new Float32Array(FIREFLY_MAX_COUNT * 3);
  private readonly fireflyGlow = new Float32Array(FIREFLY_MAX_COUNT * 3);
  private readonly fireflyBase = new Float32Array(FIREFLY_MAX_COUNT * 3);
  private readonly fireflyPhases = new Float32Array(FIREFLY_MAX_COUNT);
  private fireflyActive = FIREFLY_DEFAULT_COUNT;
  /** Skala suasana dari progres kos (0..1) & skala kualitas preset grafis (0..1). */
  private livelinessScale = 1;
  private presetScale = 1;

  // 4. Kawanan burung (14 sayap, 7 burung, 1 draw call)
  private readonly birdsInst: THREE.InstancedMesh;
  private readonly birdGeo: THREE.BufferGeometry;
  private readonly birdMat: THREE.MeshBasicMaterial;
  /** Jumlah burung yang digambar (beda dari `birdActive` = kawanan sedang melintas). */
  private birdSlotCount = BIRD_DEFAULT_COUNT;
  private birdPassX = -90;
  private birdCooldown = 14;
  private birdActive = false;
  private birdPhase = 0;

  // 5. Daun gugur sore (8 helai pooled)
  private readonly leafGroup: THREE.InstancedMesh;
  private readonly leafHeights = new Float32Array(LEAF_COUNT);
  private readonly leafGeo: THREE.PlaneGeometry;
  private readonly leafMat: THREE.MeshBasicMaterial;
  private readonly leafPhases = new Float32Array(LEAF_COUNT);
  private readonly leafOrigins = new Float32Array(LEAF_COUNT * 2);

  private readonly tmpObj = new THREE.Object3D();
  private readonly wingRotation = new THREE.Quaternion();
  private readonly axisZ = new THREE.Vector3(0, 0, 1);
  private elapsed = 0;

  constructor(scene: THREE.Scene) {
    // ── 1. Busur pelangi tipis di cakrawala belakang ──
    const rainbowGeo = new THREE.RingGeometry(52, 58.5, 40, 1, 0, Math.PI);
    const rainbowTex = makeRainbowTexture();
    const rainbowParams: THREE.MeshBasicMaterialParameters = {
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    };
    if (rainbowTex) rainbowParams.map = rainbowTex;
    this.rainbowMat = new THREE.MeshBasicMaterial(rainbowParams);
    this.rainbowMesh = new THREE.Mesh(rainbowGeo, this.rainbowMat);
    this.rainbowMesh.position.set(-8, -3, -78);
    this.rainbowMesh.rotation.y = 0.12;
    this.rainbowMesh.visible = false;
    this.rainbowMesh.frustumCulled = false;
    scene.add(this.rainbowMesh);

    // ── 2. Pool 16 cincin percikan rintik hujan ──
    this.splashGeo = new THREE.RingGeometry(0.055, 0.115, 12);
    this.splashGeo.rotateX(-Math.PI / 2);
    this.splashAlpha = new THREE.InstancedBufferAttribute(new Float32Array(RAIN_SPLASH_COUNT), 1);
    this.splashAlpha.setUsage(THREE.DynamicDrawUsage);
    this.splashGeo.setAttribute('instanceOpacity', this.splashAlpha);
    this.splashMat = new THREE.MeshBasicMaterial({
      color: 0xdbeafe, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    this.splashMat.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute float instanceOpacity; varying float vInstanceOpacity;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvInstanceOpacity = instanceOpacity;');
      shader.fragmentShader = 'varying float vInstanceOpacity;\n' + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vInstanceOpacity;');
    };
    this.splashGroup = new THREE.InstancedMesh(this.splashGeo, this.splashMat, RAIN_SPLASH_COUNT);
    this.splashGroup.name = 'rain-splash-pool';
    this.splashGroup.visible = false;
    this.splashGroup.frustumCulled = false;
    this.splashGroup.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < RAIN_SPLASH_COUNT; i++) {
      this.splashAges[i] = (i / RAIN_SPLASH_COUNT) * 0.36;
      this.splashDurs[i] = 0.36 + (i % 4) * 0.06;
    }
    scene.add(this.splashGroup);

    // ── 3. Pool kunang-kunang di sekitar taman/kolam koi, gazebo, & gang ──
    const fireflyCenters: readonly [number, number, number][] = [
      [5.5, 0.85, 3.2], [6.4, 1.05, 1.8], [7.2, 0.75, 4.1], [4.6, 0.95, 4.4],
      [8.0, 1.15, 2.5], [3.8, 0.8, 2.6], [-4.8, 0.9, 3.9], [-5.8, 1.1, 2.4],
      [-9.8, 1.0, 2.1], [-10.6, 1.25, -0.8], [-9.9, 0.95, -3.4], [1.2, 0.85, 4.6],
      [6.8, 1.2, -1.2], [-3.2, 0.9, 4.8],
      // Enam titik tambahan: gazebo taman, kolam koi, & pot bunga teras — muncul saat kos makin hidup.
      [-2.4, 1.05, 2.2], [0.4, 0.95, 3.6], [9.1, 1.1, 3.0], [-7.4, 1.0, 4.2],
      [-12.0, 1.15, 0.6], [2.6, 0.9, 2.0],
    ];
    for (let i = 0; i < FIREFLY_MAX_COUNT; i++) {
      const [bx, by, bz] = fireflyCenters[i % fireflyCenters.length];
      this.fireflyBase[i * 3] = bx;
      this.fireflyBase[i * 3 + 1] = by;
      this.fireflyBase[i * 3 + 2] = bz;
      this.fireflyPos[i * 3] = bx;
      this.fireflyPos[i * 3 + 1] = by;
      this.fireflyPos[i * 3 + 2] = bz;
      this.fireflyPhases[i] = i * 1.17;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(this.fireflyPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.fireflyGlow.fill(1);
    ffGeo.setAttribute('color', new THREE.BufferAttribute(this.fireflyGlow, 3).setUsage(THREE.DynamicDrawUsage));
    // Draw range = jumlah yang aktif: menambah/mengurangi kunang-kunang tanpa membuat buffer baru.
    ffGeo.setDrawRange(0, this.fireflyActive);
    this.fireflyMat = new THREE.PointsMaterial({
      color: 0xfef08a,
      vertexColors: true,
      size: 0.16,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.fireflies = new THREE.Points(ffGeo, this.fireflyMat);
    this.fireflies.visible = false;
    this.fireflies.frustumCulled = false;
    scene.add(this.fireflies);

    // ── 4. Kawanan burung low-poly (V-shape) melintas tinggi ──
    const birdVerts = new Float32Array([
      0.42, 0.0, 0.03, 0.0, 0.0, 0.13, 0.0, 0.0, -0.13,
    ]);
    this.birdGeo = new THREE.BufferGeometry();
    this.birdGeo.setAttribute('position', new THREE.BufferAttribute(birdVerts, 3));
    this.birdMat = new THREE.MeshBasicMaterial({
      color: 0x334155,
      side: THREE.DoubleSide,
    });
    this.birdsInst = new THREE.InstancedMesh(this.birdGeo, this.birdMat, BIRD_MAX_COUNT * 2);
    // `count` boleh lebih kecil dari kapasitas: sisa slot tidak digambar sama sekali.
    this.birdsInst.count = this.birdSlotCount * 2;
    this.birdsInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.birdsInst.visible = false;
    this.birdsInst.frustumCulled = false;
    scene.add(this.birdsInst);

    // ── 5. 8 helai daun gugur di bawah pohon halaman ──
    this.leafGeo = new THREE.PlaneGeometry(0.11, 0.07);
    const leafColors = [0xd97706, 0xca8a04, 0x65a30d, 0xb45309];
    const leafTrees: readonly [number, number][] = [
      [-12.2, 4.4], [-9.2, -7.8], [9.5, 4.6], [12.4, -2.5],
      [-5.5, 5.2], [5.8, 4.2], [-11.4, -1.6], [8.2, 2.8],
    ];
    // Flat, double-sided leaf cards do not need Three.js's two transparent passes.
    this.leafMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.88, depthWrite: false, forceSinglePass: true });
    this.leafGroup = new THREE.InstancedMesh(this.leafGeo, this.leafMat, LEAF_COUNT);
    this.leafGroup.name = 'wind-leaf-pool';
    this.leafGroup.frustumCulled = false;
    this.leafGroup.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const leafColor = new THREE.Color();
    for (let i = 0; i < LEAF_COUNT; i++) {
      const [ox, oz] = leafTrees[i % leafTrees.length];
      this.leafOrigins[i * 2] = ox;
      this.leafOrigins[i * 2 + 1] = oz;
      this.leafPhases[i] = i * 0.85;
      this.leafHeights[i] = 2.6 - (i % 4) * 0.55;
      this.leafGroup.setColorAt(i, leafColor.setHex(leafColors[i % leafColors.length]));
    }
    this.leafGroup.visible = false;
    scene.add(this.leafGroup);
  }

  /** Paksa mulai timer pelangi (dipakai unit test & transisi hujan→cerah). */
  public triggerRainbow(): void {
    this.rainbowTimer = RAINBOW_DURATION_SEC;
    this.rainbowMesh.visible = true;
  }

  public getRainbowOpacity(): number {
    return this.rainbowMesh.visible ? this.rainbowMat.opacity : 0;
  }

  public isFirefliesVisible(): boolean {
    return this.fireflies.visible;
  }

  public isSplashVisible(): boolean {
    return this.splashGroup.visible;
  }

  public isLeavesVisible(): boolean {
    return this.leafGroup.visible;
  }

  public getActiveFireflyCount(): number {
    return this.fireflyActive;
  }

  public getActiveBirdCount(): number {
    return this.birdSlotCount;
  }

  /**
   * Skala suasana halaman 0..1 dari progres kos (`computeKosLiveliness`): makin besar,
   * makin banyak kunang-kunang & burung yang tampil. Hanya menulis draw range/`count`
   * pada pool yang sudah ada — tanpa buffer, geometri, atau material baru.
   */
  public setLiveliness(scale: number): void {
    this.livelinessScale = clamp01(scale);
    this.applyActiveCounts();
  }

  /**
   * Skala efek atmosfer mengikuti preset grafis Hemat/Standar/Tinggi (0..1) —
   * jumlah kunang-kunang & burung yang tampil ikut menyesuaikan preset.
   */
  public setPresetScale(scale: number): void {
    this.presetScale = clamp01(scale);
    this.applyActiveCounts();
  }

  private applyActiveCounts(): void {
    const combined = clamp01(this.livelinessScale * this.presetScale);
    const fireflies = FIREFLY_MIN_COUNT + Math.round((FIREFLY_MAX_COUNT - FIREFLY_MIN_COUNT) * combined);
    const birds = BIRD_MIN_COUNT + Math.round((BIRD_MAX_COUNT - BIRD_MIN_COUNT) * combined);
    if (fireflies !== this.fireflyActive) {
      this.fireflyActive = fireflies;
      this.fireflies.geometry.setDrawRange(0, fireflies);
    }
    if (birds !== this.birdSlotCount) {
      this.birdSlotCount = birds;
      this.birdsInst.count = birds * 2;
    }
  }

  public update(
    dt: number,
    hour: number,
    isRaining: boolean,
    isSnowing: boolean,
    playerX: number,
    playerZ: number,
    season: SeasonId = 'autumn',
    weatherFxEnabled = true
  ): void {
    if (dt <= 0) return;
    const safeDt = dt < 0.2 ? dt : 0.016;
    this.elapsed += safeDt;

    // 1. Deteksi hujan reda → munculkan pelangi tipis 30 detik (siang/sore cerah)
    const isDaylight = hour >= 6.5 && hour <= 18.5;
    if (this.wasRaining && !isRaining && !isSnowing && isDaylight) {
      this.rainbowTimer = RAINBOW_DURATION_SEC;
    }
    this.wasRaining = isRaining;
    if (isRaining || isSnowing || !isDaylight) {
      this.rainbowTimer = 0;
    }
    if (this.rainbowTimer > 0) {
      this.rainbowTimer = Math.max(0, this.rainbowTimer - safeDt);
      const elapsedRb = RAINBOW_DURATION_SEC - this.rainbowTimer;
      const fadeIn = Math.min(1, elapsedRb / 2.5);
      const fadeOut = Math.min(1, this.rainbowTimer / 6.0);
      this.rainbowMat.opacity = 0.28 * fadeIn * fadeOut;
      this.rainbowMesh.visible = weatherFxEnabled && this.rainbowMat.opacity > 0.005;
    } else if (this.rainbowMesh.visible) {
      this.rainbowMesh.visible = false;
      this.rainbowMat.opacity = 0;
    }

    // 2. Percikan rintik hujan di sekitar pemain (jumlah mengikuti preset grafis)
    const enableSplashes = isRaining && weatherFxEnabled;
    const startSplashes = enableSplashes && !this.splashGroup.visible;
    this.splashGroup.visible = enableSplashes;
    if (enableSplashes) {
      const prevCount = this.splashGroup.count;
      const activeSplashes = Math.max(1, Math.round(RAIN_SPLASH_COUNT * this.presetScale));
      this.splashGroup.count = activeSplashes;
      this.tmpObj.rotation.set(0, 0, 0);
      for (let i = 0; i < activeSplashes; i++) {
        this.splashAges[i] += safeDt;
        const dur = this.splashDurs[i];
        if (startSplashes || i >= prevCount || this.splashAges[i] >= dur) {
          this.splashAges[i] %= dur;
          const angle = (i * 2.39996 + this.elapsed * 3.7) % (Math.PI * 2);
          const dist = 1.2 + ((i * 1.73 + this.elapsed * 2.1) % 7.8);
          this.splashOrigins[i * 2] = playerX + Math.cos(angle) * dist;
          this.splashOrigins[i * 2 + 1] = playerZ + Math.sin(angle) * dist;
        }
        const p = this.splashAges[i] / dur;
        const sc = 0.45 + p * 1.55;
        this.tmpObj.position.set(this.splashOrigins[i * 2], 0.036, this.splashOrigins[i * 2 + 1]);
        this.tmpObj.scale.set(sc, 1, sc);
        this.tmpObj.updateMatrix();
        this.splashGroup.setMatrixAt(i, this.tmpObj.matrix);
        this.splashAlpha.setX(i, (1 - p) * 0.45);
      }
      this.splashesStream.upload(this.splashGroup.instanceMatrix, activeSplashes);
      this.opacityStream.upload(this.splashAlpha, activeSplashes);
    }

    // 3. Kunang-kunang malam cerah
    const isClearNight = (hour >= 19.0 || hour < 5.4) && !isRaining && !isSnowing;
    this.fireflies.visible = isClearNight;
    if (isClearNight) {
      this.fireflyMat.opacity = 0.94;
      for (let i = 0; i < this.fireflyActive; i++) {
        const ph = this.fireflyPhases[i] + this.elapsed * 0.9;
        const idx = i * 3;
        this.fireflyPos[idx] = this.fireflyBase[idx] + Math.sin(ph) * 0.75;
        this.fireflyPos[idx + 1] = this.fireflyBase[idx + 1] + Math.sin(ph * 1.6) * 0.24;
        this.fireflyPos[idx + 2] = this.fireflyBase[idx + 2] + Math.cos(ph * 0.85) * 0.75;
        const flash = 0.5 + 0.5 * Math.sin(this.elapsed * (1.9 + (i % 4) * 0.16) + this.fireflyPhases[i] * 2.3);
        const glow = 0.12 + 0.88 * flash * flash;
        this.fireflyGlow[idx] = this.fireflyGlow[idx + 1] = this.fireflyGlow[idx + 2] = glow;
      }
      (this.fireflies.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.fireflies.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    }

    // 4. Kawanan burung melintas tinggi saat siang/sore cerah
    const allowBirds = hour >= 7.0 && hour <= 18.0 && !isRaining && !isSnowing;
    if (!allowBirds) {
      this.birdActive = false;
      this.birdsInst.visible = false;
    } else if (!this.birdActive) {
      this.birdCooldown -= safeDt;
      if (this.birdCooldown <= 0) {
        this.birdActive = true;
        this.birdPassX = -68;
      }
    } else {
      this.birdsInst.visible = true;
      this.birdPassX += safeDt * 7.5;
      this.birdPhase += safeDt * 8.5;
      // Formasi V mengikuti jumlah burung aktif, jadi kawanan kecil & besar tetap rapi.
      const leader = (this.birdSlotCount - 1) * 0.5;
      for (let i = 0; i < this.birdSlotCount; i++) {
        const vIdx = i - leader;
        const bx = this.birdPassX - Math.abs(vIdx) * 1.5;
        const bz = -36 + vIdx * 1.35 + Math.sin(this.elapsed * 0.5 + i) * 0.35;
        const by = 22.5 + Math.sin(this.birdPhase + i * 0.9) * 0.28;
        this.tmpObj.position.set(bx, by, bz);
        const flap = 0.18 + Math.sin(this.birdPhase + i * 0.9) * 0.68;
        const heading = Math.PI / 2 + Math.sin(this.elapsed * 0.5 + i) * 0.04;
        this.tmpObj.scale.setScalar(0.95 + (i % 2) * 0.15);
        for (let wing = 0; wing < 2; wing++) {
          this.tmpObj.rotation.set(0, heading + wing * Math.PI, 0);
          this.tmpObj.quaternion.multiply(this.wingRotation.setFromAxisAngle(this.axisZ, flap));
          this.tmpObj.updateMatrix();
          this.birdsInst.setMatrixAt(i * 2 + wing, this.tmpObj.matrix);
        }
      }
      this.birdsStream.upload(this.birdsInst.instanceMatrix, this.birdsInst.count);
      if (this.birdPassX > 72) {
        this.birdActive = false;
        this.birdsInst.visible = false;
        this.birdCooldown = 32;
      }
    }

    // 5. Daun gugur melayang pelan di sore cerah (jumlah mengikuti preset grafis)
    const allowLeaves = hour >= 15.0 && hour <= 18.6 && !isRaining && !isSnowing && weatherFxEnabled;
    this.leafGroup.visible = allowLeaves;
    if (allowLeaves) {
      const seasonalCount = season === 'autumn' ? LEAF_COUNT : season === 'summer' ? 6 : season === 'spring' ? 4 : 2;
      const activeLeaves = Math.max(1, Math.round(seasonalCount * this.presetScale));
      this.leafGroup.count = activeLeaves;
      const gust = season === 'autumn' ? 1.45 : season === 'spring' ? 1.15 : 0.75;
      this.tmpObj.scale.setScalar(1);
      for (let i = 0; i < activeLeaves; i++) {
        const ph = this.leafPhases[i] + this.elapsed * 1.4 * gust;
        let y = this.leafHeights[i] - safeDt * (0.42 + (i % 3) * 0.1);
        if (y < 0.08) y = 2.95 + (i % 3) * 0.3;
        this.leafHeights[i] = y;
        const ox = this.leafOrigins[i * 2];
        const oz = this.leafOrigins[i * 2 + 1];
        this.tmpObj.position.set(ox + Math.sin(ph) * 0.75 * gust, y, oz + Math.cos(ph * 0.8) * 0.65 * gust);
        this.tmpObj.rotation.set(ph * 1.3, ph * 0.9, Math.sin(ph) * 0.7);
        this.tmpObj.updateMatrix();
        this.leafGroup.setMatrixAt(i, this.tmpObj.matrix);
      }
      this.leavesStream.upload(this.leafGroup.instanceMatrix, activeLeaves);
    }
  }

  public dispose(): void {
    this.rainbowMesh.parent?.remove(this.rainbowMesh);
    this.rainbowMesh.geometry.dispose();
    this.rainbowMat.map?.dispose();
    this.rainbowMat.dispose();

    this.splashGroup.parent?.remove(this.splashGroup);
    this.splashGeo.dispose();
    this.splashGroup.dispose();
    this.splashMat.dispose();

    this.fireflies.parent?.remove(this.fireflies);
    this.fireflies.geometry.dispose();
    this.fireflyMat.dispose();

    this.birdsInst.parent?.remove(this.birdsInst);
    this.birdsInst.dispose();
    this.birdGeo.dispose();
    this.birdMat.dispose();

    this.leafGroup.parent?.remove(this.leafGroup);
    this.leafGeo.dispose();
    this.leafGroup.dispose();
    this.leafMat.dispose();
  }
}
