import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KOS_UPGRADE_TIER_LOOKS,
  MAX_KOS_UPGRADE_TIER,
  countKosUpgradeMilestones,
  resolveKosUpgradeTier,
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

test('gerbang tidak membuat atau memperbarui papan bintang', async () => {
  const { readFileSync } = await import('node:fs');
  for (const file of ['yardPropsBuilder', 'layoutFacadeSync', 'KosWorld']) {
    assert.doesNotMatch(readFileSync('src/world/' + file + '.ts', 'utf8'), /upgradeTierEmblem|UpgradeLevelEmblem/);
  }
});
