import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  EMBLEM_X,
  EMBLEM_Y,
  EMBLEM_Z,
  KOS_UPGRADE_TIER_LOOKS,
  MAX_KOS_UPGRADE_TIER,
  buildUpgradeLevelEmblem,
  countKosUpgradeMilestones,
  resolveKosUpgradeTier,
  syncUpgradeLevelEmblem,
  type KosUpgradeTierStateLike,
} from '../src/world/upgradeLevelEmblem.ts';

test('6.1.2: tingkat kos naik bertahap tiap milestone upgrade & tiap tingkat punya aksen berbeda', () => {
  // Kos baru: belum ada upgrade -> Rintisan (0 bintang).
  const base: KosUpgradeTierStateLike = { upgrades: {}, kosTheme: 'klasik', exteriorPaint: 'default' };
  const t0 = resolveKosUpgradeTier(base);
  assert.equal(t0.level, 0);
  assert.equal(t0.stars, 0);
  assert.equal(t0.label, 'Kos Rintisan');

  // Dicat/tema -> Rapi.
  const painted = resolveKosUpgradeTier({ upgrades: {}, exteriorPaint: 'sage' });
  assert.equal(painted.level, 1);
  assert.equal(painted.stars, 1);
  const themed = resolveKosUpgradeTier({ upgrades: {}, kosTheme: 'minimalis' });
  assert.equal(themed.level, 1);

  // Tema + Lantai 2 -> 2 bintang.
  const floor2 = resolveKosUpgradeTier({ upgrades: { lantai_2: true }, kosTheme: 'minimalis' });
  assert.equal(floor2.level, 2);
  assert.equal(floor2.stars, 2);

  // Renovasi Fasad Mewah (dengan Lt.2) -> Megah.
  const fasad = resolveKosUpgradeTier({
    upgrades: { lantai_2: true, fasad_mewah: true },
    kosTheme: 'minimalis',
  });
  assert.equal(fasad.level, 3);
  assert.equal(fasad.stars, 3);

  // Beli Lahan Blok B -> Berkelas.
  const blokB = resolveKosUpgradeTier({
    upgrades: { lantai_2: true, fasad_mewah: true, lahan_baru: true },
  });
  assert.equal(blokB.level, 4);

  // Blok B Lt.2, Lift, atau Laundry Premium -> Kos Sultan (5 bintang).
  for (const top of [{ blok_b_lantai_2: true }, { lift: true }, { laundry_mewah: true }]) {
    const sultan = resolveKosUpgradeTier({
      upgrades: { lantai_2: true, fasad_mewah: true, lahan_baru: true, ...top },
      kosTheme: 'sultan',
    });
    assert.equal(sultan.level, MAX_KOS_UPGRADE_TIER);
    assert.equal(sultan.stars, MAX_KOS_UPGRADE_TIER);
    assert.equal(sultan.label, 'Kos Sultan');
  }

  // Semua warna aksen 6 tingkat berbeda & jumlah bintang = level.
  const accents = new Set<number>();
  for (let i = 0; i < KOS_UPGRADE_TIER_LOOKS.length; i++) {
    const look = KOS_UPGRADE_TIER_LOOKS[i];
    assert.equal(look.level, i);
    assert.equal(look.stars, i);
    accents.add(look.accentHex);
  }
  assert.equal(accents.size, MAX_KOS_UPGRADE_TIER + 1);

  // Milestone tidak pernah melewati batas 5 walau semua upgrade terpasang.
  assert.equal(
    countKosUpgradeMilestones({
      upgrades: {
        lantai_2: true,
        fasad_mewah: true,
        lahan_baru: true,
        blok_b_lantai_2: true,
        lift: true,
        laundry_mewah: true,
      },
      kosTheme: 'sultan',
      exteriorPaint: 'sage',
    }),
    MAX_KOS_UPGRADE_TIER
  );
});

