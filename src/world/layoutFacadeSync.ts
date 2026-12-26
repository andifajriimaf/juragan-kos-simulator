// Sinkronisasi tata letak & fasad kos dari state: visibilitas taman/kolam, banner,
// rak sepatu, tema cat/sprei, atap Blok A & B, Lantai 2, Blok B, lift, papan nama,
// & bangunan usaha sampingan. Dipisah dari KosWorld; host menyediakan objek & aksi.

import type * as THREE from 'three';
import type { GameState } from '../types';
import { EXTERIOR_PAINT_CATALOG, KOS_THEME_CATALOG } from '../data/data';
import { getKosRoofTexture, getKosWallTexture, makeAbandonedWallTexture } from './stylized';
import { getPatternNormalTexture, getPatternRoughnessTexture } from './textureNormals';
import { syncGatePillarMaterial } from './gatePillarProgression';
import { syncFenceWallMaterial } from './fenceWallProgression';
import { setRoofAccentTheme, type RoofAccentTiles } from './roofAccentTiles';
import { blockBRoofTrimFor } from './blockBRoofTrim';
import { LAUNDRY_LOT } from './laundryBounds';
import type { SultanThemeFx } from './sultanThemeFx';
import { syncUpgradeLevelEmblem, type UpgradeLevelEmblemRefs } from './upgradeLevelEmblem';

const CLASSIC_KOS_THEME = KOS_THEME_CATALOG.find((theme) => theme.id === 'klasik')!;

/**
 * Ganti tekstur diffuse pada material fasad sekaligus menyelaraskan `normalMap` dan
 * `roughnessMap` turunan polanya (di non-Android) agar kilap mengikuti tema baru.
 */
function swapFacadeTexture(mat: THREE.MeshStandardMaterial, nextMap: THREE.Texture): void {
  if (mat.map === nextMap) return;
  mat.map = nextMap;
  if (mat.normalMap && nextMap.userData?.relief === true) {
    const invert = nextMap.userData?.reliefInvert === true;
    const nextNormal = getPatternNormalTexture(nextMap, invert);
    if (nextNormal) mat.normalMap = nextNormal;
    if (mat.roughnessMap) {
      const nextRoughness = getPatternRoughnessTexture(nextMap, invert);
      if (nextRoughness) mat.roughnessMap = nextRoughness;
    }
  }
  mat.needsUpdate = true;
}

/** Bagian KosWorld yang dibaca & ditulis sinkronisasi tata letak/fasad. */
export interface LayoutFacadeSyncHost {
  lastOcclusionLayoutKey: string;
  occlusionCacheDirty: boolean;
  shadowDirty: boolean;
  bedSheetTheme: string;
  readonly currentKosName: string;
  readonly currentSideBusiness: string;

  readonly tamanMewahGroup: THREE.Group;
  readonly tamanLampsGroup: THREE.Group;
  readonly kolamMewahGroup: THREE.Group;
  readonly oldGardenBench: THREE.Object3D | null;
  readonly yardUnderStairsPot: THREE.Object3D | null;
  readonly gateBannerMesh: THREE.Object3D | null;
  readonly gateBannerPlaceholder: THREE.Mesh | null;
  readonly upgradeTierEmblem: UpgradeLevelEmblemRefs | null;
  readonly kumuhDecalGroup: THREE.Group;
  readonly rakSepatuGroup: THREE.Group;
  readonly rakSepatuFloor2Group: THREE.Group;
  readonly rakSepatuBlockBGroup: THREE.Group;
  readonly rakSepatuBlockBFloor2Group: THREE.Group;
  readonly dispenserGroup: THREE.Group;
  readonly jemuranGroup: THREE.Group;
  readonly roofAccentTiles: RoofAccentTiles | null;
  readonly starterKumuhGroup: THREE.Group;
  readonly starterWeedGroups: Map<string, THREE.Group>;
  readonly starterRoofPatchGroup: THREE.Group;
  readonly starterRenovatedGroup: THREE.Group;
  readonly fasadMewahGroup: THREE.Group;
  readonly secondFloorGroup: THREE.Group;
  readonly roofGroup: THREE.Group;
  readonly ceilingMesh: THREE.Mesh;
  readonly resSignMesh: THREE.Mesh;
  readonly adjacentLotSign: THREE.Group;
  readonly blockBGroup: THREE.Group;
  readonly blockBSecondFloorGroup: THREE.Group;
  readonly blokBSignMesh: THREE.Mesh;
  readonly elevatorGroup: THREE.Group;
  readonly skybridgeBackRailGroup: THREE.Group;
  readonly liftFloor2LandingGroup: THREE.Group;
  readonly blockBRoof: THREE.Group;
  readonly rightFenceMesh: THREE.Mesh;
  readonly laundryExpansionLotGroup: THREE.Group | null;
  readonly sideBusinessGroup: THREE.Group;

