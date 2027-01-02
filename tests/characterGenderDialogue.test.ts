import { readFileSync } from 'node:fs';
import { introName } from '../src/story/introNarrative.ts';
import { quaterniusOptsFromPlayer } from '../src/world/characters/playerOptions.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  TENANT_ARCHETYPES,
  LAUNDRY_CUSTOMER_POOL,
  generateProspectiveTenant,
} from '../src/data/data.ts';
import {
  SMOOTH_FEMALE_GLBS,
  SMOOTH_MALE_GLBS,
  isFemaleTenantName,
  pickDynamicTenantGlb,
  pickProspectiveGlb,
} from '../src/world/tenantModels.ts';
import {
  STREET_WALKER_POOL,
  resolveNonHumanSpeakerIcon,
  resolveStreetNpcPortraitProfile,
} from '../src/world/streetWalkers.ts';
import { CHARACTER_ARCS } from '../src/story/arcs.ts';
import type { NamedArcId } from '../src/types.ts';
import { createNamedArcTenant } from '../src/story/story.ts';
import { DILEMMA_CARDS } from '../src/story/dilemmas.ts';
import { SEASONAL_FESTIVALS, WEEKLY_EVENTS } from '../src/story/events.ts';
import { makeUniqueNpcAvatar } from '../src/ui/dialogue/npcAvatar.ts';
import { applyNpcModelToPortrait, resolveDialoguePortrait } from '../src/ui/dialogue/rpgDialogueLauncher.ts';
import type { QuaterniusCharOptions } from '../src/world/QuaterniusCharacterLoader.ts';

function basePortrait(gender?: 'male' | 'female'): QuaterniusCharOptions {
  return {
    gender: gender ?? 'male',
    outfitStyle: 'shirt',
    bodyBuild: 45,
    heightRatio: 50,
    accessory: 'none',
    skinColor: 0xe6b89c,
    hairColor: 0x1c1917,
    shirtColor: 0x3b82f6,
    pantsColor: 0x1e293b,
  };
}

