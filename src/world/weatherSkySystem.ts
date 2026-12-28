import { updateParticleBuffer } from './particleBufferUpdate.ts';
import * as THREE from 'three';
import type { GameState } from '../types';
import { computeLighting, computeMorningMist, MORNING_MIST_SKY_HEX, type MistWeather } from './lighting.ts';
import { computeAtmosphereColors } from './atmosphereColors.ts';
import { updateRoofEdgeLights, type RoofEdgeLightRefs } from './roofEdgeLights.ts';
import { updateGardenLamps, type GardenLampRefs } from './gardenLamps.ts';
import { streetLampGlowOpacity, streetLampPointIntensity } from './streetLampLighting.ts';
import type { NightLampHalos } from './nightLampHalos';
import type { RainParticles } from './rainParticles';
import type { RainWetness } from './rainWetness';

export interface UmbrellaRig {
  group: THREE.Object3D;
  setUmbrella(show: boolean, color?: number): void;
  setRaincoat?: (show: boolean, color?: number) => void;
}

export interface WeatherSkyHost {
  readonly scene: THREE.Scene;
  readonly rain: RainParticles;
  readonly rainWetness: RainWetness;
  readonly roadMat: THREE.MeshStandardMaterial | null;
  readonly yardFloorMat: THREE.MeshStandardMaterial | null;
  readonly yardBMat: THREE.MeshStandardMaterial | null;
  /** Material atap genteng, teras, & pagar untuk efek basah saat hujan. */
  readonly rainWetExtMats: readonly THREE.MeshStandardMaterial[];
  readonly snowGroup: THREE.Group;
  readonly snowCoverGroup: THREE.Group;
  readonly snowGeo?: THREE.BufferGeometry | null;
  readonly snowSpeeds?: Float32Array | null;
  /** Opsi "Efek cuaca" — false menyembunyikan partikel salju & tutup salju (mekanik tetap). */
  readonly weatherFxEnabled?: boolean;
  /** Exterior particle geometry is hidden while the owner room is entered. */
  readonly outdoorVisualsVisible?: boolean;
  readonly skyDomeMat: THREE.ShaderMaterial;
  readonly sunLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly ambientLight: THREE.AmbientLight;
  readonly fillLight: THREE.DirectionalLight;
  readonly porchLights: THREE.PointLight[];
  readonly streetLight: THREE.PointLight;
  /** Titik cahaya lampu jalan di tengah aspal depan kos (mengikuti intensitas lampu jalan utama). */
  readonly streetLamps?: readonly THREE.PointLight[];
  /** Material piringan pendar tanah di bawah lampu jalan depan kos. */
  readonly streetLampGlowMats?: readonly THREE.MeshBasicMaterial[];
  readonly nightLampHalos: NightLampHalos;
  readonly cozyWindowMats: THREE.MeshStandardMaterial[];
  readonly tvWindowMats?: THREE.MeshStandardMaterial[];
  readonly porchBulbMats: THREE.MeshStandardMaterial[];
  readonly sunShaftMats?: THREE.MeshBasicMaterial[];
  readonly vehicleHeadlightMats?: THREE.MeshBasicMaterial[];
  readonly clouds?: { syncAtmosphere(phase: 'morning' | 'day' | 'evening' | 'dusk' | 'night', t: number, isRaining: boolean, isSnow: boolean): void } | null;
  /** Fixture & lampu tepi atap Blok A (menyala saat senja/malam & hujan). */
  readonly roofEdgeLights: RoofEdgeLightRefs | null;
  /** Fixture & lampu taman di sepanjang halaman & dekat gazebo. */
  readonly gardenLamps: GardenLampRefs | null;
  readonly playerRig: UmbrellaRig | null;
  readonly streetWalkers: readonly { rig: UmbrellaRig; umbrellaColor: number }[];
  readonly laundryCustomerVisuals: ReadonlyMap<string, { root: THREE.Object3D; rig?: UmbrellaRig | null }>;
  readonly departingLaundryCustomers: readonly { rig?: UmbrellaRig | null }[];
  readonly warungCustomerVisuals: ReadonlyMap<string, { root: THREE.Object3D; rig?: UmbrellaRig | null }>;
  readonly departingWarungCustomers: readonly { rig?: UmbrellaRig | null }[];
  readonly prospectiveRig: UmbrellaRig | null;
  readonly departingProspective: { rig: UmbrellaRig } | null;
  readonly movingInTenant: { rig: UmbrellaRig } | null;
  readonly ojolRig: UmbrellaRig | null;
  readonly departingOjol: { rig: UmbrellaRig } | null;
  readonly nightGuestRig: UmbrellaRig | null;
  readonly departingNightGuest: { rig: UmbrellaRig } | null;
  readonly rooms: readonly { tenantRig: UmbrellaRig | null }[];
  isUnderRoof(x: number, y: number, z: number, state: GameState): boolean;
  updateConstructionAnimation(dt: number): void;
  markShadowDirty(): void;
}