  readonly starterWallMat: THREE.MeshStandardMaterial | null;
  readonly starterAbandonedWallTex: THREE.Texture | null;
  readonly exteriorFenceMat: THREE.MeshStandardMaterial | null;
  readonly gatePillarMat: THREE.MeshStandardMaterial | null;
  readonly gatePillarCleanTex: THREE.Texture | null;
  readonly gatePillarAbandonedTex: THREE.Texture | null;
  readonly starterVerandaMat: THREE.MeshStandardMaterial | null;
  readonly starterCleanVerandaTex: THREE.Texture | null;
  readonly starterAbandonedVerandaTex: THREE.Texture | null;
  readonly starterRoofMat: THREE.MeshStandardMaterial | null;
  readonly starterRibMat: THREE.MeshStandardMaterial | null;
  readonly starterRidgeMat: THREE.MeshStandardMaterial | null;
  readonly starterGutterMat: THREE.MeshStandardMaterial | null;
  readonly starterFasciaMat: THREE.MeshStandardMaterial | null;
  readonly blockBRoofFasciaMat: THREE.MeshStandardMaterial | null;
  readonly blockBRoofEdgeMat: THREE.MeshStandardMaterial | null;
  readonly blockBRoofMetalMat: THREE.MeshStandardMaterial | null;
  readonly sultanFx: SultanThemeFx;

  syncCustomPlants(list: { id: string; kind: 'bonsai' | 'maple'; x: number; z: number }[]): void;
  refreshBedSheets(themeId: string): void;
  /** Plang kosan di gerbang: lapuk sebelum dicat, rapi & ikut tema setelah upgrade cat. */
  syncGateSignAppearance(painted: boolean, themeId?: string | null): void;
  /** Plang Blok B: gaya sama dengan plang Blok A. */
  syncBlockBSignAppearance(painted: boolean, themeId?: string | null): void;
  /** Spanduk "TERIMA KOS": kainnya ikut palet tema kos aktif. */
  syncGateBannerAppearance(themeId?: string | null): void;
  syncYardDecor3D(state: GameState): void;
  syncDramaBadge3D(state: GameState): void;
  setKosName(name: string): void;
  rebuildSideBusinessVisual(type: string, laundryLuxury?: boolean, kosName?: string, cacheKey?: string): void;
  syncLaundryVisuals(state: GameState): void;
  syncWarungTendaVisual(state: GameState): void;
  syncWarungVisuals(state: GameState): void;
}

