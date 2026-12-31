import * as THREE from 'three';
import { MarketOcclusion } from './marketOcclusion.ts';
import { GRAPHICS_PRESETS, type GraphicsPresetId } from '../../game/core/graphicsPreset.ts';

export type SideZoneId = 'left_lot' | 'market';
export type ActiveZoneId = 'kos' | SideZoneId;

/** Ambang idle (ms) sebelum zona samping di-dispose otomatis di preset Hemat. */
export const SIDE_ZONE_IDLE_DISPOSE_HEMAT_MS = 60_000;
/** Ambang idle (ms) sebelum zona samping di-dispose otomatis di HP (preset Standar/Tinggi). */
export const SIDE_ZONE_IDLE_DISPOSE_MOBILE_MS = 150_000;

const SIDE_ZONE_FOG_RANGE: Readonly<Record<GraphicsPresetId, { readonly near: number; readonly far: number }>> = {
  hemat: { near: 26, far: 62 },
  standar: { near: 32, far: 80 },
  tinggi: { near: 38, far: 102 },
};

/**
 * Lepas resource GPU ekstra di scene zona samping sebelum `zone.dispose()`:
 * - `Light.shadow.map` (WebGLRenderTarget bayangan tidak di-dispose oleh `disposeObject3D`)
 * - `InstancedMesh.dispose()` (buffer `instanceMatrix`/`instanceColor`)
 */
export function disposeSideZoneGpuExtras(scene: THREE.Scene): void {
  scene.traverse((obj) => {
    if (obj instanceof THREE.Light && 'shadow' in obj) {
      const shadow = (obj as THREE.DirectionalLight | THREE.SpotLight).shadow;
      if (shadow?.map) {
        shadow.map.dispose();
        shadow.map = null;
      }
      if (shadow?.mapPass) {
        shadow.mapPass.dispose();
        shadow.mapPass = null;
      }
    }
    if (obj instanceof THREE.InstancedMesh) {
      obj.dispose();
    }
  });
}

/**
 * Terapkan 3 Preset Grafis (Hemat / Standar / Tinggi) ke scene zona samping manapun
 * (`LeftLotZone` maupun `MarketZone`) secara aman tanpa realokasi buffer partikel.
 */
export function applyGraphicsPresetToScene(
  scene: THREE.Scene,
  preset: GraphicsPresetId,
  envMap?: THREE.Texture | null,
  isMobile = false
): void {
  const cfg = GRAPHICS_PRESETS[preset];
  const fogRange = SIDE_ZONE_FOG_RANGE[preset];

  if (scene.fog instanceof THREE.Fog) {
    scene.fog.near = fogRange.near;
    scene.fog.far = fogRange.far;
  }

  if (envMap !== undefined) {
    scene.environment = cfg.envRefreshEnabled ? envMap : null;
  }

  const targetMapSize = cfg.shadowsEnabled
    ? Math.max(512, Math.min(isMobile ? 1024 : 2048, cfg.shadowMapSize || 1024))
    : 0;

  scene.traverse((obj) => {
    if (obj instanceof THREE.DirectionalLight) {
      const hadShadows = obj.castShadow || obj.userData.__hadSideZoneShadow === true;
      if (hadShadows) {
        obj.userData.__hadSideZoneShadow = true;
        obj.castShadow = cfg.shadowsEnabled;
        if (cfg.shadowsEnabled && targetMapSize > 0) {
          if (obj.shadow.normalBias < 0.02) {
            obj.shadow.normalBias = 0.025;
          }
          if (obj.shadow.mapSize.x !== targetMapSize || obj.shadow.mapSize.y !== targetMapSize) {
            obj.shadow.mapSize.set(targetMapSize, targetMapSize);
            if (obj.shadow.map) {
              obj.shadow.map.dispose();
              obj.shadow.map = null;
            }
          }
        }
      }
      return;
    }

    if (obj instanceof THREE.Points) {
      const posAttr = obj.geometry.getAttribute('position');
      if (!posAttr) return;
      const baseCount =
        typeof obj.geometry.userData.__basePointCount === 'number'
          ? (obj.geometry.userData.__basePointCount as number)
          : posAttr.count;
      obj.geometry.userData.__basePointCount = baseCount;
      const scaledCount = Math.max(16, Math.round(baseCount * cfg.weatherParticleScale));
      obj.geometry.setDrawRange(0, Math.min(baseCount, scaledCount));
    }
  });
}