const TENANT_UMBRELLA_COLORS = [0xec4899, 0x0ea5e9, 0xf59e0b, 0x8b5cf6] as const;

/**
 * Mengelola cuaca (hujan, payung/jas hujan NPC, salju) serta pencahayaan langit siang-malam
 * dengan warna scratch zero-allocation.
 */
export class WeatherSkySystem {
  public isRaining = false;
  public isSnowing = false;
  /** Eksposur tone-mapping terakhir yang dihitung dari pencahayaan siang-malam. */
  public exposure = 1.18;
  /** Kekuatan pendar lampu hangat di horizon PMREM saat senja/malam. */
  public warmBounceStrength = 0;
  /** Warna pantulan tanah aktif (dipakai PMREM ground dome agar ikut gelap saat malam). */
  public readonly currentGroundColor = new THREE.Color(0xa08870);

  private lastLitHour = -1;
  private lastLitRain = false;
  private lastLitWeather: MistWeather = 'sunny';
  private lastShadowSunX = 999;
  private lastShadowSunY = 999;
  /** Warna pucat lembut untuk kabut pagi (dibuat sekali, tanpa alokasi per frame). */
  private readonly mistSkyColor = new THREE.Color(MORNING_MIST_SKY_HEX);
  /** Boost cahaya kilat terakhir yang sudah ditambahkan ke lampu (untuk mengembalikan basis). */
  private lastFlashBoost = 0;

  private readonly skyColorRain = new THREE.Color(0x64748b);
  private readonly skyColorSnow = new THREE.Color(0xcde1f5);
  private readonly skyColorDay = new THREE.Color(0x9bd6f2);
  private readonly skyColorMorning = new THREE.Color(0xffdcb5);
  private readonly skyColorEvening = new THREE.Color(0xf59d67);
  /**
   * Biru malam = pita horizon kubah langit malam (0x1f2e4f). Kabut & ujung jalan jadi
   * menyatu dengan horizon, bukan hitam pekat di kejauhan.
   */
  private readonly skyColorNight = new THREE.Color(0x1f2e4f);
  public readonly currentSky = new THREE.Color(0x9bd6f2);
  private readonly tmpSkyHorizon = new THREE.Color();
  private readonly tmpSkyZenith = new THREE.Color();
  /** Arah bulan yang sedang dihitung (dipakai ulang, tanpa alokasi per panggilan). */
  private readonly moonDirScratch = new THREE.Vector3(-0.415, 0.545, -0.728);
  private readonly wetSurfaces: {
    road: THREE.MeshStandardMaterial | null;
    yard: THREE.MeshStandardMaterial | null;
    yardB: THREE.MeshStandardMaterial | null;
    exterior: readonly THREE.MeshStandardMaterial[];
  } = {
    road: null,
    yard: null,
    yardB: null,
    exterior: [],
  };

  /** Jeda pembaruan payung NPC saat hujan berlangsung (0,25 dtk) supaya tidak dicek tiap frame. */
  private umbrellaRefreshTimer = 0;