export function syncLayoutFacadeState(host: LayoutFacadeSyncHost, state: GameState): void {
  // Only rebuild architectural occlusion cache when actual building layout changes (avoids full-scene traversal freeze on trash clean!)
  const yd = state.yardDecor || {};
  const ydKey = Object.keys(yd).filter((k) => Boolean((yd as Record<string, boolean>)[k])).sort().join(',');
  const layoutKey = `${state.upgrades.lantai_2 ? 1 : 0}|${state.upgrades.lahan_baru ? 1 : 0}|${state.upgrades.blok_b_lantai_2 ? 1 : 0}|${state.upgrades.taman_mewah ? 1 : 0}|${state.upgrades.kolam_mewah ? 1 : 0}|${state.upgrades.fasad_mewah ? 1 : 0}|${state.sideBusiness || ''}|${ydKey}`;
  if (layoutKey !== host.lastOcclusionLayoutKey) {
    host.lastOcclusionLayoutKey = layoutKey;
    host.occlusionCacheDirty = true;
    host.shadowDirty = true;
  }
  // Sync luxury & property expansion upgrades
  const hasKolamMewah = Boolean(state.upgrades.kolam_mewah) && Boolean(state.upgrades.lahan_baru);
  host.tamanMewahGroup.visible = Boolean(state.upgrades.taman_mewah) && !hasKolamMewah;
  host.tamanLampsGroup.visible = Boolean(state.upgrades.taman_mewah);
  host.kolamMewahGroup.visible = hasKolamMewah;
  if (host.oldGardenBench) host.oldGardenBench.visible = !hasKolamMewah;
  const hasEmptyRoomForBanner = state.rooms.some((r) => !r.tenant);
  const bannerUnlocked = state.tenantsServed > 0 || state.rooms.some((r) => r.tenant !== null);
  if (host.gateBannerMesh) host.gateBannerMesh.visible = Boolean(state.bannerInstalled) && hasEmptyRoomForBanner;
  if (host.gateBannerPlaceholder) {
    host.gateBannerPlaceholder.name = 'gateBannerPlaceholder';
    host.gateBannerPlaceholder.visible = bannerUnlocked && !state.bannerInstalled && hasEmptyRoomForBanner;
  }
  host.kumuhDecalGroup.visible =
    !state.upgrades.fasad_mewah && (!state.exteriorPaint || state.exteriorPaint === 'default');
  host.syncCustomPlants(state.customPlants ?? []);
  const hasRakSepatu = Boolean(state.upgrades.rak_sepatu);
  host.rakSepatuGroup.visible = hasRakSepatu;
  host.rakSepatuFloor2Group.visible = hasRakSepatu;
  host.rakSepatuBlockBGroup.visible = hasRakSepatu;
  host.rakSepatuBlockBFloor2Group.visible = hasRakSepatu;
  host.dispenserGroup.visible = Boolean(state.upgrades.dispenser_bersama);
  // Jemuran deferred to a future update per user request
  host.jemuranGroup.visible = false;
  const hasLuxFacade = Boolean(state.upgrades.fasad_mewah);
  const extPaint =
    state.exteriorPaint && state.exteriorPaint !== 'default'
      ? EXTERIOR_PAINT_CATALOG.find((p) => p.id === state.exteriorPaint)
      : null;
  const activeTheme =
    state.kosTheme && state.kosTheme !== 'klasik'
      ? KOS_THEME_CATALOG.find((t) => t.id === state.kosTheme)
      : null;
  // Warna sprei mengikuti tema kos aktif (motif tiap kamar tetap, tanpa tekstur baru)
  const sheetTheme = state.kosTheme && state.kosTheme !== 'klasik' ? state.kosTheme : 'klasik';
  if (sheetTheme !== host.bedSheetTheme) {
    host.bedSheetTheme = sheetTheme;
    host.refreshBedSheets(sheetTheme);
    if (host.roofAccentTiles) setRoofAccentTheme(host.roofAccentTiles, sheetTheme);
  }
  // 3-stage progression: Stage 1 (abandoned) -> Stage 2 (painted/cleaned up) -> Stage 3 (fasad_mewah)
  const isCleanedUp = hasLuxFacade || Boolean(extPaint) || Boolean(activeTheme);
  const roofTrimTheme = activeTheme ?? (isCleanedUp ? CLASSIC_KOS_THEME : null);
  host.fasadMewahGroup.visible = hasLuxFacade;
  host.starterKumuhGroup.visible = !isCleanedUp;
  const pulledWeeds = state.pulledWeedIds;
  host.starterWeedGroups.forEach((grp, weedId) => {
    grp.visible = !isCleanedUp && !(pulledWeeds && pulledWeeds.includes(weedId));
  });
  host.starterRoofPatchGroup.visible = !isCleanedUp;
  host.starterRenovatedGroup.visible = isCleanedUp && !hasLuxFacade;
  if (host.starterWallMat) {
    const targetWallMap = !isCleanedUp
      ? host.starterAbandonedWallTex
      : getKosWallTexture(activeTheme?.id ?? 'klasik');
    if (targetWallMap) swapFacadeTexture(host.starterWallMat, targetWallMap);
    host.starterWallMat.color.setHex(
      activeTheme ? activeTheme.wallHex : extPaint ? extPaint.hex : hasLuxFacade ? 0xffffff : 0xdad4c8
    );
    host.starterWallMat.roughness = activeTheme?.id === 'sultan' ? 0.45 : activeTheme?.id === 'japandi' ? 0.72 : 0.88;
    host.starterWallMat.metalness = activeTheme?.id === 'sultan' ? 0.08 : 0.0;
  }
  if (host.exteriorFenceMat) {
    // Pagar plester ikut kusam sebelum dicat, lalu bersih mengikuti tema/cat luar.
    syncFenceWallMaterial(
      host.exteriorFenceMat,
      getKosWallTexture(activeTheme?.id ?? 'klasik'),
      makeAbandonedWallTexture(),
      isCleanedUp,
      activeTheme?.wallHex ?? null,
      extPaint?.hex ?? null,
      hasLuxFacade,
      swapFacadeTexture
    );
  }
  if (host.gatePillarMat) {
    syncGatePillarMaterial(
      host.gatePillarMat,
      host.gatePillarCleanTex,
      host.gatePillarAbandonedTex,
      isCleanedUp,
      activeTheme?.id,
      swapFacadeTexture
    );
  }
  host.syncGateSignAppearance(isCleanedUp, activeTheme?.id);
  host.syncBlockBSignAppearance(isCleanedUp, activeTheme?.id);
  host.syncGateBannerAppearance(activeTheme?.id);
  // Emblem "Tingkat Kos" di atas plang gerbang: 5 bintang menyala per milestone upgrade.
  if (host.upgradeTierEmblem) syncUpgradeLevelEmblem(host.upgradeTierEmblem, state);
  if (host.starterVerandaMat) {
    const targetVerandaMap = isCleanedUp ? host.starterCleanVerandaTex : host.starterAbandonedVerandaTex;
    if (targetVerandaMap) swapFacadeTexture(host.starterVerandaMat, targetVerandaMap);
    host.starterVerandaMat.color.setHex(activeTheme ? activeTheme.trimHex : isCleanedUp ? 0xffffff : 0xb8b3a8);
    host.starterVerandaMat.roughness = activeTheme?.id === 'sultan' ? 0.38 : activeTheme?.id === 'japandi' ? 0.62 : 0.85;
    host.starterVerandaMat.metalness = activeTheme?.id === 'sultan' ? 0.18 : 0.0;
  }
  if (host.starterRoofMat) {
    const targetRoofMap = getKosRoofTexture(activeTheme?.id ?? 'klasik');
    swapFacadeTexture(host.starterRoofMat, targetRoofMap);
    const roofTint =
      activeTheme?.id === 'japandi'
        ? 0xa66b3f
        : activeTheme?.id === 'industrial'
          ? 0x53565a
          : activeTheme?.roofHex;
    host.starterRoofMat.color.setHex(roofTint ?? (isCleanedUp ? 0xffffff : 0x7d604e));
    host.starterRoofMat.roughness =
      activeTheme?.id === 'sultan' ? 0.34 : activeTheme?.id === 'japandi' ? 0.52 : activeTheme?.id === 'industrial' ? 0.65 : 0.82;
    host.starterRoofMat.metalness = activeTheme?.id === 'sultan' ? 0.28 : activeTheme?.id === 'minimalis' ? 0.12 : 0.04;
  }
  if (host.starterRibMat) {
    host.starterRibMat.color.setHex(
      roofTrimTheme ? (roofTrimTheme.ribHex ?? roofTrimTheme.trimHex) : isCleanedUp ? 0xd45a2c : 0x654533
    );
    host.starterRibMat.roughness = activeTheme?.id === 'sultan' ? 0.25 : activeTheme?.id === 'japandi' ? 0.5 : 0.78;
    host.starterRibMat.metalness = activeTheme?.id === 'sultan' ? 0.62 : activeTheme?.id === 'industrial' ? 0.22 : 0.05;
  }
  if (host.starterRidgeMat) {
    host.starterRidgeMat.color.setHex(roofTrimTheme?.ridgeHex ?? (isCleanedUp ? 0x9e3514 : 0x654533));
    host.starterRidgeMat.roughness = activeTheme?.id === 'sultan' ? 0.25 : activeTheme?.id === 'japandi' ? 0.5 : 0.72;
    host.starterRidgeMat.metalness = activeTheme?.id === 'sultan' ? 0.58 : activeTheme?.id === 'industrial' ? 0.18 : 0.05;
  }
  if (host.starterGutterMat) {
    host.starterGutterMat.color.setHex(roofTrimTheme?.gutterHex ?? 0x64748b);
    host.starterGutterMat.roughness = activeTheme?.id === 'sultan' ? 0.24 : 0.42;
    host.starterGutterMat.metalness = activeTheme?.id === 'sultan' ? 0.72 : activeTheme?.id === 'japandi' ? 0.25 : 0.45;
  }
  if (host.starterFasciaMat) {
    host.starterFasciaMat.color.setHex(roofTrimTheme?.fasciaHex ?? 0x451a03);
    host.starterFasciaMat.roughness = activeTheme?.id === 'sultan' ? 0.32 : activeTheme?.id === 'japandi' ? 0.52 : 0.78;
    host.starterFasciaMat.metalness = activeTheme?.id === 'sultan' ? 0.55 : activeTheme?.id === 'industrial' ? 0.16 : 0.04;
  }
  // Blok B: lisplang, tepi atap & aksen metal ikut tema kos yang sama dengan Blok A
  if (roofTrimTheme) {
    const blockBTrim = blockBRoofTrimFor(roofTrimTheme);
    if (host.blockBRoofFasciaMat) {
      host.blockBRoofFasciaMat.color.setHex(blockBTrim.fasciaHex);
      host.blockBRoofFasciaMat.roughness = blockBTrim.fasciaRoughness;
      host.blockBRoofFasciaMat.metalness = blockBTrim.fasciaMetalness;
    }
    if (host.blockBRoofEdgeMat) {
      host.blockBRoofEdgeMat.color.setHex(blockBTrim.edgeHex);
      host.blockBRoofEdgeMat.roughness = blockBTrim.edgeRoughness;
      host.blockBRoofEdgeMat.metalness = blockBTrim.edgeMetalness;
    }
    if (host.blockBRoofMetalMat) {
      host.blockBRoofMetalMat.color.setHex(blockBTrim.metalHex);
      host.blockBRoofMetalMat.roughness = blockBTrim.metalRoughness;
      host.blockBRoofMetalMat.metalness = blockBTrim.metalMetalness;
    }
  }
  host.sultanFx.setState(
    activeTheme?.id === 'sultan',
    state.upgrades.lantai_2,
    host.starterRibMat,
    host.starterWallMat
  );

  // 3D Hiasan Halaman Late-Game (Kanopi Parkiran Motor & Gazebo Taman)
  host.syncYardDecor3D(state);
  // 3D Emosi Bubble Drama Sosial Antar Anak Kos
  host.syncDramaBadge3D(state);
  const hasFloor2 = Boolean(state.upgrades.lantai_2);
  if (host.yardUnderStairsPot) host.yardUnderStairsPot.visible = !hasFloor2;
  host.secondFloorGroup.visible = hasFloor2;
  host.roofGroup.position.y = hasFloor2 ? 3.18 : 0;
  host.ceilingMesh.position.y = hasFloor2 ? 6.4 : 3.22;
  if (host.resSignMesh) {
    host.resSignMesh.position.set(0, hasFloor2 ? 3.38 : 3.04, hasFloor2 ? -1.0 : -0.92);
  }

  const hasBlockB = Boolean(state.upgrades.lahan_baru);
  const hasBlockBFloor2 = hasBlockB && Boolean(state.upgrades.blok_b_lantai_2);
  host.adjacentLotSign.visible = !hasBlockB;
  host.blockBGroup.visible = hasBlockB;
  host.blockBSecondFloorGroup.visible = hasBlockBFloor2;
  // Plang nama Blok B tertutup selama Blok B masih lantai 1.
  if (host.blokBSignMesh) host.blokBSignMesh.visible = hasBlockBFloor2;
  const hasLift = hasBlockB && Boolean(state.upgrades.lantai_2) && Boolean(state.upgrades.lift);
  host.elevatorGroup.visible = hasLift;
  host.skybridgeBackRailGroup.visible = !hasLift;
  host.liftFloor2LandingGroup.visible = hasLift && !hasBlockBFloor2;
  host.blockBRoof.position.y = hasBlockBFloor2 ? 3.18 : 0;
  if (host.rightFenceMesh) {
    host.rightFenceMesh.visible = !hasBlockB;
  }

  // Update custom Kos Name on gate & residence signboards
  const nextKosName = (state.kosName || 'Kos Berkah').trim() || 'Kos Berkah';
  if (nextKosName !== host.currentKosName) {
    host.setKosName(nextKosName);
  }

  // Rebuild side business kiosk (front of Blok B for basic Laundry/Warung/Kios; dedicated adjacent-lot building AFTER `laundry_mewah`)
  const sbType = state.sideBusiness || 'none';
  const laundryLux = Boolean(state.upgrades.laundry_mewah);
  const hasDedicatedLaundry = hasBlockB && sbType === 'laundry' && laundryLux;
  if (host.laundryExpansionLotGroup) {
    host.laundryExpansionLotGroup.visible = !hasDedicatedLaundry;
  }
  const sbKey =
    sbType === 'laundry'
      ? `laundry_${laundryLux ? 'lux' : 'std'}_${nextKosName}`
      : sbType;
  if (sbKey !== host.currentSideBusiness) {
    if (sbType === 'laundry' && laundryLux) {
      host.sideBusinessGroup.position.set(LAUNDRY_LOT.centerX, 0, LAUNDRY_LOT.centerZ);
      host.sideBusinessGroup.rotation.y = 0;
    } else {
      host.sideBusinessGroup.position.set(19.65, 0, 2.55);
      host.sideBusinessGroup.rotation.y = -Math.PI / 2;
    }
    host.rebuildSideBusinessVisual(sbType, laundryLux, nextKosName, sbKey);
  }
  host.syncLaundryVisuals(state);
  host.syncWarungTendaVisual(state);
  host.syncWarungVisuals(state);
}