/**
 * Pelacak VRAM auto-dispose untuk zona samping (`left_lot` & `market`).
 * Pure logic tanpa DOM/WebGL sehingga mudah diuji unit test.
 */
export class SideZoneIdleDisposer {
  private readonly lastActiveMs: Record<SideZoneId, number> = {
    left_lot: 0,
    market: 0,
  };

  /** Catat waktu terakhir pemain berada di / meninggalkan suatu zona samping. */
  public touch(zone: SideZoneId, nowMs: number): void {
    this.lastActiveMs[zone] = nowMs;
  }

  /** Bersihkan cap waktu setelah zona di-dispose agar tidak memicu dispose berulang. */
  public clear(zone: SideZoneId): void {
    this.lastActiveMs[zone] = 0;
  }

  /**
   * Tentukan apakah zona samping tertentu aman & layak di-dispose untuk menghemat VRAM HP.
   * Never release the active side zone, even when moving directly between side zones.
   */
  public shouldDispose(
    zone: SideZoneId,
    activeZone: ActiveZoneId,
    preset: GraphicsPresetId,
    isMobile: boolean,
    nowMs: number,
    customThresholdMs?: number
  ): boolean {
    if (activeZone === zone) return false;
    if (preset !== 'hemat' && !isMobile) return false;
    const last = this.lastActiveMs[zone];
    if (last <= 0) return false;
    const threshold =
      customThresholdMs ??
      (preset === 'hemat' ? SIDE_ZONE_IDLE_DISPOSE_HEMAT_MS : SIDE_ZONE_IDLE_DISPOSE_MOBILE_MS);
    return nowMs - last >= threshold;
  }
}

const SIDE_OCC_MIN_OPACITY = 0.22;
const SIDE_OCC_FADE_IN_STEP = 0.35;
const SIDE_OCC_FADE_OUT_STEP = 0.3;

/**
 * Camera occlusion ringan (zero-allocation per frame) untuk zona samping (`LeftLotZone` & `MarketZone`).
 * Memudarkan atap/kanopi/tajuk pohon yang menutupi pemain tanpa mengubah material bersama (`shared`).
 */
export class SideZoneLightOcclusion {
  private shopsReady = false;
  private cachedScene: THREE.Scene | null = null;
  private readonly candidates: THREE.Mesh[] = [];
  private readonly candidateBounds: (THREE.Box3 | null)[] = [];
  private readonly filtered: THREE.Mesh[] = [];
  private readonly rayHitScratch = new THREE.Vector3();
  private cachedRevision = -1;
  private readonly occluding = new Set<THREE.Mesh>();
  private readonly desired = new Set<THREE.Mesh>();
  private readonly marketOcclusion = new MarketOcclusion();
  private readonly raycaster = new THREE.Raycaster();
  private readonly dirScratch = new THREE.Vector3();
  private readonly targetScratch = new THREE.Vector3();
  private readonly boxScratch = new THREE.Box3();
  private readonly sizeScratch = new THREE.Vector3();
  private readonly hitsScratch: THREE.Intersection[] = [];
  private frameCounter = 0;