describe('Character name ↔ gender ↔ 3D model consistency', () => {
  it('every name in TENANT_ARCHETYPES resolves to the exact matching gender & GLB pool', () => {
    const allMale = new Set<string>();
    const allFemale = new Set<string>();

    for (const tpl of TENANT_ARCHETYPES) {
      for (const name of tpl.namesMale) {
        allMale.add(name.toLowerCase());
        assert.equal(
          isFemaleTenantName(name),
          false,
          `Male name "${name}" (${tpl.archetype}) must NOT be classified as female`
        );
        const glb = pickDynamicTenantGlb(name, false, tpl.archetype);
        assert.ok(
          SMOOTH_MALE_GLBS.includes(glb.url),
          `Male tenant "${name}" must pick a male GLB, got ${glb.url}`
        );
      }
      for (const name of tpl.namesFemale) {
        allFemale.add(name.toLowerCase());
        assert.equal(
          isFemaleTenantName(name),
          true,
          `Female name "${name}" (${tpl.archetype}) must be classified as female`
        );
        const glb = pickDynamicTenantGlb(name, true, tpl.archetype);
        assert.ok(
          SMOOTH_FEMALE_GLBS.includes(glb.url),
          `Female tenant "${name}" must pick a female GLB, got ${glb.url}`
        );
      }
    }

    for (const name of allMale) {
      assert.equal(
        allFemale.has(name),
        false,
        `Name "${name}" must not appear in both male and female pools`
      );
    }
  });

  it('generateProspectiveTenant always keeps gender, name, hijab/cap, GLB, and SVG avatar aligned', () => {
    for (let i = 0; i < 300; i++) {
      const t = generateProspectiveTenant(i % 2 === 0);
      assert.ok(t.gender === 'male' || t.gender === 'female', `Missing gender for ${t.name}`);
      const isFemale = t.gender === 'female';

      assert.equal(
        isFemaleTenantName(t.name),
        isFemale,
        `Generated tenant "${t.name}" has gender=${t.gender} contradicting name`
      );
      assert.equal(
        isFemaleTenantName(t.name, t.hasHijab, t.gender),
        isFemale,
        `isFemaleTenantName mismatch for "${t.name}"`
      );

      if (isFemale) {
        assert.equal(t.hasCap, false, `Female tenant "${t.name}" must not spawn with male cap`);
        const glb = pickDynamicTenantGlb(t.name, true, t.archetype);
        assert.ok(SMOOTH_FEMALE_GLBS.includes(glb.url), `Female "${t.name}" got non-female GLB ${glb.url}`);
      } else {
        assert.equal(t.hasHijab, false, `Male tenant "${t.name}" must NEVER spawn with hijab`);
        const glb = pickDynamicTenantGlb(t.name, false, t.archetype);
        assert.ok(SMOOTH_MALE_GLBS.includes(glb.url), `Male "${t.name}" got non-male GLB ${glb.url}`);
      }

      // Avatar SVG must also stay consistent (starts with valid data URL)
      const svg = makeUniqueNpcAvatar(t.name, t.archetypeLabel, t.shirtColor, t.skinColor, t.gender);
      assert.ok(svg.startsWith('data:image/svg+xml'));
    }
  });

  it('all 9 named character arcs have matching gender, name, hijab/cap, and GLB pool', () => {
    const expectedGender: Record<NamedArcId, 'male' | 'female'> = {
      dimas: 'male',
      sari: 'female',
      ucok: 'male',
      rina_tono: 'female',
      mbah_darmi: 'female',
      bayu: 'male',
      anggita: 'female',
      fajar: 'male',
      lintang: 'female',
    };

    for (const arcId of Object.keys(CHARACTER_ARCS) as NamedArcId[]) {
      const t = createNamedArcTenant(arcId);
      const want = expectedGender[arcId];
      assert.equal(t.gender, want, `Arc "${arcId}" (${t.name}) should have gender=${want}`);
      assert.equal(
        isFemaleTenantName(t.name, t.hasHijab, t.gender),
        want === 'female',
        `Arc "${arcId}" (${t.name}) gender resolution mismatch`
      );
      if (want === 'male') {
        assert.equal(t.hasHijab, false, `Male arc "${arcId}" must not have hijab`);
        const glb = pickDynamicTenantGlb(t.name, false, t.archetype);
        assert.ok(SMOOTH_MALE_GLBS.includes(glb.url), `Male arc "${arcId}" got ${glb.url}`);
      } else {
        assert.equal(t.hasCap, false, `Female arc "${arcId}" must not have cap`);
        const glb = pickDynamicTenantGlb(t.name, true, t.archetype);
        assert.ok(SMOOTH_FEMALE_GLBS.includes(glb.url), `Female arc "${arcId}" got ${glb.url}`);
      }
    }
  });

  it('LAUNDRY_CUSTOMER_POOL and STREET_WALKER_POOL match name ↔ gender ↔ GLB', () => {
    for (const c of LAUNDRY_CUSTOMER_POOL) {
      assert.equal(
        isFemaleTenantName(c.name),
        c.isFemale,
        `Laundry customer "${c.name}" has isFemale=${c.isFemale} contradicting name`
      );
      if (!c.isFemale) {
        assert.equal(c.hasHijab, false, `Male laundry customer "${c.name}" must not have hijab`);
      }
    }

    for (const w of STREET_WALKER_POOL) {
      const isFemale = w.gender === 'female';
      assert.equal(
        isFemaleTenantName(w.name),
        isFemale,
        `Street walker "${w.name}" has gender=${w.gender} contradicting name`
      );
      const oppositePool = isFemale ? SMOOTH_MALE_GLBS : SMOOTH_FEMALE_GLBS;
      assert.equal(
        oppositePool.includes(w.glb),
        false,
        `Street walker "${w.name}" (${w.gender}) must not use opposite-gender GLB ${w.glb}`
      );
      const profile = resolveStreetNpcPortraitProfile(w.name);
      assert.equal(profile.gender, w.gender, `Portrait profile gender mismatch for ${w.name}`);
      assert.equal(profile.glb, w.glb, `Portrait profile GLB mismatch for ${w.name}`);
    }
  });
});