  public updateWeather(host: WeatherSkyHost, dt: number, state: GameState, playerPos: THREE.Vector3): boolean {
    const raining = state.weather === 'rain';
    this.wetSurfaces.road = host.roadMat;
    this.wetSurfaces.yard = host.yardFloorMat;
    this.wetSurfaces.yardB = host.yardBMat;
    this.wetSurfaces.exterior = host.rainWetExtMats;
    host.rainWetness.update(dt, raining, this.wetSurfaces);

    const rainChanged = raining !== this.isRaining;
    if (rainChanged) {
      this.isRaining = raining;
      host.rain.group.visible = raining;
      for (const w of host.streetWalkers) {
        w.rig.setUmbrella(raining, w.umbrellaColor);
      }
      for (const vis of host.laundryCustomerVisuals.values()) {
        vis.rig?.setUmbrella(raining, 0x0ea5e9);
      }
      for (const dep of host.departingLaundryCustomers) {
        dep.rig?.setUmbrella(raining, 0x0ea5e9);
      }
    }

    const refreshNpcUmbrellas = rainChanged || (raining && (this.umbrellaRefreshTimer -= dt) <= 0);
    if (refreshNpcUmbrellas) {
      this.umbrellaRefreshTimer = 0.25;
      if (host.prospectiveRig) {
        const p = host.prospectiveRig.group.position;
        host.prospectiveRig.setUmbrella(raining && !host.isUnderRoof(p.x, p.y, p.z, state), 0xec4899);
      }
      host.departingProspective?.rig.setUmbrella(raining, 0xec4899);
      if (host.movingInTenant) {
        const mp = host.movingInTenant.rig.group.position;
        host.movingInTenant.rig.setUmbrella(raining && !host.isUnderRoof(mp.x, mp.y, mp.z, state), 0xec4899);
      }
      for (const vis of host.laundryCustomerVisuals.values()) {
        const p = vis.root.position;
        vis.rig?.setUmbrella(raining && !host.isUnderRoof(p.x, p.y, p.z, state), 0x0ea5e9);
      }
      for (const vis of host.warungCustomerVisuals.values()) {
        const p = vis.root.position;
        vis.rig?.setUmbrella(raining && !host.isUnderRoof(p.x, p.y, p.z, state), 0xf97316);
      }
      for (const dep of host.departingWarungCustomers) dep.rig?.setUmbrella(raining, 0xf97316);
      host.ojolRig?.setUmbrella(false);
      host.ojolRig?.setRaincoat?.(raining, 0x16a34a);
      host.departingOjol?.rig.setUmbrella(false);
      host.departingOjol?.rig.setRaincoat?.(raining, 0x16a34a);
      if (host.nightGuestRig) {
        const p = host.nightGuestRig.group.position;
        host.nightGuestRig.setUmbrella(raining && !host.isUnderRoof(p.x, p.y, p.z, state), 0x334155);
      }
      host.departingNightGuest?.rig.setUmbrella(raining, 0x334155);
    }
    // Payung pemain tetap diperbarui tiap frame agar langsung turun saat berteduh / kehujanan.
    if (host.playerRig && (raining || rainChanged)) {
      const playerOutdoors = !host.isUnderRoof(playerPos.x, playerPos.y, playerPos.z, state);
      const playerUmbColor = state.player.gender === 'female' ? 0xe11d48 : 0x0f766e;
      host.playerRig.setUmbrella(raining && playerOutdoors, playerUmbColor);
    }

    host.updateConstructionAnimation(dt);
    if (raining && host.outdoorVisualsVisible !== false && host.weatherFxEnabled !== false) {
      host.rain.update(dt, state.activeSeasonEvent?.kind === 'hujan_ekstrem');
    }

    const snowing = state.weather === 'snow';
    const showSnow = snowing && host.weatherFxEnabled !== false;
    if (snowing !== this.isSnowing) {
      this.isSnowing = snowing;
    }
    if (host.snowGroup.visible !== showSnow) host.snowGroup.visible = showSnow;
    if (host.snowCoverGroup.visible !== showSnow) host.snowCoverGroup.visible = showSnow;
    if (showSnow && host.outdoorVisualsVisible !== false && host.snowGeo && host.snowSpeeds) {
      const posAttr = host.snowGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      // Jumlah partikel salju mengikuti drawRange preset grafis (Hemat lebih sedikit).
      const drawCount = host.snowGeo.drawRange.count;
      const activeSnow = Number.isFinite(drawCount)
        ? Math.min(host.snowSpeeds.length, Math.max(0, drawCount))
        : host.snowSpeeds.length;
      const tSnow = performance.now() * 0.001;
      for (let i = 0; i < activeSnow; i++) {
        arr[i * 3] += Math.sin(tSnow * 0.9 + i) * 0.35 * dt;
        arr[i * 3 + 1] -= host.snowSpeeds[i] * dt;
        if (arr[i * 3 + 1] < 0.15) {
          arr[i * 3] = (Math.random() - 0.5) * 48;
          arr[i * 3 + 1] = 12 + Math.random() * 4;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 34;
        }
      }
      updateParticleBuffer(posAttr, activeSnow);
    }

    if (refreshNpcUmbrellas) {
      for (let idx = 0; idx < host.rooms.length; idx++) {
        const rv = host.rooms[idx];
        const rState = state.rooms[idx];
        if (!rv.tenantRig || !rState?.tenant) continue;
        // Payung mengikuti posisi nyata penghuni, bukan status aktivitasnya: penghuni dengan
        // aktivitas 'in_room'/'sleeping'/'out' tetap bisa sedang berjalan di halaman (pulang
        // atau pergi), jadi payung hanya dilepas saat benar-benar berada di bawah atap.
        const rig = rv.tenantRig;
        const tp = rig.group.position;
        const isOutdoors = rig.group.visible && !host.isUnderRoof(tp.x, tp.y, tp.z, state);
        rig.setUmbrella(raining && isOutdoors, TENANT_UMBRELLA_COLORS[idx % TENANT_UMBRELLA_COLORS.length]);
      }
    }

    return raining;
  }

