// Visual 3D Danau & Aliran Sungai Penuh sampai pojok timur-utara Lahan Kiri (seberang bedeng kebun).
// Seluruh lapisan horizontal dipisahkan ketinggiannya secara tegas (rumput -0.04, dasar danau +0.01,
// tebing tepi +0.06..+0.18, permukaan air +0.09, dermaga kayu +0.28) agar nol z-fighting.
// `update(dt)` & `syncWeather()` nol alokasi, dan batu/ilalang memakai InstancedMesh tanpa shadow caster berlebih agar ringan di HP.

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import { makeCanvasTexture, tagInteractable } from '../kosUtils';
import { disposeObject3D } from '../disposeObject';

export type LakeWeatherMode = 'sunny' | 'rain' | 'snow';

// Batas badan danau luas yang mengalir penuh sampai pojok timur & utara lahan:
// Tepi barat (seberang kebun): X ≈ 5.35, tepi selatan (sebelah utara gang kampung): Z ≈ 3.75,
// membentang penuh sampai ujung timur-utara horizon X = +32, Z = -32.
const LAKE_MIN_X = 5.35;
const LAKE_MAX_X = 32.0;
const LAKE_MIN_Z = -32.0;
const LAKE_MAX_Z = 3.75;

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
  private readonly bobber: THREE.Mesh;
  private readonly rippleRing: THREE.Mesh;
  private bobberPhase = 0;
  private flowSpeed = 0.14;
  private isFrozen = false;
  private isRaining = false;
  private rainWetness = 0;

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

    // 4. Batu-batu tepi danau (InstancedMesh tunggal, tanpa shadow caster agar ringan di HP)
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x857f77, roughness: 0.92 });
    const rockGeo = new THREE.DodecahedronGeometry(0.36, 0);
    const rockSpots: readonly [number, number, number][] = [
      // Sepanjang tepi barat
      [5.28, -9.4, 1.15],
      [5.18, -7.9, 0.95],
      [5.35, -6.3, 1.25],
      [5.15, -4.2, 0.9],
      [5.26, -0.45, 1.05],
      [5.18, 1.25, 1.15],
      [5.42, 2.95, 1.2],
      // Sepanjang tepi selatan hingga pojok kanan
      [6.45, 3.75, 1.15],
      [7.65, 3.9, 0.9],
      [9.1, 3.82, 1.25],
      [10.8, 3.88, 1.0],
      [12.6, 3.78, 1.3],
      [14.8, 3.9, 1.15],
      [16.9, 3.82, 1.2],
      // Beberapa batu kecil menyembul alami di dangkal tepi danau
      [7.4, -7.2, 0.85],
      [10.2, 1.9, 0.95],
    ];
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
    rockInst.receiveShadow = true;
    const rockToneA = new THREE.Color(0x78716c);
    const rockToneB = new THREE.Color(0xa8a29e);
    for (let i = 0; i < rockSpots.length; i++) {
      const [rx, rz, sc] = rockSpots[i];
      scratch.position.set(rx, 0.14 * sc, rz);
      scratch.rotation.set(0, i * 0.95, 0);
      scratch.scale.set(sc * 1.2, sc * 0.68, sc);
      scratch.updateMatrix();
      rockInst.setMatrixAt(i, scratch.matrix);
      rockInst.setColorAt(i, i % 2 === 0 ? rockToneA : rockToneB);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    this.group.add(rockInst);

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

    // 8. Trigger interaktif mencakup dermaga kayu & tepi danau sekitarnya
    const triggerMat = new THREE.MeshBasicMaterial({ visible: false });
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.2, 3.2), triggerMat);
    trigger.position.set(5.55, 1.1, -2.2);
    tagInteractable(trigger, {
      id: 'left_lot_fishing_spot',
      kind: 'left_lot_fishing_spot',
      label: 'Mancing di Danau Lahan Kiri',
    });
    this.group.add(trigger);
    this.interactables.push(trigger);

    // 9. Collider badan air danau — dipisah di sekitar dermaga supaya pemain bisa berjalan
    //    leluasa di sepanjang tepi danau & melangkah sampai ujung papan dermaga (X = 6.89) tanpa tercebur.
    this.colliders.push(
      // Bagian utara dermaga sampai pojok
      { minX: 5.35, maxX: LAKE_MAX_X, minZ: LAKE_MIN_Z, maxZ: -3.2, floor: 1 },
      // Air di depan ujung timur dermaga (tepat di luar tepi papan dermaga X = 6.89)
      { minX: 6.9, maxX: LAKE_MAX_X, minZ: -3.2, maxZ: -1.2, floor: 1 },
      // Bagian selatan dermaga sampai tepi jalan kampung
      { minX: 5.35, maxX: LAKE_MAX_X, minZ: -1.2, maxZ: LAKE_MAX_Z + 0.15, floor: 1 }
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
  }

  /** Animasi aliran arus danau (berhenti saat beku di musim salju), kilau basah dermaga, & pelampung (nol alokasi). */
  public update(dt: number): void {
    const safeDt = dt > 0 && dt < 0.2 ? dt : 0.016;
    this.bobberPhase += safeDt * 2.5;

    if (this.isFrozen) {
      // Danau membeku: arus berhenti, hanya kilau es halus & pelampung mengayun pelan di lubang ice fishing
      this.waterMat.roughness = 0.09 + 0.03 * Math.sin(this.bobberPhase * 0.5);
      this.bobber.position.y = 0.125 + Math.sin(this.bobberPhase * 0.85) * 0.014;
      const rippleScale = 0.85 + 0.2 * (0.5 + 0.5 * Math.sin(this.bobberPhase));
      this.rippleRing.scale.set(rippleScale, rippleScale, 1);
    } else {
      this.waterTex.offset.x = (this.waterTex.offset.x - safeDt * this.flowSpeed * 0.55) % 1;
      this.waterTex.offset.y = (this.waterTex.offset.y - safeDt * this.flowSpeed) % 1;
      this.bobber.position.y = 0.125 + Math.sin(this.bobberPhase) * 0.022;
      const rippleScale = 1 + 0.35 * (0.5 + 0.5 * Math.sin(this.bobberPhase * 1.3));
      this.rippleRing.scale.set(rippleScale, rippleScale, 1);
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

  public dispose(): void {
    disposeObject3D(this.group);
    this.waterTex.dispose();
    this.iceTex.dispose();
  }
}
