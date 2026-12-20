// Visual 3D Danau & Aliran Sungai Penuh sampai pojok timur-utara Lahan Kiri (seberang bedeng kebun).
// Seluruh lapisan horizontal dipisahkan ketinggiannya secara tegas (rumput -0.04, dasar danau +0.01,
// tebing tepi +0.06..+0.18, permukaan air +0.09, dermaga kayu +0.28) agar nol z-fighting.
// `update(dt)` & `syncWeather()` nol alokasi, dan batu/ilalang memakai InstancedMesh tanpa shadow caster berlebih agar ringan di HP.

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import { makeCanvasTexture, tagInteractable } from '../kosUtils';
import { disposeObject3D } from '../disposeObject';

export type LakeWeatherMode = 'sunny' | 'rain' | 'snow';

export type FishingAnimPhase = 'idle' | 'casting' | 'waiting' | 'bite' | 'reeling' | 'caught';

// Batas badan danau luas yang mengalir penuh sampai pojok timur & utara lahan:
// Tepi barat (seberang kebun): X ≈ 5.35, tepi selatan (sebelah utara gang kampung): Z ≈ 3.75,
// membentang penuh sampai ujung timur-utara horizon X = +32, Z = -32.
const LAKE_MIN_X = 5.35;
const LAKE_MAX_X = 32.0;
const LAKE_MIN_Z = -32.0;
const LAKE_MAX_Z = 3.75;

import {
  DOCK_DECK_START_X,
  DOCK_DECK_Y,
  DOCK_RAMP_START_X,
  getDockWalkableY,
} from '../../game/sideZone/gardenAnimState';

export { DOCK_DECK_Y, getDockWalkableY };