  public updateDayNightLighting(
    host: WeatherSkyHost,
    hour: number,
    isRaining = false,
    weather?: MistWeather
  ): void {
    const effWeather: MistWeather = weather ?? (isRaining ? 'rain' : 'sunny');
    if (
      Math.abs(hour - this.lastLitHour) < 0.015 &&
      isRaining === this.lastLitRain &&
      effWeather === this.lastLitWeather
    ) {
      return;
    }
    this.lastLitHour = hour;
    this.lastLitRain = isRaining;
    this.lastLitWeather = effWeather;

    const isSnow = !isRaining && effWeather === 'snow';
    const light = computeLighting(hour, isRaining, isSnow);
    const mist = computeMorningMist(hour, effWeather);
    this.exposure = light.exposure;
    const {
      sunIntensity,
      hemiIntensity,
      ambientIntensity,
      nightLampIntensity,
      cozyGlow,
      bulbGlow,
      sunAngle,
    } = light;

    if (light.phase === 'morning') {
      this.currentSky.copy(this.skyColorMorning).lerp(this.skyColorDay, light.t);
    } else if (light.phase === 'day') {
      this.currentSky.copy(this.skyColorDay);
    } else if (light.phase === 'evening') {
      this.currentSky.copy(this.skyColorDay).lerp(this.skyColorEvening, light.t);
    } else if (light.phase === 'dusk') {
      this.currentSky.copy(this.skyColorEvening).lerp(this.skyColorNight, light.t);
    } else {
      this.currentSky.copy(this.skyColorNight);
    }

    if (isRaining) {
      this.currentSky.lerp(this.skyColorRain, 0.52);
    } else if (isSnow) {
      // Sentuhan biru-perak dingin lembut saat cuaca salju.
      this.currentSky.lerp(this.skyColorSnow, light.phase === 'night' ? 0.16 : 0.36);
    }
    // Kabut pagi: langit sedikit lebih pucat di halaman saat pagi cerah.
    if (mist > 0) {
      this.currentSky.lerp(this.mistSkyColor, mist * 0.38);
    }

    for (const wm of host.cozyWindowMats) {
      wm.emissiveIntensity = cozyGlow;
    }
    if (host.tvWindowMats) {
      const tvGlow = cozyGlow > 0.01 ? cozyGlow * 0.85 : 0;
      for (let i = 0; i < host.tvWindowMats.length; i++) {
        host.tvWindowMats[i].emissiveIntensity = tvGlow;
      }
    }
    for (const bm of host.porchBulbMats) {
      bm.emissiveIntensity = bulbGlow;
    }
    if (host.sunShaftMats && host.sunShaftMats.length > 0) {
      const shaftOff = isRaining || light.phase === 'night' || light.phase === 'dusk';
      let shaftOpacity = 0;
      let shaftHex = 0xfef08a;
      if (!shaftOff) {
        if (light.phase === 'morning') {
          shaftOpacity = 0.14 + light.t * 0.1;
          shaftHex = 0xfff3c4;
        } else if (light.phase === 'day') {
          shaftOpacity = 0.24;
          shaftHex = 0xfef08a;
        } else {
          // Golden hour sore: memudar lembut & menghangat ke jingga keemasan
          shaftOpacity = 0.24 * (1 - light.t * 0.55);
          shaftHex = light.t > 0.45 ? 0xfdba74 : 0xfde68a;
        }
      }
      for (let i = 0; i < host.sunShaftMats.length; i++) {
        const sm = host.sunShaftMats[i];
        sm.visible = shaftOpacity > 0;
        sm.opacity = shaftOpacity;
        sm.color.setHex(shaftHex);
      }
    }
    if (host.vehicleHeadlightMats && host.vehicleHeadlightMats.length > 0) {
      const beamOp = nightLampIntensity > 0.02 ? Math.min(0.42, 0.14 + (nightLampIntensity / 8.5) * 0.28) : 0;
      for (let i = 0; i < host.vehicleHeadlightMats.length; i++) {
        host.vehicleHeadlightMats[i].opacity = beamOp;
      }
    }
    host.clouds?.syncAtmosphere(light.phase, light.t, isRaining, isSnow);
    updateRoofEdgeLights(host.roofEdgeLights, light);
    updateGardenLamps(host.gardenLamps, light);

    host.scene.background = this.currentSky;
    if (host.scene.fog instanceof THREE.Fog) {
      host.scene.fog.color.copy(this.currentSky);
      // Kabut pagi mendekatkan jarak fog agar halaman terlihat berkabut tipis (fog salju sudah di computeLighting).
      host.scene.fog.near = light.fogNear * (1 - mist * 0.45);
      host.scene.fog.far = light.fogFar * (1 - mist * 0.38);
    }

    const newSunX = Math.cos(sunAngle) * 20;
    const newSunY = Math.max(5, Math.sin(sunAngle) * 24);
    host.sunLight.position.set(newSunX, newSunY, 15);
    if (Math.abs(newSunX - this.lastShadowSunX) + Math.abs(newSunY - this.lastShadowSunY) > 0.35) {
      this.lastShadowSunX = newSunX;
      this.lastShadowSunY = newSunY;
      host.markShadowDirty();
    }
    const atmo = computeAtmosphereColors(light.phase, light.t, sunIntensity, isRaining, mist, isSnow);
    host.sunLight.intensity = sunIntensity;
    host.sunLight.color.setHex(light.sunColorHex);
    host.hemiLight.intensity = hemiIntensity;
    host.hemiLight.color.setHex(atmo.hemiSkyHex);
    host.hemiLight.groundColor.setHex(atmo.hemiGroundHex);
    this.currentGroundColor.setHex(atmo.hemiGroundHex);
    this.warmBounceStrength = atmo.warmBounceStrength;
    host.ambientLight.intensity = ambientIntensity;
    host.ambientLight.color.setHex(light.ambientColorHex);
    host.fillLight.intensity = light.fillLightIntensity;
    host.fillLight.color.setHex(atmo.fillColorHex);
    // Basis lampu baru ditulis: boost kilat sebelumnya sudah tidak berlaku.
    this.lastFlashBoost = 0;

    // Pantulan lingkungan (PMREM) ikut meredup di malam/hujan — tanpa ini material
    // logam & keramik tetap terlihat "menyala" di ruangan gelap.
    const envIntensity = atmo.envIntensity;
    const envScene = host.scene as THREE.Scene & { environmentIntensity?: number };
    if (envScene.environmentIntensity !== envIntensity) {
      envScene.environmentIntensity = envIntensity;
    }

    if (host.skyDomeMat) {
      const horizon = this.tmpSkyHorizon.copy(this.currentSky);
      const zenith = this.tmpSkyZenith.copy(this.currentSky);
      if (light.zenithHex !== null && light.horizonHex !== null) {
        zenith.setHex(light.zenithHex);
        horizon.setHex(light.horizonHex);
      } else {
        zenith.multiplyScalar(0.76);
      }
      if (isSnow) {
        zenith.lerp(this.skyColorSnow, light.phase === 'night' ? 0.14 : 0.24);
        horizon.lerp(this.skyColorSnow, light.phase === 'night' ? 0.2 : 0.36);
      }
      if (mist > 0) {
        zenith.lerp(this.mistSkyColor, mist * 0.32);
        horizon.lerp(this.mistSkyColor, mist * 0.5);
      }
      host.skyDomeMat.uniforms.topColor.value.copy(zenith);
      host.skyDomeMat.uniforms.horizonColor.value.copy(horizon);
      host.skyDomeMat.uniforms.sunDir.value.copy(host.sunLight.position).normalize();
      host.skyDomeMat.uniforms.sunStrength.value = light.sunStrength;

      // Bulan & sebaran bintang ikut jam in-game: bulan terbit sore (~18.00) di satu sisi
      // langit, melintas tinggi tengah malam, lalu terbenam pagi (~06.00) di sisi lain.
      // Bintang berputar sangat pelan sepanjang malam. Semua lewat uniform yang sudah ada
      // (zero-allocation, hanya dihitung saat jam fase benar-benar berubah).
      const h24 = ((hour % 24) + 24) % 24;
      const moonAngle = (((h24 - 18 + 24) % 24) / 12) * Math.PI;
      this.moonDirScratch
        .set(Math.cos(moonAngle) * 0.72, Math.max(0.2, Math.sin(moonAngle) * 0.62), -0.42)
        .normalize();
      const moonUniform = host.skyDomeMat.uniforms.moonDir;
      if (moonUniform) (moonUniform.value as THREE.Vector3).copy(this.moonDirScratch);
      const starTwist = (h24 / 24 - 0.5) * 0.9;
      const twistUniform = host.skyDomeMat.uniforms.starTwist;
      if (twistUniform) {
        (twistUniform.value as THREE.Vector2).set(Math.cos(starTwist), Math.sin(starTwist));
      }
    }

    // Biarkan PointLight.visible tetap true (cukup set intensity=0 saat siang) agar Three.js
    // tidak mengubah NUM_POINT_LIGHTS dan merekompilasi ulang semua shader scene saat senja/fajar/hujan.
    const lampOn = nightLampIntensity > 0.02;
    const porchIntensity = lampOn ? nightLampIntensity : 0;
    for (let i = 0; i < host.porchLights.length; i++) {
      const pl = host.porchLights[i];
      if (pl.intensity !== porchIntensity) pl.intensity = porchIntensity;
    }
    const streetIntensity = streetLampPointIntensity(nightLampIntensity);
    if (host.streetLight.intensity !== streetIntensity) {
      host.streetLight.intensity = streetIntensity;
    }
    // Lampu jalan depan kos: titik cahaya di tengah aspal + piringan pendar tanahnya.
    const streetLamps = host.streetLamps;
    if (streetLamps) {
      for (let i = 0; i < streetLamps.length; i++) {
        const sl = streetLamps[i];
        if (sl.intensity !== streetIntensity) sl.intensity = streetIntensity;
      }
    }
    const streetGlowMats = host.streetLampGlowMats;
    if (streetGlowMats) {
      const glowOpacity = streetLampGlowOpacity(nightLampIntensity);
      for (let i = 0; i < streetGlowMats.length; i++) {
        const gm = streetGlowMats[i];
        if (gm.opacity !== glowOpacity) gm.opacity = glowOpacity;
        gm.visible = glowOpacity > 0;
      }
    }
    host.nightLampHalos.set(light.haloOpacity, lampOn);
  }

  /**
   * Terapkan kilatan petir ke langit & lampu sekitar (dipanggil tiap frame,
   * tanpa alokasi). `flashPower` 0..1; arah `dirX/Y/Z` satuan bola langit.
   */
  public applyLightning(host: WeatherSkyHost, flashPower: number, dirX: number, dirY: number, dirZ: number): void {
    const power = Math.max(0, Math.min(1, Number.isFinite(flashPower) ? flashPower : 0));
    if (host.skyDomeMat) {
      const u = host.skyDomeMat.uniforms;
      const powerUniform = u.lightningPower;
      if (powerUniform) powerUniform.value = power;
      const dirUniform = u.lightningDir;
      if (dirUniform && power > 0) {
        (dirUniform.value as THREE.Vector3).set(dirX, dirY, dirZ);
      }
    }
    const boost = power * 1.6;
    const delta = boost - this.lastFlashBoost;
    this.lastFlashBoost = boost;
    if (delta === 0) return;
    host.hemiLight.intensity = Math.max(0, host.hemiLight.intensity + delta * 0.95);
    host.ambientLight.intensity = Math.max(0, host.ambientLight.intensity + delta * 0.55);
  }
}