describe('Dialogue speaker ↔ portrait & non-human icon consistency', () => {
  const malePlayer = { name: 'Andi', gender: 'male' as const, useIbuKosModel: false };

  it('retains the player model when the prologue changes Pria or Wanita to Aku after Pak RT', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    const closing = main.slice(main.indexOf('private showIntroClosingMonologue()'));
    assert.match(closing.split('text: buildIntroClosingMonologueText')[0], /portrait: quaterniusOptsFromPlayer\(p\)/);
    for (const gender of ['male', 'female'] as const) {
      const player = { ...basePortrait(gender), hairStyle: 'short' as const, gender, name: gender === 'male' ? 'Pria' : 'Wanita', useIbuKosModel: false };
      const name = introName(player.name, 'Aku');
      assert.equal(name, 'Aku');
      const actor = quaterniusOptsFromPlayer(player);
      const resolved = resolveDialoguePortrait(name, 'Pemilik Kos Melati', actor, player);
      assert.equal(resolved.isBapakKos, gender === 'male');
      assert.equal(resolved.isIbuKos, gender === 'female');
      assert.equal(resolved.customGlbUrl, undefined);
      assert.equal(resolved.isPakRw, undefined);
    }
  });

  it('keeps the mounted actor even when speaker labels overlap with staff or the player', () => {
    const tenant = { ...basePortrait('female'), customGlbUrl: './models/npcs/sari.glb', customGlbHeight: 1.62 };
    for (const name of ['Mbak Rini', 'Bu Dewi', 'Pak RT Hendra', 'Andi', 'Tamu Tengah Malam']) {
      assert.deepEqual(resolveDialoguePortrait(name, 'Montir · Jam Malam', tenant, malePlayer), tenant);
    }
    const player = { ...basePortrait(), isBapakKos: true };
    assert.deepEqual(resolveDialoguePortrait('Bu Dewi', 'Pemilik Kos Melati', player, malePlayer), player);
    for (const walker of STREET_WALKER_POOL) {
      const p = applyNpcModelToPortrait(basePortrait(), {
        gender: walker.gender, glb: walker.glb, height: walker.glbHeight, tint: walker.tint,
      })!;
      const result = resolveDialoguePortrait(walker.name, walker.role, p, malePlayer);
      assert.equal(result.customGlbUrl, walker.glb);
      assert.equal(result.walkerTint, walker.tint);
    }
  });

  it('uses the same unoccupied model for a prospective tenant before the world finishes loading', () => {
    const tenant = { name: 'Ardi', archetype: 'gamer', gender: 'male' as const };
    const next = pickProspectiveGlb([{ tenant }], 'Andi', false, 'gamer');
    assert.notEqual(next.url, './models/smooth/gamer.glb');
    assert.deepEqual(next, pickDynamicTenantGlb('Andi', false, 'gamer', new Set(['./models/smooth/gamer.glb'])));
  });

  it('assigns official models even when daily events start with a street profile', () => {
    for (const [name, file] of [['Pak RT Hendra', 'pak-rt-hendra'], ['Bu Dewi', 'bu-dewi'],
      ['Kang Ujang', 'montir-staff'], ['Mbak Rini', 'laundry-staff'], ['Tamu Tengah Malam', 'tamu-malam']]) {
      assert.ok(resolveStreetNpcPortraitProfile(name).glb.endsWith('/' + file + '.glb'));
    }
  });

  it('signature NPCs always resolve to their official GLB & matching gender', () => {
    const buDewi = resolveDialoguePortrait('Bu Dewi', 'Warung Pecel', basePortrait('male'), malePlayer);
    assert.equal(buDewi.gender, 'female');
    assert.equal(buDewi.customGlbUrl, './models/smooth/bu-dewi.glb');

    const somad = resolveDialoguePortrait('Juragan Somad', 'Pemilik Kos Melati', basePortrait('female'), malePlayer);
    assert.equal(somad.gender, 'male');
    assert.equal(somad.customGlbUrl, './models/smooth/juragan-somad.glb');
    assert.notEqual(somad.isBapakKos, true);

    const pakRt = resolveDialoguePortrait('Pak RT Hendra', 'Ketua RT 04', basePortrait('female'), malePlayer);
    assert.equal(pakRt.gender, 'male');
    assert.equal(pakRt.isPakRw, true);

    const mbakRini = resolveDialoguePortrait('Mbak Rini', 'Staf Laundry', basePortrait('male'), malePlayer);
    assert.equal(mbakRini.gender, 'female');
    assert.equal(mbakRini.customGlbUrl, './models/smooth/laundry-staff.glb');

    const kangUjang = resolveDialoguePortrait('Kang Ujang', 'Penjaga & Montir Kos', basePortrait('female'), malePlayer);
    assert.equal(kangUjang.gender, 'male');
    assert.equal(kangUjang.customGlbUrl, './models/smooth/montir-staff.glb');

    const nightGuest = resolveDialoguePortrait('Tamu Tengah Malam', 'Tamu Kos', basePortrait('female'), malePlayer);
    assert.equal(nightGuest.gender, 'male');
    assert.equal(nightGuest.customGlbUrl, './models/smooth/tamu-malam.glb');
  });

  it('non-signature speakers do not accidentally hijack signature NPC portraits', () => {
    const kolega = resolveDialoguePortrait('Kolega Pak RT', 'Warga RT 04', basePortrait('male'), malePlayer);
    assert.notEqual(kolega.isPakRw, true, 'Kolega Pak RT must not hijack Pak RT Hendra model');

    const maleLaundryCust = resolveDialoguePortrait('Mas Dimas', 'Pelanggan Laundry', basePortrait('male'), malePlayer);
    assert.equal(maleLaundryCust.gender, 'male');
    assert.notEqual(
      maleLaundryCust.customGlbUrl,
      './models/smooth/laundry-staff.glb',
      'Male laundry customer must not get Mbak Rini female GLB'
    );
  });

  it('all dilemma, weekly event, and seasonal festival speakers resolve cleanly (human gender or non-human icon)', () => {
    const allSpeakers = [
      ...DILEMMA_CARDS.map((d) => ({ source: `dilemma:${d.id}`, speaker: d.speaker })),
      ...WEEKLY_EVENTS.map((e) => ({ source: `weekly:${e.id}`, speaker: e.speaker })),
      ...Object.values(SEASONAL_FESTIVALS).map((f) => ({ source: `festival:${f.id}`, speaker: f.speaker })),
    ];

    for (const { source, speaker } of allSpeakers) {
      const icon = resolveNonHumanSpeakerIcon(speaker);
      if (icon) continue;

      const profile = resolveStreetNpcPortraitProfile(speaker);
      const resolved = resolveDialoguePortrait(
        speaker,
        'Warga RT 04',
        {
          ...basePortrait(profile.gender),
          customGlbUrl: profile.glb,
          customGlbHeight: profile.glbHeight,
        },
        malePlayer
      );
      const lower = speaker.toLowerCase();
      if (/\b(bu|ibu|mbak|mbah|teh|sari|dewi|rini|nadia|intan|tini|wati|rina)\b/.test(lower)) {
        assert.equal(resolved.gender, 'female', `${source} speaker "${speaker}" must resolve to female`);
      } else if (/\b(pak|mas|bang|kang|juragan somad|mandor|raka|budi|wahyu|galih|yoga|fajar|dimas|ucok)\b/.test(lower)) {
        assert.equal(resolved.gender, 'male', `${source} speaker "${speaker}" must resolve to male`);
      }
    }
  });

  it('non-human notice/incident speakers map to thematic icons rather than human 3D models', () => {
    for (const speaker of [
      'Tagihan Provider',
      'Grup WA Kos',
      'Kejadian Darurat Kos',
      'Pos Ronda RT 04',
      'Pengumuman PLN RT 04',
      'Catatan Keuangan',
      'Berita Kampung',
    ]) {
      assert.ok(
        resolveNonHumanSpeakerIcon(speaker) !== null,
        `Non-human speaker "${speaker}" should resolve to an icon`
      );
    }
  });
});