export class FishingPondBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABB[] = [];
  public readonly interactables: THREE.Object3D[] = [];

  private readonly waterTex: THREE.CanvasTexture;
  private readonly iceTex: THREE.CanvasTexture;
  private readonly waterMat: THREE.MeshStandardMaterial;
  private readonly bankMat: THREE.MeshStandardMaterial;
  private readonly reedMat: THREE.MeshStandardMaterial;
  private readonly dockPlankMat: THREE.MeshStandardMaterial;
  private readonly dockSnowGroup: THREE.Group;
  private readonly iceHoleGroup: THREE.Group;
  private readonly idleRodMesh: THREE.Mesh;
  private readonly bobber: THREE.Mesh;
  private readonly rippleRing: THREE.Mesh;

  // Elemen animasi 3D ala Roblox Fish It (seluruhnya pre-allocated, nol alokasi di update())
  private readonly activeRodGroup: THREE.Group;
  private readonly rodTipPivot: THREE.Group;
  private readonly rodTipAnchor: THREE.Object3D;
  private readonly fishingLine: THREE.Line;
  private readonly linePositions: Float32Array;
  private readonly linePosAttr: THREE.BufferAttribute;
  private readonly biteSignTex: THREE.CanvasTexture;
  private readonly biteSignSprite: THREE.Sprite;
  private readonly splashDrops: THREE.Mesh[] = [];
  private readonly caughtFishGroup: THREE.Group;
  private readonly caughtFishBodyMat: THREE.MeshStandardMaterial;
  private readonly sparkleGroup: THREE.Group;
  private readonly sparkleMat: THREE.MeshBasicMaterial;
  private readonly sparkles: THREE.Mesh[] = [];
  private readonly scratchTip = new THREE.Vector3();

  // Siluet ikan kecil bawah air & capung tepi alang-alang (pre-allocated, 0 castShadow, nol alokasi di update())
  private readonly ambientFishGroup: THREE.Group;
  private readonly ambientFish: THREE.Group[] = [];
  private readonly ambientFishTails: THREE.Mesh[] = [];
  private readonly dragonfliesGroup: THREE.Group;
  private readonly dragonflies: THREE.Group[] = [];
  private readonly dragonflyWingsL: THREE.Mesh[] = [];
  private readonly dragonflyWingsR: THREE.Mesh[] = [];

  private bobberPhase = 0;
  private flowSpeed = 0.14;
  private isFrozen = false;
  private isRaining = false;
  private rainWetness = 0;
  private animPhase: FishingAnimPhase = 'idle';
  private animTimer = 0;
  private reelTension = 0.5;
  private splashTimer = 0;

  constructor() {
    this.group.name = 'left_lot_fishing_lake';

    const lakeWidth = LAKE_MAX_X - LAKE_MIN_X;
    const lakeLength = LAKE_MAX_Z - LAKE_MIN_Z;
    const lakeCenterX = (LAKE_MIN_X + LAKE_MAX_X) * 0.5;
    const lakeCenterZ = (LAKE_MIN_Z + LAKE_MAX_Z) * 0.5;

    // 1. Dasar danau kerikil-lumpur gelap di Y = +0.01 (terpisah +0.05 dari rumput Y = -0.04)
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x1e3a4c, roughness: 0.96 });
    const bedMesh = new THREE.Mesh(new THREE.BoxGeometry(lakeWidth, 0.04, lakeLength), bedMat);
    bedMesh.position.set(lakeCenterX, -0.01, lakeCenterZ);
    bedMesh.receiveShadow = true;
    this.group.add(bedMesh);

    // 2. Permukaan air danau seamless tileable yang mengalir lembut ke arah pojok (Y = +0.09)
    this.waterTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      // Base warna seragam (tanpa gradien tepi agar repeat 100% mulus tanpa garis kotak)
      ctx.fillStyle = '#1ea7de';
      ctx.fillRect(0, 0, w, h);

      // Gelombang lembut seamless (wrap di kedua sisi kanvas)
      const drawWrapRibbon = (x: number, y: number, len: number, thick: number, color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, len, thick);
        if (x + len > w) ctx.fillRect(x - w, y, len, thick);
      };
      for (let row = 0; row < 16; row++) {
        const y = (row * h) / 16;
        const x1 = (row * 53) % w;
        const x2 = (row * 97 + 40) % w;
        drawWrapRibbon(x1, y + 3, 62, 3, 'rgba(224, 242, 254, 0.28)');
        drawWrapRibbon(x2, y + 9, 44, 2, 'rgba(186, 230, 253, 0.22)');
      }
      for (let row = 0; row < 12; row++) {
        const y = (row * h) / 12;
        const x = (row * 71 + 18) % w;
        drawWrapRibbon(x, y + 12, 74, 4, 'rgba(12, 74, 110, 0.16)');
      }
    });
    this.waterTex.wrapS = THREE.RepeatWrapping;
    this.waterTex.wrapT = THREE.RepeatWrapping;
    this.waterTex.repeat.set(6, 7);

    // Tekstur es beku seamless untuk musim salju (Harvest Moon frozen lake)
    this.iceTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#cbeafa';
      ctx.fillRect(0, 0, w, h);
      const drawWrapRibbon = (x: number, y: number, len: number, thick: number, color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, len, thick);
        if (x + len > w) ctx.fillRect(x - w, y, len, thick);
      };
      // Kilau es putih-biru & garis retak halus
      for (let row = 0; row < 14; row++) {
        const y = (row * h) / 14;
        const x1 = (row * 67) % w;
        const x2 = (row * 109 + 30) % w;
        drawWrapRibbon(x1, y + 4, 70, 3, 'rgba(255, 255, 255, 0.52)');
        drawWrapRibbon(x2, y + 11, 52, 2, 'rgba(147, 197, 253, 0.38)');
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        const sx = (i * 47 + 16) % w;
        const sy = (i * 59 + 10) % h;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 26, sy + 14);
        ctx.lineTo(sx + 48, sy + 8);
        ctx.stroke();
      }
    });
    this.iceTex.wrapS = THREE.RepeatWrapping;
    this.iceTex.wrapT = THREE.RepeatWrapping;
    this.iceTex.repeat.set(5, 6);

    this.waterMat = new THREE.MeshStandardMaterial({
      map: this.waterTex,
      color: 0x7dd3fc,
      roughness: 0.2,
      metalness: 0.08,
      transparent: true,
      opacity: 0.9,
    });
    const waterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(lakeWidth - 0.12, lakeLength - 0.12),
      this.waterMat
    );
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(lakeCenterX, 0.09, lakeCenterZ);
    waterMesh.receiveShadow = true;
    this.group.add(waterMesh);

    // 3. Tepian alami / tanggul rendah sepanjang sisi barat (menghadap kebun) & selatan (utara gang)
    // Ditempatkan berundak lembut di luar tepi air agar garis pantai terasa organik, nol z-fighting.
    this.bankMat = new THREE.MeshStandardMaterial({ color: 0x8c7a62, roughness: 0.95 });
    const bankGeo = new THREE.CylinderGeometry(0.95, 1.35, 0.24, 9);
    const bankSpots: readonly [number, number, number, number][] = [
      // Tanggul barat sepanjang seberang kebun (melengkung alami)
      [5.25, -13.0, 1.2, 2.2],
      [5.18, -10.2, 1.15, 2.1],
      [5.22, -7.4, 1.1, 2.0],
      [5.12, -4.7, 1.05, 1.7],
      [5.16, 0.35, 1.1, 1.8],
      [5.28, 2.45, 1.15, 1.65],
      // Sudut barat-daya & tanggul selatan sepanjang pinggir utara jalan kampung (rapi sebelum bahu jalan Z = 4.6)
      [6.35, 3.62, 1.5, 0.72],
      [8.9, 3.66, 1.75, 0.72],
      [11.4, 3.64, 1.7, 0.7],
      [14.5, 3.65, 1.85, 0.7],
      [17.8, 3.64, 2.0, 0.72],
      [21.5, 3.65, 2.2, 0.72],
    ];
    const bankInst = new THREE.InstancedMesh(bankGeo, this.bankMat, bankSpots.length);
    bankInst.receiveShadow = true;
    const scratch = new THREE.Object3D();
    for (let i = 0; i < bankSpots.length; i++) {
      const [bx, bz, sx, sz] = bankSpots[i];
      scratch.position.set(bx, 0.04, bz);
      scratch.rotation.set(0, i * 0.45, 0);
      scratch.scale.set(sx, 1, sz);
      scratch.updateMatrix();
      bankInst.setMatrixAt(i, scratch.matrix);
    }
    bankInst.instanceMatrix.needsUpdate = true;
    this.group.add(bankInst);

    // 4. Cluster batu sungai alami di keliling danau (3 InstancedMesh ringan: batu utama organik,
    //    batu pendamping bertumpuk, & aksen lumut hijau; 0 shadow caster agar tetap dingin di HP).
    //    Setiap cluster batu tepi diberi AABB collider solid (pintu masuk ramp dermaga dibiarkan lapang).
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.04 });
    const rockGeo = new THREE.IcosahedronGeometry(0.38, 1);
    const pebbleGeo = new THREE.DodecahedronGeometry(0.22, 1);
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x4d7c3f, roughness: 0.94 });
    const mossGeo = new THREE.IcosahedronGeometry(0.2, 0);
    const rockSpots: readonly [number, number, number][] = [
      // Sepanjang tepi barat (menjaga mulut dermaga Z = -3.6..-0.8 tetap lapang)
      [5.28, -9.8, 1.25],
      [5.18, -8.1, 1.0],
      [5.35, -6.4, 1.3],
      [5.16, -4.45, 0.95],
      [5.24, -0.35, 1.08],
      [5.18, 1.35, 1.22],
      [5.42, 3.0, 1.28],
      // Sepanjang tepi selatan hingga pojok kanan
      [6.48, 3.74, 1.2],
      [7.75, 3.92, 0.95],
      [9.15, 3.8, 1.32],
      [10.85, 3.88, 1.05],
      [12.65, 3.76, 1.35],
      [14.85, 3.9, 1.2],
      [17.0, 3.82, 1.25],
      // Beberapa batu sungai menyembul alami di dangkal tepi danau
      [7.4, -7.2, 0.9],
      [10.2, 1.9, 1.0],
    ];
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
    const pebbleInst = new THREE.InstancedMesh(pebbleGeo, rockMat, rockSpots.length * 2);
    const mossInst = new THREE.InstancedMesh(mossGeo, mossMat, Math.ceil(rockSpots.length / 2));
    rockInst.receiveShadow = true;
    pebbleInst.receiveShadow = true;
    const rockPalette = [
      new THREE.Color(0x78716c), // abu hangat
      new THREE.Color(0x9a9186), // batu sungai krem-abu
      new THREE.Color(0x64676b), // granit slate
      new THREE.Color(0xb0a698), // kerikil terang
    ];
    let pebbleIdx = 0;
    let mossIdx = 0;
    for (let i = 0; i < rockSpots.length; i++) {
      const [rx, rz, sc] = rockSpots[i];
      const yaw = i * 1.17;
      // Batu utama pipih membulat seperti batu kali alami
      scratch.position.set(rx, 0.14 * sc, rz);
      scratch.rotation.set((i % 3 - 1) * 0.12, yaw, ((i * 2) % 3 - 1) * 0.1);
      scratch.scale.set(sc * 1.28, sc * 0.62, sc * 1.02);
      scratch.updateMatrix();
      rockInst.setMatrixAt(i, scratch.matrix);
      rockInst.setColorAt(i, rockPalette[i % rockPalette.length]);

      // 2 batu pendamping lebih kecil bertumpuk natural di sisi batu utama
      for (let p = 0; p < 2; p++) {
        const ang = yaw + (p === 0 ? 1.15 : -1.35);
        const dist = 0.34 * sc + p * 0.08;
        const psc = sc * (p === 0 ? 0.82 : 0.62);
        scratch.position.set(
          rx + Math.cos(ang) * dist,
          0.09 * psc,
          rz + Math.sin(ang) * dist
        );
        scratch.rotation.set(0.15 * (p + 1), ang * 1.4, -0.1);
        scratch.scale.set(psc * 1.2, psc * 0.56, psc * 0.92);
        scratch.updateMatrix();
        pebbleInst.setMatrixAt(pebbleIdx, scratch.matrix);
        pebbleInst.setColorAt(pebbleIdx, rockPalette[(i + p + 1) % rockPalette.length]);
        pebbleIdx++;
      }

      // Aksen lumut lembut di puncak separuh batu sungai
      if (i % 2 === 0 && mossIdx < mossInst.count) {
        scratch.position.set(rx - 0.06 * sc, 0.25 * sc, rz + 0.04 * sc);
        scratch.rotation.set(0, yaw, 0);
        scratch.scale.set(sc * 0.82, sc * 0.28, sc * 0.68);
        scratch.updateMatrix();
        mossInst.setMatrixAt(mossIdx++, scratch.matrix);
      }

      const halfX = 0.42 * sc;
      const halfZ = 0.36 * sc;
      this.colliders.push({
        minX: rx - halfX,
        maxX: rx + halfX,
        minZ: rz - halfZ,
        maxZ: rz + halfZ,
        floor: 1,
      });
    }
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    pebbleInst.instanceMatrix.needsUpdate = true;
    if (pebbleInst.instanceColor) pebbleInst.instanceColor.needsUpdate = true;
    mossInst.instanceMatrix.needsUpdate = true;
    this.group.add(rockInst, pebbleInst, mossInst);

    // 5. Rumpun semak & alang-alang tepi danau (InstancedMesh tunggal, nol shadow caster)
    this.reedMat = new THREE.MeshStandardMaterial({ color: 0x3f8f47, roughness: 0.86 });
    const reedGeo = new THREE.ConeGeometry(0.085, 0.72, 5);
    const reedClusters: readonly [number, number][] = [
      [5.05, -8.6],
      [4.95, -5.4],
      [5.05, 0.55],
      [5.2, 3.35],
      [7.15, 3.85],
      [9.95, 3.92],
      [13.4, 3.95],
      [16.0, 3.9],
    ];
    const bladesPerCluster = 4;
    const reedInst = new THREE.InstancedMesh(
      reedGeo,
      this.reedMat,
      reedClusters.length * bladesPerCluster
    );
    let reedIdx = 0;
    for (let c = 0; c < reedClusters.length; c++) {
      const [tx, tz] = reedClusters[c];
      for (let b = 0; b < bladesPerCluster; b++) {
        const angle = (b / bladesPerCluster) * Math.PI * 2 + c * 0.6;
        const hScale = 0.82 + (b % 3) * 0.18;
        scratch.position.set(
          tx + Math.cos(angle) * 0.14,
          0.34 * hScale,
          tz + Math.sin(angle) * 0.14
        );
        scratch.rotation.set(Math.sin(angle) * 0.14, angle, Math.cos(angle) * 0.16);
        scratch.scale.set(1, hScale, 1);
        scratch.updateMatrix();
        reedInst.setMatrixAt(reedIdx++, scratch.matrix);
      }
    }
    reedInst.instanceMatrix.needsUpdate = true;
    this.group.add(reedInst);

    // 6. Dermaga kayu cozy menjorok ke danau di tepi barat (X = 4.75 .. 6.85, Z = -3.15 .. -1.25)
    this.dockPlankMat = new THREE.MeshStandardMaterial({ color: 0x9a6337, roughness: 0.84 });
    const plankMat = this.dockPlankMat;
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.88 });
    const dockGroup = new THREE.Group();
    dockGroup.position.set(5.8, 0, -2.2);

    // 6 tiang penyangga dermaga menancap ke dasar danau
    const postGeo = new THREE.CylinderGeometry(0.075, 0.088, 0.62, 7);
    const postOffsets: readonly [number, number][] = [
      [-0.95, -0.84],
      [0.0, -0.84],
      [0.95, -0.84],
      [-0.95, 0.84],
      [0.0, 0.84],
      [0.95, 0.84],
    ];
    for (const [ox, oz] of postOffsets) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(ox, 0.25, oz);
      post.castShadow = true;
      dockGroup.add(post);
    }

    // Papan dermaga kayu di Y = +0.28 (jauh di atas permukaan air Y = +0.09 -> nol z-fighting)
    const plankGeo = new THREE.BoxGeometry(0.32, 0.07, 1.88);
    for (let p = 0; p < 6; p++) {
      const plank = new THREE.Mesh(plankGeo, plankMat);
      plank.position.set(-0.92 + p * 0.37, 0.28, 0);
      plank.castShadow = true;
      plank.receiveShadow = true;
      dockGroup.add(plank);
    }

    // Ramp kayu landai lebar di pangkal barat dermaga (X = 3.95..4.78) agar pemain bisa naik mulus
    const rampLen = DOCK_DECK_START_X - DOCK_RAMP_START_X;
    const rampGeo = new THREE.BoxGeometry(rampLen + 0.08, 0.07, 1.88);
    const ramp = new THREE.Mesh(rampGeo, plankMat);
    ramp.position.set((DOCK_RAMP_START_X + DOCK_DECK_START_X) * 0.5 - 5.8, DOCK_DECK_Y * 0.46, 0);
    ramp.rotation.z = Math.atan2(DOCK_DECK_Y, rampLen);
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    dockGroup.add(ramp);

    // Pagar sandaran kayu rendah di sisi utara dermaga + tiang lentera hangat
    const railPostGeo = new THREE.BoxGeometry(0.09, 0.72, 0.09);
    for (const rx of [-0.95, 0.0, 0.95]) {
      const rp = new THREE.Mesh(railPostGeo, postMat);
      rp.position.set(rx, 0.64, -0.84);
      rp.castShadow = true;
      dockGroup.add(rp);
    }
    const railBar = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.08, 0.08), plankMat);
    railBar.position.set(0, 0.92, -0.84);
    railBar.castShadow = true;
    dockGroup.add(railBar);

    const lanternGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.16), lanternGlowMat);
    lantern.position.set(0.95, 1.09, -0.84);
    dockGroup.add(lantern);

    // Ember kayu + joran bambu sandar di ujung dermaga menghadap danau
    const bucketMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 });
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.28, 8), bucketMat);
    bucket.position.set(0.62, 0.45, -0.52);
    bucket.castShadow = true;
    dockGroup.add(bucket);

    const rodMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72 });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.032, 1.9, 6), rodMat);
    rod.position.set(1.12, 0.95, 0.58);
    rod.rotation.z = -0.68;
    rod.castShadow = true;
    dockGroup.add(rod);
    this.idleRodMesh = rod;

    // Lapisan salju halus di pagar dermaga saat musim salju (terpisah +0.055 di atas balok -> nol z-fighting)
    this.dockSnowGroup = new THREE.Group();
    this.dockSnowGroup.visible = false;
    const dockSnowMat = new THREE.MeshStandardMaterial({ color: 0xeef6ff, roughness: 0.92 });
    const railSnow = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.05, 0.11), dockSnowMat);
    railSnow.position.set(0, 0.985, -0.84);
    this.dockSnowGroup.add(railSnow);
    dockGroup.add(this.dockSnowGroup);

    this.group.add(dockGroup);

    // 7. Lubang Ice Fishing (hanya tampil saat danau membeku di musim salju, Y = +0.102 di atas es +0.09)
    this.iceHoleGroup = new THREE.Group();
    this.iceHoleGroup.position.set(7.75, 0, -1.62);
    this.iceHoleGroup.visible = false;
    const holeWaterMat = new THREE.MeshStandardMaterial({
      color: 0x0c4a6e,
      roughness: 0.18,
      metalness: 0.1,
    });
    const holeWater = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), holeWaterMat);
    holeWater.rotation.x = -Math.PI / 2;
    holeWater.position.y = 0.102;
    this.iceHoleGroup.add(holeWater);
    const holeRim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.055, 6, 16), dockSnowMat);
    holeRim.rotation.x = Math.PI / 2;
    holeRim.position.y = 0.11;
    this.iceHoleGroup.add(holeRim);
    this.group.add(this.iceHoleGroup);

    // 8. Pelampung pancing & cincin riak lembut mengapung di danau depan dermaga
    const bobberMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
    this.bobber = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), bobberMat);
    this.bobber.position.set(7.75, 0.125, -1.62);
    this.group.add(this.bobber);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    this.rippleRing = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.21, 16), ringMat);
    this.rippleRing.rotation.x = -Math.PI / 2;
    this.rippleRing.position.set(7.75, 0.105, -1.62);
    this.group.add(this.rippleRing);

    // 8b. Animasi 3D Mancing ala Fish It (pre-allocated & tersembunyi saat idle)
    this.activeRodGroup = new THREE.Group();
    this.activeRodGroup.position.set(6.48, 0.92, -1.96);
    this.activeRodGroup.visible = false;

    const handleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const activeRodMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5 });
    const reelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.5, roughness: 0.3 });

    const rodHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.42, 7), handleMat);
    rodHandle.position.set(0, 0.15, 0);
    this.activeRodGroup.add(rodHandle);

    const rodReel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.07, 8), reelMat);
    rodReel.rotation.x = Math.PI / 2;
    rodReel.position.set(0.06, 0.24, 0.05);
    this.activeRodGroup.add(rodReel);

    const rodLower = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 1.15, 6), activeRodMat);
    rodLower.position.set(0, 0.88, 0);
    rodLower.castShadow = true;
    this.activeRodGroup.add(rodLower);

    this.rodTipPivot = new THREE.Group();
    this.rodTipPivot.position.set(0, 1.44, 0);
    const rodUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.022, 0.95, 6), activeRodMat);
    rodUpper.position.set(0, 0.46, 0);
    this.rodTipPivot.add(rodUpper);

    this.rodTipAnchor = new THREE.Object3D();
    this.rodTipAnchor.position.set(0, 0.94, 0);
    this.rodTipPivot.add(this.rodTipAnchor);
    this.activeRodGroup.add(this.rodTipPivot);
    this.group.add(this.activeRodGroup);

    // Tali pancing 2 titik (buffer pre-allocated, dimutasi in-place di update())
    this.linePositions = new Float32Array(6);
    this.linePosAttr = new THREE.BufferAttribute(this.linePositions, 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', this.linePosAttr);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.88,
    });
    this.fishingLine = new THREE.Line(lineGeo, lineMat);
    this.fishingLine.frustumCulled = false;
    this.fishingLine.visible = false;
    this.group.add(this.fishingLine);

    // Tanda seru "!" di atas pelampung saat ikan menyambar
    this.biteSignTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 50, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#991b1b';
      ctx.font = 'bold 74px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', w / 2, h / 2 + 4);
    });
    const biteSignMat = new THREE.SpriteMaterial({
      map: this.biteSignTex,
      transparent: true,
      depthTest: false,
    });
    this.biteSignSprite = new THREE.Sprite(biteSignMat);
    this.biteSignSprite.scale.set(0.52, 0.52, 1);
    this.biteSignSprite.visible = false;
    this.group.add(this.biteSignSprite);

    // 8 butir cipratan air ringan (pre-allocated, nol alokasi di update())
    const dropGeo = new THREE.SphereGeometry(0.042, 6, 6);
    const dropMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.82,
    });
    for (let i = 0; i < 8; i++) {
      const drop = new THREE.Mesh(dropGeo, dropMat);
      drop.visible = false;
      this.group.add(drop);
      this.splashDrops.push(drop);
    }

    // Mesh ikan 3D ringan untuk animasi melompat keluar dari air saat tertangkap
    this.caughtFishGroup = new THREE.Group();
    this.caughtFishGroup.visible = false;
    this.caughtFishBodyMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.3,
      metalness: 0.18,
    });
    const fishBody = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), this.caughtFishBodyMat);
    fishBody.scale.set(1.65, 0.92, 0.58);
    this.caughtFishGroup.add(fishBody);

    const fishTail = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.24, 6), this.caughtFishBodyMat);
    fishTail.rotation.z = -Math.PI / 2;
    fishTail.position.set(-0.28, 0, 0);
    this.caughtFishGroup.add(fishTail);

    const fishFin = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.14, 5), this.caughtFishBodyMat);
    fishFin.position.set(0.02, 0.15, 0);
    this.caughtFishGroup.add(fishFin);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const eyeGeo = new THREE.SphereGeometry(0.026, 6, 6);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(0.17, 0.04, 0.075);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.17, 0.04, -0.075);
    this.caughtFishGroup.add(eyeL, eyeR);
    this.group.add(this.caughtFishGroup);

    // 6 kilau rarity ringan mengorbit ikan yang melompat
    this.sparkleGroup = new THREE.Group();
    this.sparkleGroup.visible = false;
    this.sparkleMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const sparkleGeo = new THREE.OctahedronGeometry(0.06, 0);
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(sparkleGeo, this.sparkleMat);
      this.sparkleGroup.add(sp);
      this.sparkles.push(sp);
    }
    this.group.add(this.sparkleGroup);

    // 8c. 3 siluet ikan kecil berputar pelan di bawah permukaan air danau (Y = +0.045, 0 castShadow)
    // renderOrder = -1 memastikan siluet digambar sebelum waterMesh (renderOrder = 0, depthWrite = true)
    // dari sudut kamera mana pun, sehingga tidak pernah tertolak oleh depth buffer permukaan air.
    this.ambientFishGroup = new THREE.Group();
    this.ambientFishGroup.name = 'lake_ambient_fish';
    const shadowFishMat = new THREE.MeshBasicMaterial({
      color: 0x0b2232,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const shadowFishBodyGeo = new THREE.SphereGeometry(0.11, 8, 6);
    const shadowFishTailGeo = new THREE.ConeGeometry(0.08, 0.17, 5);
    for (let i = 0; i < 3; i++) {
      const fishGrp = new THREE.Group();
      const body = new THREE.Mesh(shadowFishBodyGeo, shadowFishMat);
      body.scale.set(1.65, 0.35, 0.6);
      body.renderOrder = -1;
      fishGrp.add(body);
      const tail = new THREE.Mesh(shadowFishTailGeo, shadowFishMat);
      tail.rotation.z = -Math.PI / 2;
      tail.position.set(-0.2, 0, 0);
      tail.renderOrder = -1;
      fishGrp.add(tail);
      const sc = 0.85 + i * 0.14;
      fishGrp.scale.set(sc, sc, sc);
      this.ambientFishGroup.add(fishGrp);
      this.ambientFish.push(fishGrp);
      this.ambientFishTails.push(tail);
    }
    this.group.add(this.ambientFishGroup);

    // 8d. 2 capung ringan di sekitar alang-alang tepi danau saat siang cerah (0 castShadow)
    this.dragonfliesGroup = new THREE.Group();
    this.dragonfliesGroup.name = 'lake_ambient_dragonflies';
    const dfBodyGeo = new THREE.CylinderGeometry(0.012, 0.008, 0.19, 5);
    dfBodyGeo.rotateX(Math.PI / 2);
    const dfWingGeo = new THREE.PlaneGeometry(0.16, 0.045);
    const dfWingMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const dfColors = [0x0ea5e9, 0x10b981] as const;
    for (let i = 0; i < 2; i++) {
      const dfGrp = new THREE.Group();
      const dfBodyMat = new THREE.MeshStandardMaterial({
        color: dfColors[i],
        roughness: 0.35,
        metalness: 0.15,
      });
      const body = new THREE.Mesh(dfBodyGeo, dfBodyMat);
      dfGrp.add(body);
      const wingL = new THREE.Mesh(dfWingGeo, dfWingMat);
      wingL.rotation.x = -Math.PI / 2;
      wingL.position.set(-0.085, 0.012, 0.02);
      dfGrp.add(wingL);
      const wingR = new THREE.Mesh(dfWingGeo, dfWingMat);
      wingR.rotation.x = -Math.PI / 2;
      wingR.position.set(0.085, 0.012, 0.02);
      dfGrp.add(wingR);
      this.dragonfliesGroup.add(dfGrp);
      this.dragonflies.push(dfGrp);
      this.dragonflyWingsL.push(wingL);
      this.dragonflyWingsR.push(wingR);
    }
    this.group.add(this.dragonfliesGroup);

    // 8. Trigger interaktif diposisikan persis di atas dek jembatan dermaga (X = 4.78..6.84, Z = -3.06..-1.34)
    //    agar tombol Mancing hanya muncul saat pemain sudah naik ke dermaga dan langsung hilang begitu menjauh.
    const triggerMat = new THREE.MeshBasicMaterial({ visible: false });
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.8, 1.72), triggerMat);
    trigger.position.set(5.81, 1.15, -2.2);
    tagInteractable(trigger, {
      id: 'left_lot_fishing_spot',
      kind: 'left_lot_fishing_spot',
      label: 'Mancing di Kebun & Danau',
    });
    this.group.add(trigger);
    this.interactables.push(trigger);

    // 9. Collider solid tepi dermaga & badan air danau:
    //    Mulut ramp (X = 3.95..5.05) terbuka lapang & dek dermaga (X = 4.78..6.84, Z = -3.06..-1.34)
    //    BISA DINAIKI mulus lewat getDockWalkableY(); sisi pagar utara, tepi selatan air, & ujung timur solid.
    this.colliders.push(
      // Pagar & tepi utara dermaga (solid di luar koridor papan, mulai setelah mulut ramp)
      { minX: 5.05, maxX: 6.92, minZ: -3.38, maxZ: -3.06, floor: 1 },
      // Tepi selatan dermaga (solid di luar koridor papan agar tidak jatuh ke air)
      { minX: 5.05, maxX: 6.92, minZ: -1.34, maxZ: -1.02, floor: 1 },
      // Bagian utara dermaga sampai pojok
      { minX: 5.35, maxX: LAKE_MAX_X, minZ: LAKE_MIN_Z, maxZ: -3.18, floor: 1 },
      // Air di depan ujung timur dermaga (solid tepat di ujung papan)
      { minX: 6.84, maxX: LAKE_MAX_X, minZ: -3.18, maxZ: -1.22, floor: 1 },
      // Bagian selatan dermaga sampai tepi jalan kampung
      { minX: 5.35, maxX: LAKE_MAX_X, minZ: -1.22, maxZ: LAKE_MAX_Z + 0.15, floor: 1 }
    );
  }

  /** Sinkronkan warna air, danau beku ala Harvest Moon, tanggul, & alang-alang sesuai cuaca (nol alokasi). */
  public syncWeather(weather: LakeWeatherMode): void {
    if (weather === 'snow') {
      this.isFrozen = true;
      this.isRaining = false;
      this.waterMat.map = this.iceTex;
      this.waterMat.color.setHex(0xe8f6ff);
      this.waterMat.roughness = 0.09;
      this.waterMat.metalness = 0.2;
      this.waterMat.opacity = 0.96;
      this.waterMat.needsUpdate = true;
      this.bankMat.color.setHex(0xe5f0fa);
      this.reedMat.color.setHex(0x88aba3);
      this.iceHoleGroup.visible = true;
      this.dockSnowGroup.visible = true;
      this.flowSpeed = 0;
    } else if (weather === 'rain') {
      this.isFrozen = false;
      this.isRaining = true;
      this.waterMat.map = this.waterTex;
      this.waterMat.color.setHex(0x5b9bb5);
      this.waterMat.roughness = 0.14;
      this.waterMat.metalness = 0.15;
      this.waterMat.opacity = 0.9;
      this.waterMat.needsUpdate = true;
      this.bankMat.color.setHex(0x6e5f4b);
      this.reedMat.color.setHex(0x357a3c);
      this.iceHoleGroup.visible = false;
      this.dockSnowGroup.visible = false;
      this.flowSpeed = 0.2;
    } else {
      this.isFrozen = false;
      this.isRaining = false;
      this.waterMat.map = this.waterTex;
      this.waterMat.color.setHex(0x7dd3fc);
      this.waterMat.roughness = 0.2;
      this.waterMat.metalness = 0.08;
      this.waterMat.opacity = 0.9;
      this.waterMat.needsUpdate = true;
      this.bankMat.color.setHex(0x8c7a62);
      this.reedMat.color.setHex(0x3f8f47);
      this.iceHoleGroup.visible = false;
      this.dockSnowGroup.visible = false;
      this.flowSpeed = 0.14;
    }
    const clearWater = !this.isFrozen && !this.isRaining;
    this.ambientFishGroup.visible = clearWater;
    if (!clearWater) {
      this.dragonfliesGroup.visible = false;
    }
  }

  public isAmbientFishVisible(): boolean {
    return this.ambientFishGroup.visible;
  }

  public isDragonfliesVisible(): boolean {
    return this.dragonfliesGroup.visible;
  }

  /** Atur fase animasi mancing 3D ala Fish It (nol alokasi). */
  public setFishingAnimState(
    phase: FishingAnimPhase,
    rarityColorHex?: number,
    reelTension?: number
  ): void {
    if (this.animPhase !== phase) {
      this.animPhase = phase;
      this.animTimer = 0;
      if (phase === 'casting' || phase === 'bite') {
        this.splashTimer = 0.55;
      }
    }
    if (typeof rarityColorHex === 'number') {
      this.caughtFishBodyMat.color.setHex(rarityColorHex);
      this.sparkleMat.color.setHex(rarityColorHex);
    }
    if (typeof reelTension === 'number' && Number.isFinite(reelTension)) {
      this.reelTension = Math.max(0, Math.min(1, reelTension));
    }

    const isActive = phase !== 'idle';
    this.idleRodMesh.visible = !isActive;
    this.activeRodGroup.visible = isActive;
    this.fishingLine.visible = isActive;
    this.biteSignSprite.visible = phase === 'bite';
    this.caughtFishGroup.visible = phase === 'caught';
    this.sparkleGroup.visible = phase === 'caught';
    if (!isActive) {
      for (let i = 0; i < this.splashDrops.length; i++) {
        this.splashDrops[i].visible = false;
      }
      this.bobber.visible = true;
      this.bobber.position.set(7.75, 0.125, -1.62);
      this.rippleRing.position.set(7.75, 0.105, -1.62);
    }
  }

  /** Animasi aliran arus danau (berhenti saat beku di musim salju), kilau basah dermaga, satwa air/capung, & animasi Fish It 3D (nol alokasi). */
  public update(dt: number, hour = 10): void {
    const safeDt = dt > 0 && dt < 0.2 ? dt : 0.016;
    const safeHour = Number.isFinite(hour) ? hour : 10;
    this.bobberPhase += safeDt * 2.5;
    this.animTimer += safeDt;

    if (this.isFrozen) {
      this.waterMat.roughness = 0.09 + 0.03 * Math.sin(this.bobberPhase * 0.5);
    } else {
      this.waterTex.offset.x = (this.waterTex.offset.x - safeDt * this.flowSpeed * 0.55) % 1;
      this.waterTex.offset.y = (this.waterTex.offset.y - safeDt * this.flowSpeed) % 1;
    }

    // Siluet 3 ikan kecil bawah air (berputar pelan saat air tidak beku & tidak hujan)
    const clearWater = !this.isFrozen && !this.isRaining;
    this.ambientFishGroup.visible = clearWater;
    if (clearWater) {
      const t = this.bobberPhase * 0.4;
      for (let i = 0; i < this.ambientFish.length; i++) {
        const cx = i === 0 ? 8.6 : i === 1 ? 9.4 : 7.8;
        const cz = i === 0 ? -3.4 : i === 1 ? 0.4 : -5.8;
        const rx = i === 0 ? 1.15 : i === 1 ? 1.35 : 0.95;
        const rz = i === 0 ? 0.72 : i === 1 ? 0.85 : 0.65;
        const speed = i === 0 ? 0.42 : i === 1 ? -0.36 : 0.48;
        const ang = t * speed + i * 2.1;
        const fx = cx + Math.cos(ang) * rx;
        const fz = cz + Math.sin(ang) * rz;
        const vx = -Math.sin(ang) * rx * speed;
        const vz = Math.cos(ang) * rz * speed;
        const fish = this.ambientFish[i];
        fish.position.set(fx, 0.045, fz);
        fish.rotation.y = Math.atan2(-vz, vx);
        this.ambientFishTails[i].rotation.y = Math.sin(this.bobberPhase * 3.4 + i * 1.9) * 0.32;
      }
    }

    // 2 capung melayang ringan di sekitar alang-alang tepi danau saat siang cerah
    const isDaytime = safeHour >= 6.0 && safeHour < 18.5;
    const showDragonflies = clearWater && isDaytime;
    this.dragonfliesGroup.visible = showDragonflies;
    if (showDragonflies) {
      const t = this.bobberPhase * 0.55;
      for (let i = 0; i < this.dragonflies.length; i++) {
        const baseX = i === 0 ? 5.15 : 5.1;
        const baseY = i === 0 ? 0.95 : 0.9;
        const baseZ = i === 0 ? 0.65 : -5.3;
        const phase = t * (i === 0 ? 0.9 : -0.78) + i * 2.4;
        const dx = Math.sin(phase) * 0.62;
        const dz = Math.sin(phase * 2) * 0.45;
        const dy = Math.sin(phase * 3.1) * 0.14;
        const vx = Math.cos(phase) * 0.62 * (i === 0 ? 0.9 : -0.78);
        const vz = Math.cos(phase * 2) * 0.9 * (i === 0 ? 0.9 : -0.78);
        const df = this.dragonflies[i];
        df.position.set(baseX + dx, baseY + dy, baseZ + dz);
        df.rotation.y = Math.atan2(vx, vz);
        const flap = Math.sin(this.bobberPhase * 16 + i * 1.7) * 0.42;
        this.dragonflyWingsL[i].rotation.z = flap;
        this.dragonflyWingsR[i].rotation.z = -flap;
      }
    }

    // Target permukaan air / lubang es saat musim salju
    const targetX = this.isFrozen ? 7.75 : 8.55;
    const targetZ = this.isFrozen ? -1.62 : -1.72;

    if (this.animPhase === 'idle') {
      this.bobber.position.set(7.75, 0.125 + Math.sin(this.bobberPhase) * (this.isFrozen ? 0.014 : 0.022), -1.62);
      this.rippleRing.position.set(7.75, 0.105, -1.62);
      const rippleScale = this.isFrozen
        ? 0.85 + 0.2 * (0.5 + 0.5 * Math.sin(this.bobberPhase))
        : 1 + 0.35 * (0.5 + 0.5 * Math.sin(this.bobberPhase * 1.3));
      this.rippleRing.scale.set(rippleScale, rippleScale, 1);
    } else {
      this.updateActiveFishingAnim(safeDt, targetX, targetZ);
    }

    // Kilau basah papan dermaga kayu saat hujan & mengering pelan saat reda (nol alokasi)
    const targetWet = this.isRaining ? 1 : 0;
    if (this.isRaining || this.rainWetness > 0.001) {
      this.rainWetness += (targetWet - this.rainWetness) * Math.min(1, safeDt * (this.isRaining ? 0.9 : 0.45));
      if (!this.isRaining && this.rainWetness < 0.002) this.rainWetness = 0;
      const w = this.rainWetness;
      this.dockPlankMat.roughness = 0.84 - w * 0.56;
      this.dockPlankMat.metalness = w * 0.16;
      const dark = 1 - w * 0.22;
      this.dockPlankMat.color.setRGB(0.604 * dark, 0.388 * dark, 0.216 * dark);
    }
  }

  private updateActiveFishingAnim(safeDt: number, targetX: number, targetZ: number): void {
    const t = this.animTimer;
    // 1. Gerakan joran & kelengkungan ujung joran
    if (this.animPhase === 'casting') {
      const p = Math.min(1, t / 0.55);
      // Ayun ke belakang lalu pecut ke depan
      const swing = p < 0.35 ? 0.22 - (p / 0.35) * 0.55 : -0.33 + ((p - 0.35) / 0.65) * 1.28;
      this.activeRodGroup.rotation.set(0, 0, -swing);
      this.rodTipPivot.rotation.set(0, 0, -0.18 * Math.sin(p * Math.PI));
    } else if (this.animPhase === 'waiting') {
      this.activeRodGroup.rotation.set(0, 0, -0.92 + Math.sin(this.bobberPhase * 0.7) * 0.035);
      this.rodTipPivot.rotation.set(0, 0, -0.12);
    } else if (this.animPhase === 'bite') {
      const jerk = Math.sin(t * 24) * 0.08;
      this.activeRodGroup.rotation.set(0, 0, -1.06 + jerk);
      this.rodTipPivot.rotation.set(0, 0, -0.45 - Math.abs(jerk));
    } else if (this.animPhase === 'reeling') {
      const vib = Math.sin(t * 32) * (0.045 + this.reelTension * 0.04);
      this.activeRodGroup.rotation.set(0, Math.sin(t * 9) * 0.08, -0.82 - this.reelTension * 0.24 + vib);
      this.rodTipPivot.rotation.set(0, 0, -0.42 - this.reelTension * 0.38 + vib);
    } else if (this.animPhase === 'caught') {
      const lift = Math.min(1, t / 0.45);
      this.activeRodGroup.rotation.set(0, 0, -0.78 + lift * 0.52);
      this.rodTipPivot.rotation.set(0, 0, -0.14);
    }

    // Ambil posisi ujung joran secara lokal di grup danau (nol alokasi)
    this.activeRodGroup.updateMatrixWorld(true);
    this.rodTipAnchor.getWorldPosition(this.scratchTip);
    this.group.worldToLocal(this.scratchTip);

    // 2. Posisi pelampung, riak, cipratan, & ikan melompat
    let lineEndX = targetX;
    let lineEndY = 0.125;
    let lineEndZ = targetZ;

    if (this.animPhase === 'casting') {
      const p = Math.min(1, t / 0.55);
      const bx = this.scratchTip.x + (targetX - this.scratchTip.x) * p;
      const bz = this.scratchTip.z + (targetZ - this.scratchTip.z) * p;
      const arcY = this.scratchTip.y * (1 - p) + 0.125 * p + Math.sin(p * Math.PI) * 1.15;
      this.bobber.visible = true;
      this.bobber.position.set(bx, arcY, bz);
      this.rippleRing.position.set(targetX, 0.105, targetZ);
      const rs = p > 0.8 ? 0.6 + (p - 0.8) * 6.5 : 0.01;
      this.rippleRing.scale.set(rs, rs, 1);
      lineEndX = bx;
      lineEndY = arcY;
      lineEndZ = bz;
      if (p > 0.82) this.splashTimer = 0.45;
    } else if (this.animPhase === 'waiting') {
      const by = 0.125 + Math.sin(this.bobberPhase * 1.1) * 0.025;
      this.bobber.visible = true;
      this.bobber.position.set(targetX, by, targetZ);
      this.rippleRing.position.set(targetX, 0.105, targetZ);
      const rs = 0.95 + 0.32 * (0.5 + 0.5 * Math.sin(this.bobberPhase * 1.4));
      this.rippleRing.scale.set(rs, rs, 1);
      lineEndX = targetX;
      lineEndY = by;
      lineEndZ = targetZ;
    } else if (this.animPhase === 'bite') {
      const plungeY = 0.02 + Math.sin(t * 26) * 0.03;
      this.bobber.visible = true;
      this.bobber.position.set(targetX, plungeY, targetZ);
      this.rippleRing.position.set(targetX, 0.105, targetZ);
      const rs = 1.2 + ((t * 3.4) % 1.4);
      this.rippleRing.scale.set(rs, rs, 1);
      this.biteSignSprite.position.set(targetX, 0.72 + Math.sin(t * 18) * 0.07, targetZ);
      const ss = 0.5 + Math.sin(t * 16) * 0.08;
      this.biteSignSprite.scale.set(ss, ss, 1);
      this.splashTimer = 0.35;
      lineEndX = targetX;
      lineEndY = plungeY + 0.05;
      lineEndZ = targetZ;
    } else if (this.animPhase === 'reeling') {
      const pull = Math.min(0.65, this.reelTension * 0.55);
      const bx = targetX - pull + Math.sin(t * 11) * (this.isFrozen ? 0.1 : 0.24);
      const bz = targetZ + Math.cos(t * 14) * (this.isFrozen ? 0.1 : 0.26);
      const by = 0.09 + Math.sin(t * 22) * 0.04;
      this.bobber.visible = true;
      this.bobber.position.set(bx, by, bz);
      this.rippleRing.position.set(bx, 0.105, bz);
      const rs = 1.15 + ((t * 4.2) % 1.25);
      this.rippleRing.scale.set(rs, rs, 1);
      this.splashTimer = 0.3;
      lineEndX = bx;
      lineEndY = by;
      lineEndZ = bz;
    } else if (this.animPhase === 'caught') {
      // Ikan melompat melengkung dari air menuju dermaga pemain + sparkle rarity
      const p = Math.min(1, t / 1.05);
      const endX = 6.72;
      const endZ = -1.96;
      const fx = targetX + (endX - targetX) * p;
      const fz = targetZ + (endZ - targetZ) * p;
      const fy = 0.14 + Math.sin(p * Math.PI) * 1.65 + p * 0.92;
      this.bobber.visible = false;
      this.caughtFishGroup.position.set(fx, fy, fz);
      this.caughtFishGroup.rotation.set(0, Math.PI + Math.sin(t * 16) * 0.28, Math.cos(p * Math.PI) * 0.85);
      this.sparkleGroup.position.set(fx, fy, fz);
      for (let i = 0; i < this.sparkles.length; i++) {
        const ang = t * 5.2 + (i * Math.PI * 2) / this.sparkles.length;
        const rad = 0.36 + Math.sin(t * 7 + i) * 0.08;
        this.sparkles[i].position.set(Math.cos(ang) * rad, Math.sin(ang * 1.3) * 0.24, Math.sin(ang) * rad);
        const sc = 0.7 + 0.45 * Math.sin(t * 10 + i);
        this.sparkles[i].scale.set(sc, sc, sc);
      }
      this.rippleRing.position.set(targetX, 0.105, targetZ);
      const rs = 1.0 + p * 1.6;
      this.rippleRing.scale.set(rs, rs, 1);
      lineEndX = fx;
      lineEndY = fy;
      lineEndZ = fz;
    }

    // Update 2 titik tali pancing secara in-place
    this.linePositions[0] = this.scratchTip.x;
    this.linePositions[1] = this.scratchTip.y;
    this.linePositions[2] = this.scratchTip.z;
    this.linePositions[3] = lineEndX;
    this.linePositions[4] = lineEndY;
    this.linePositions[5] = lineEndZ;
    this.linePosAttr.needsUpdate = true;

    // Cipratan air di sekitar pelampung saat jatuh / menyambar / ditarik
    if (this.splashTimer > 0) {
      this.splashTimer = Math.max(0, this.splashTimer - safeDt);
      const cx = this.bobber.visible ? this.bobber.position.x : targetX;
      const cz = this.bobber.visible ? this.bobber.position.z : targetZ;
      for (let i = 0; i < this.splashDrops.length; i++) {
        const drop = this.splashDrops[i];
        drop.visible = true;
        const cycle = (t * 3.8 + i * 0.17) % 1;
        const ang = i * 0.785 + t * 1.4;
        const dist = 0.08 + cycle * 0.34;
        const h = Math.sin(cycle * Math.PI) * 0.32;
        drop.position.set(cx + Math.cos(ang) * dist, 0.12 + h, cz + Math.sin(ang) * dist);
        const s = 0.65 + (1 - cycle) * 0.65;
        drop.scale.set(s, s, s);
      }
    } else {
      for (let i = 0; i < this.splashDrops.length; i++) {
        this.splashDrops[i].visible = false;
      }
    }
  }

  public dispose(): void {
    disposeObject3D(this.group);
    this.waterTex.dispose();
    this.iceTex.dispose();
    this.biteSignTex.dispose();
  }
}