  private rebuildCandidates(scene: THREE.Scene, playerRoot: THREE.Object3D): void {
    this.restoreAll();
    this.hitsScratch.length = 0;
    this.filtered.length = 0;
    this.candidates.length = 0;
    this.candidateBounds.length = 0;
    this.cachedScene = scene;
    // keep both gates: lake occlusion revision if present, plus market shops ready flag
    this.cachedRevision = scene.userData.lakeOcclusionRevision ?? -1;
    this.shopsReady = scene.userData.marketShopsReady === true;

    scene.updateMatrixWorld(true);
    scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj instanceof THREE.InstancedMesh) return;
      if (obj.userData?.noOcclusion === true) return;
      if (obj.userData?.interactable) return;
      if (!obj.visible) return;
      const mat = obj.material;
      if (Array.isArray(mat) || !mat.visible) return;
      // Lewati semua mesh di dalam playerRoot
      let p: THREE.Object3D | null = obj;
      while (p) {
        if (p === playerRoot) return;
        p = p.parent;
      }
      this.boxScratch.setFromObject(obj);
      if (this.boxScratch.isEmpty()) return;
      this.boxScratch.getSize(this.sizeScratch);
      // Abaikan tanah/jalan datar rendah (height <= 0.4 & di permukaan)
      if (this.sizeScratch.y <= 0.45 && this.boxScratch.max.y < 0.8) return;
      // Ambil objek tinggi / atap / kanopi / tajuk pohon yang bisa menghalangi kamera
      if (this.boxScratch.max.y >= 1.55 && Math.max(this.sizeScratch.x, this.sizeScratch.y, this.sizeScratch.z) >= 0.75) {
        this.candidates.push(obj);
        // Lake uses fixed world-space bounds. For moving rigid market parts,
        // store the local bounds and transform them at query time. Deformed
        // meshes still use exact raycast, so the broadphase cannot hide them.
        const position = obj.geometry.getAttribute('position');
        const rigid = !(obj instanceof THREE.SkinnedMesh) && !obj.morphTargetInfluences &&
          position instanceof THREE.BufferAttribute && position.usage === THREE.StaticDrawUsage;
        if (this.cachedRevision >= 0) this.candidateBounds.push(this.boxScratch.clone());
        else if (rigid) {
          if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
          this.candidateBounds.push(obj.geometry.boundingBox);
        } else this.candidateBounds.push(null);
      }
    });
  }

  private beginFade(mesh: THREE.Mesh): void {
    const cur = mesh.material;
    if (Array.isArray(cur)) return;
    let orig = mesh.userData.__sideOccOrigMat as THREE.Material | undefined;
    let fade = mesh.userData.__sideOccFadeMat as THREE.Material | undefined;
    if (!orig) {
      orig = cur;
      mesh.userData.__sideOccOrigMat = orig;
    }
    if (!fade) {
      fade = orig.clone();
      fade.transparent = true;
      fade.depthWrite = false;
      fade.opacity = 1;
      fade.userData = { ...fade.userData, shared: false };
      mesh.userData.__sideOccFadeMat = fade;
    }
    if (mesh.material !== fade) {
      // A cached canopy can outlive a season or rain tint change.
      if (orig instanceof THREE.MeshStandardMaterial && fade instanceof THREE.MeshStandardMaterial) {
        fade.color.copy(orig.color);
      }
      fade.opacity = 1;
      mesh.material = fade;
    }
    mesh.userData.__sideOccRestoring = false;
    this.occluding.add(mesh);
  }

  private advanceFade(): void {
    if (this.occluding.size === 0) return;
    for (const mesh of this.occluding) {
      const orig = mesh.userData.__sideOccOrigMat as THREE.Material | undefined;
      const fade = mesh.userData.__sideOccFadeMat as THREE.Material | undefined;
      if (!orig || !fade || mesh.material !== fade) {
        this.occluding.delete(mesh);
        continue;
      }
      const restoring = mesh.userData.__sideOccRestoring === true;
      const target = restoring ? 1 : SIDE_OCC_MIN_OPACITY;
      const step = restoring ? SIDE_OCC_FADE_OUT_STEP : SIDE_OCC_FADE_IN_STEP;
      const next = fade.opacity + (target - fade.opacity) * step;
      if (restoring && next >= 0.985) {
        fade.opacity = 1;
        mesh.material = orig;
        mesh.userData.__sideOccRestoring = false;
        this.occluding.delete(mesh);
      } else {
        fade.opacity = next;
      }
    }
  }

  /** Jalankan raycast occlusion ringan & update fade halus tanpa alokasi per frame. */
  public update(
    scene: THREE.Scene,
    playerRoot: THREE.Object3D,
    playerPos: THREE.Vector3,
    cameraPos: THREE.Vector3,
    isMobile: boolean
  ): void {
    if (this.cachedScene !== scene
      || this.cachedRevision !== (scene.userData.lakeOcclusionRevision ?? -1)
      || this.shopsReady !== (scene.userData.marketShopsReady === true)) {
      this.rebuildCandidates(scene, playerRoot);
    }
    this.advanceFade();

    this.frameCounter++;
    const interval = isMobile ? 4 : 3;
    if (this.frameCounter % interval !== 0) return;
    if (this.candidates.length === 0) return;

    this.targetScratch.set(playerPos.x, playerPos.y + 1.15, playerPos.z);
    this.dirScratch.subVectors(this.targetScratch, cameraPos);
    const dist = this.dirScratch.length();
    if (dist < 0.8) return;
    this.dirScratch.divideScalar(dist);

    this.raycaster.set(cameraPos, this.dirScratch);
    this.raycaster.near = 0.25;
    this.raycaster.far = Math.max(0.4, dist - 0.55);

    this.hitsScratch.length = 0;
    this.filtered.length = 0;
    this.desired.clear();
    this.marketOcclusion.begin();
    const ray = this.raycaster.ray;
    const farSq = this.raycaster.far ** 2;
    for (let i = 0; i < this.candidates.length; i++) {
      const mesh = this.candidates[i], cachedBox = this.candidateBounds[i];
      let visible = true;
      for (let p: THREE.Object3D | null = mesh; p; p = p.parent) {
        if (!p.visible) { visible = false; break; }
      }
      if (!visible) continue;
      const box = !cachedBox ? null : this.cachedRevision >= 0
        ? cachedBox
        : this.boxScratch.copy(cachedBox).applyMatrix4(mesh.matrixWorld);
      if (!box || box.containsPoint(ray.origin) ||
          (ray.intersectBox(box, this.rayHitScratch) && this.rayHitScratch.distanceToSquared(ray.origin) <= farSq)) {
        const hit = this.marketOcclusion.intersects(mesh, this.raycaster);
        if (hit === undefined) this.filtered.push(mesh);
        else if (hit) this.desired.add(mesh);
      }
    }
    this.raycaster.intersectObjects(this.filtered, false, this.hitsScratch);

    for (let i = 0; i < this.hitsScratch.length; i++) {
      const hitObj = this.hitsScratch[i].object;
      if (hitObj instanceof THREE.Mesh) {
        this.desired.add(hitObj);
      }
    }

    for (const mesh of this.desired) {
      this.beginFade(mesh);
    }
    for (const mesh of this.occluding) {
      if (!this.desired.has(mesh)) {
        mesh.userData.__sideOccRestoring = true;
      }
    }
  }

  /** Pulihkan seluruh material yang sedang dipudarkan & bersihkan referensi scene. */
  public restoreAll(): void {
    for (const mesh of this.occluding) {
      const orig = mesh.userData.__sideOccOrigMat as THREE.Material | undefined;
      if (orig) {
        mesh.material = orig;
      }
      mesh.userData.__sideOccRestoring = false;
    }
    this.occluding.clear();
    this.desired.clear();
    // A hit retains its mesh and parent scene even when no new raycast runs.
    this.hitsScratch.length = 0;
    this.filtered.length = 0;
  }

  /**
   * Lepas referensi & dispose seluruh klon material fade milik `scene` saat di-dispose,
   * termasuk bila pemain sempat mengunjungi zona samping lain (`cachedScene !== scene`).
   */
  public clearForScene(scene: THREE.Scene): void {
    if (this.cachedScene === scene) {
      this.restoreAll();
      this.candidates.length = 0;
      this.candidateBounds.length = 0;
      this.filtered.length = 0;
      this.hitsScratch.length = 0;
      this.cachedRevision = -1;
      this.cachedScene = null;
    }
    scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const orig = obj.userData.__sideOccOrigMat as THREE.Material | undefined;
      const fade = obj.userData.__sideOccFadeMat as THREE.Material | undefined;
      if (orig && obj.material === fade) {
        obj.material = orig;
      }
      if (fade) {
        fade.dispose();
        delete obj.userData.__sideOccFadeMat;
      }
      delete obj.userData.__sideOccOrigMat;
      delete obj.userData.__sideOccRestoring;
    });
  }
}