test('6.1.2: emblem 5 bintang di atas plang gerbang menyala sesuai tingkat tanpa alokasi ulang', () => {
  const parent = new THREE.Group();
  const emblem = buildUpgradeLevelEmblem(parent);

  assert.equal(emblem.stars.length, 5);
  assert.equal(emblem.lastLevel, -1);
  for (const star of emblem.stars) {
    assert.equal(star.position.x > -1 && star.position.x < 1, true);
    assert.ok(Math.abs(star.position.y - EMBLEM_Y) < 1e-6);
    assert.ok(Math.abs(star.position.z - EMBLEM_Z) < 1e-6);
    assert.equal(star.material, emblem.dimMat, 'mulai semua redup');
    assert.equal(star.castShadow, false);
  }
  // Papan emblem tepat di atas bingkai plang gerbang, tidak menutupi teks plang.
  assert.equal(EMBLEM_X, 0);
  const plate = parent.children.find(
    (o) => o instanceof THREE.Mesh && (o as THREE.Mesh).geometry instanceof THREE.BoxGeometry
  ) as THREE.Mesh | undefined;
  assert.ok(plate);
  assert.ok(plate.position.y > 3.2);

  // Kos rintisan: semua bintang tetap redup, aksen abu.
  syncUpgradeLevelEmblem(emblem, { upgrades: {}, exteriorPaint: 'default' });
  assert.equal(emblem.lastLevel, 0);
  for (const star of emblem.stars) assert.equal(star.material, emblem.dimMat);
  assert.equal(emblem.litMat.color.getHex(), 0x94a3b8);

  // Naik ke tingkat 3 (Fasad Mewah): 3 bintang menyala, sisa redup.
  const tier3 = syncUpgradeLevelEmblem(emblem, {
    upgrades: { lantai_2: true, fasad_mewah: true },
    kosTheme: 'minimalis',
  });
  assert.equal(tier3.level, 3);
  assert.equal(emblem.lastLevel, 3);
  for (let i = 0; i < emblem.stars.length; i++) {
    assert.equal(emblem.stars[i].material, i < 3 ? emblem.litMat : emblem.dimMat);
  }
  assert.equal(emblem.litMat.color.getHex(), tier3.accentHex);
  assert.equal(emblem.litMat.emissive.getHex(), tier3.emissiveHex);

  // Tingkat sama tidak menulis ulang material (hemat draw call/kompilasi).
  const litBefore = emblem.litMat;
  emblem.litMat.color.setHex(0x123456);
  syncUpgradeLevelEmblem(emblem, { upgrades: { lantai_2: true, fasad_mewah: true }, kosTheme: 'minimalis' });
  assert.equal(emblem.litMat, litBefore);
  assert.equal(emblem.litMat.color.getHex(), 0x123456);

  // Semua milestone -> 5 bintang menyala.
  const sultan = syncUpgradeLevelEmblem(emblem, {
    upgrades: {
      lantai_2: true,
      fasad_mewah: true,
      lahan_baru: true,
      blok_b_lantai_2: true,
      lift: true,
    },
    kosTheme: 'sultan',
  });
  assert.equal(sultan.level, 5);
  for (const star of emblem.stars) assert.equal(star.material, emblem.litMat);
  assert.ok(emblem.litMat.emissiveIntensity >= 1);
});

test('6.1.2: emblem & sinkronisasinya terpasang di yardPropsBuilder, layoutFacadeSync, & KosWorld', async () => {
  const fs = await import('node:fs');
  const yardSrc = fs.readFileSync('src/world/yardPropsBuilder.ts', 'utf8');
  assert.ok(yardSrc.includes('buildUpgradeLevelEmblem(host.scene)'));
  const layoutSrc = fs.readFileSync('src/world/layoutFacadeSync.ts', 'utf8');
  assert.ok(layoutSrc.includes('syncUpgradeLevelEmblem(host.upgradeTierEmblem, state)'));
  const worldSrc = fs.readFileSync('src/world/KosWorld.ts', 'utf8');
  assert.ok(worldSrc.includes('upgradeTierEmblem') && worldSrc.includes('UpgradeLevelEmblemRefs'));
});
