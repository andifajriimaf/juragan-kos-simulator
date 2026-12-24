import * as THREE from 'three';
import type { ConstructionAnimation, ConstructionKind, ConstructionStartOptions } from './constructionAnimation.ts';
import { LAUNDRY_LOT } from './laundryBounds.ts';

export interface ConstructionCameraTarget {
  readonly targetX: number;
  readonly targetY: number;
  readonly targetZ: number;
  readonly radius: number;
  readonly height: number;
}

export interface ConstructionAnimTriggerHost {
  readonly scene: THREE.Scene;
  readonly construction: ConstructionAnimation;
  readonly starterWallMat: THREE.MeshStandardMaterial | null;
  readonly starterRoofMat: THREE.MeshStandardMaterial | null;
  readonly fasadMewahGroup: THREE.Group | null;
  readonly tamanMewahGroup: THREE.Group | null;
  readonly kolamMewahGroup: THREE.Group | null;
  readonly rakSepatuGroup: THREE.Group | null;
  readonly dispenserGroup: THREE.Group | null;
  readonly secondFloorGroup: THREE.Group | null;
  readonly roofGroup: THREE.Group | null;
  readonly blockBSecondFloorGroup: THREE.Group | null;
  readonly blockBRoof: THREE.Group | null;
  readonly elevatorGroup: THREE.Group | null;
  readonly sideBusinessGroup: THREE.Group | null;
  readonly blockBGroup: THREE.Group | null;
}

/**
 * Memulai animasi konstruksi / renovasi untuk jenis upgrade tertentu dan
 * mengembalikan target kamera fokus untuk cutscene singkatnya.
 */
