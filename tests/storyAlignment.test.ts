import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { getAvailableSideStoriesForTenant } from '../src/game/tenant/tenantStoryAudit.ts';
import { createNamedArcTenant, ensureStoryProgress, STORY_CHAPTERS } from '../src/story/story.ts';
import { letter } from '../src/ui/legacy.ts';
import type { TenantProfile } from '../src/story/tenantTopics.ts';

const chapter = (id: number) => STORY_CHAPTERS[id - 1];
const topics = (t: TenantProfile, done: string[] = []) =>
  getAvailableSideStoriesForTenant(done, t, {}, createInitialState()).map(s => s.id);

test('Narasi unik dan ringkasan level akhir mencantumkan syarat yang sebelumnya tersembunyi', () => {
  assert.equal(new Set(STORY_CHAPTERS.map(c => c.narrative)).size, 100);
  assert.equal(new Set(STORY_CHAPTERS.slice(40).map(c => c.title.replace(/^Level \d+: /, ''))).size, 60);
  for (const c of STORY_CHAPTERS.slice(40)) {
    assert.ok(c.narrative.length > 40 && c.narrative.length <= 220);
    assert.doesNotMatch(c.objectiveLabel, /undefined|Selesaikan 3 misi/);
  }
  assert.match(chapter(60).objectiveLabel, /16 penghuni/);
  assert.match(chapter(80).objectiveLabel, /5\/5 fasilitas/);
  assert.match(chapter(100).objectiveLabel, /4 Heart Event/);
});

test('Bab 45, 55, 65, 95 dan surat akhir mengikuti aktivitas yang tersedia', () => {
  assert.match(chapter(45).narrative, /sebelas kamar/);
  assert.match(chapter(55).narrative, /memanen/);
  assert.match(chapter(65).narrative, /memancing/);
  assert.match(chapter(95).narrative, /alumni/);
  const st = createInitialState();
  assert.doesNotMatch(letter(st), /sudah pindah|Bu Dewi titip nasi/);
  assert.match(letter(st), /membukakan gerbang/);
  ensureStoryProgress(st).finale = { day: 100, name: st.kosName, served: 20, alumni: 8, stories: 4 };
  assert.match(letter(st), /8 alumni/);
  for (const id of [45, 55, 65, 95]) {
    const c = chapter(id);
    assert.doesNotMatch(c.title + c.narrative, /tawaran|kenaikan upah|bagi hasil|generasi kedua/i);
  }
});

test('Profesi, tahap kuliah dan status hubungan membatasi cerita pribadi', () => {
  for (const id of ['ucok','mbah_darmi','bayu','dimas','fajar','sari','lintang','rina_tono','anggita'] as const) {
    const t = createNamedArcTenant(id);
    const ids = topics(t, ['skripsi_begadang_' + t.name]);
    assert.ok(!ids.includes('syukuran_wisuda') && !topics(t).includes('skripsi_begadang'));
    if (id === 'rina_tono') assert.ok(!ids.includes('galau_malam_minggu'));
    if (id === 'mbah_darmi' || id === 'ucok') assert.ok(!ids.includes('telat_gajian'));
    if (id === 'anggita') assert.ok(!topics({...t, storyArcDone:true}).includes('telat_gajian'));
  }
  const student = { name:'Yuni', daysStayed:10, archetype:'mahasiswa' } as const;
  assert.ok(topics(student).includes('skripsi_begadang'));
  assert.ok(topics(student,['skripsi_begadang_Yuni']).includes('syukuran_wisuda'));
  assert.ok(!topics(student).includes('telat_gajian'));
});

test('Urutan beragam untuk sembilan tokoh dan tetap sama setelah dimuat ulang', () => {
  const first = new Set<string>();
  for (const id of ['ucok','mbah_darmi','bayu','dimas','fajar','sari','lintang','rina_tono','anggita'] as const) {
    const t = createNamedArcTenant(id);
    const ids = topics(t);
    assert.deepEqual(ids, topics(JSON.parse(JSON.stringify(t))));
    first.add(ids[0]);
  }
  assert.equal(first.size, 9);
  const employee = createNamedArcTenant('sari');
  employee.daysStayed = 20;
  const next = getAvailableSideStoriesForTenant(['telat_gajian_Sari'], employee, {telat_gajian_Sari:'B'});
  assert.equal(next[0].id,'gajian_rencana_baru');
  assert.ok(!next.some(t => t.id === 'gajian_terima_kasih'));
});