export function triggerConstructionAnimation(
  host: ConstructionAnimTriggerHost,
  kind: ConstructionKind,
  durationSec?: number
): ConstructionCameraTarget {
  // Samakan durasi FX 3D dengan banner progres saat pemanggil memberi durasi khusus.
  const startConstruction: ConstructionAnimation['start'] = (scene, k, target, roof, anchorY, centerX, opts) => {
    const resolved: ConstructionStartOptions | undefined =
      durationSec === undefined ? opts : { ...opts, duration: durationSec };
    host.construction.start(scene, k, target, roof, anchorY, centerX, resolved);
  };
  if (kind === 'cat_bangunan') {
    startConstruction(host.scene, kind, null, null, 0, 0, {
      centerZ: -4.35,
      halfW: 6.55,
      scafH: 3.35,
      duration: 3.2,
      scanColor: host.starterWallMat?.color ? host.starterWallMat.color.getHex() : 0xfde68a,
    });
    return { targetX: 0, targetY: 2.0, targetZ: -3.4, radius: 13.5, height: 4.8 };
  }
  if (kind === 'fasad_mewah') {
    startConstruction(host.scene, kind, host.fasadMewahGroup, null, 0, 0, {
      centerZ: -1.5,
      halfW: 6.65,
      scafH: 3.45,
      duration: 3.4,
    });
    return { targetX: 0, targetY: 2.2, targetZ: -2.2, radius: 14.5, height: 5.2 };
  }
  if (kind === 'tema_kos') {
    startConstruction(host.scene, kind, null, null, 0, 0, {
      centerZ: -4.35,
      halfW: 6.55,
      scafH: 3.35,
      duration: 2.6,
      scanColor: host.starterRoofMat?.color ? host.starterRoofMat.color.getHex() : 0xf59e0b,
    });
    return { targetX: 0, targetY: 2.1, targetZ: -3.2, radius: 13.8, height: 4.9 };
  }
  if (kind === 'taman_mewah') {
    startConstruction(host.scene, kind, host.tamanMewahGroup, null, 0, -4.3, {
      centerZ: 1.35,
      halfW: 2.2,
      scafH: 2.1,
      duration: 3.0,
    });
    return { targetX: -4.3, targetY: 1.2, targetZ: 1.35, radius: 8.6, height: 4.2 };
  }
  if (kind === 'kolam_mewah') {
    startConstruction(host.scene, kind, host.kolamMewahGroup, null, 0, 7.45, {
      centerZ: 1.65,
      halfW: 2.4,
      scafH: 2.4,
      duration: 3.4,
    });
    return { targetX: 7.45, targetY: 1.4, targetZ: 1.65, radius: 9.8, height: 4.8 };
  }
  if (kind === 'rak_sepatu') {
    startConstruction(host.scene, kind, host.rakSepatuGroup, null, 0, 0, {
      centerZ: -2.2,
      halfW: 4.8,
      scafH: 1.9,
      duration: 2.4,
    });
    return { targetX: 0, targetY: 1.2, targetZ: -2.2, radius: 10.5, height: 4.0 };
  }
  if (kind === 'dispenser_bersama') {
    startConstruction(host.scene, kind, host.dispenserGroup, null, 0, 5.4, {
      centerZ: -2.6,
      halfW: 1.4,
      scafH: 2.0,
      duration: 2.4,
    });
    return { targetX: 5.4, targetY: 1.2, targetZ: -2.6, radius: 7.5, height: 3.6 };
  }
  if (kind === 'fasilitas') {
    startConstruction(host.scene, kind, null, null, 0, 0, {
      centerZ: -3.2,
      halfW: 5.6,
      scafH: 3.2,
      duration: 2.4,
      scanColor: 0x94a3b8,
    });
    return { targetX: 0, targetY: 2.0, targetZ: -2.8, radius: 12.6, height: 4.6 };
  }
  if (kind === 'yard_decor') {
    startConstruction(host.scene, kind, null, null, 0, 0, {
      centerZ: 2.4,
      halfW: 4.2,
      scafH: 2.2,
      duration: 2.4,
      scanColor: 0xfacc15,
    });
    return { targetX: 0, targetY: 1.4, targetZ: 2.2, radius: 10.5, height: 4.4 };
  }
  if (kind === 'lantai_2') {
    startConstruction(host.scene, kind, host.secondFloorGroup, host.roofGroup, 3.18, 0, {
      centerZ: -4.35,
      halfW: 6.55,
      scafH: 3.35,
    });
    return { targetX: 0, targetY: 4.5, targetZ: -4.35, radius: 15.5, height: 8.8 };
  }
  if (kind === 'blok_b_lantai_2') {
    startConstruction(host.scene, kind, host.blockBSecondFloorGroup, host.blockBRoof, 3.18, 14.5, {
      centerZ: -4.35,
      halfW: 6.55,
      scafH: 3.35,
    });
    return { targetX: 14.5, targetY: 4.5, targetZ: -4.35, radius: 16.0, height: 9.0 };
  }
  if (kind === 'lift') {
    startConstruction(host.scene, kind, host.elevatorGroup, null, 0, 7.25, {
      centerZ: -4.05,
      halfW: 2.1,
      scafH: 6.1,
    });
    return { targetX: 7.25, targetY: 3.2, targetZ: -4.05, radius: 11.5, height: 6.8 };
  }
  if (kind === 'laundry') {
    startConstruction(host.scene, kind, host.sideBusinessGroup, null, 0, 19.65, {
      centerZ: 2.55,
      halfW: 2.8,
      scafH: 3.2,
    });
    return { targetX: 19.65, targetY: 1.8, targetZ: 2.55, radius: 10.5, height: 5.6 };
  }
  if (kind === 'laundry_mewah') {
    startConstruction(
      host.scene,
      kind,
      host.sideBusinessGroup,
      null,
      0,
      LAUNDRY_LOT.centerX,
      {
        centerZ: LAUNDRY_LOT.centerZ,
        halfW: 4.6,
        scafH: 4.2,
      }
    );
    return {
      targetX: LAUNDRY_LOT.centerX,
      targetY: 2.4,
      targetZ: LAUNDRY_LOT.centerZ,
      radius: 14.0,
      height: 7.4,
    };
  }
  // lahan_baru (Blok B)
  startConstruction(host.scene, kind, host.blockBGroup, null, 0, 14.5, {
    centerZ: -4.35,
    halfW: 6.55,
    scafH: 3.35,
  });
  return { targetX: 14.5, targetY: 2.2, targetZ: -4.35, radius: 16.0, height: 8.4 };
}
