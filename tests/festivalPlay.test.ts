import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { getSeasonalFestivalForDay } from '../src/story/events.ts';
import { awardStamp, festivalBoard } from '../src/story/festivalPlay.ts';
import { renderRt04FestivalCalendarCard } from '../src/ui/phone/calendarTab.ts';

test('Tanam bunga sesuai contoh tanpa batas waktu', () => {
  const b = festivalBoard('spring');
  assert.ok(!b.view().done);
  const pattern = b.view().goal.split('　');
  pattern.forEach((label,i) => {
    for (let n = 0; n < 4 && b.view().tiles[i].label !== label; n++) b.tap(i);
  });
  assert.ok(b.view().done);
  const result = b.view();
  b.tap(0);
  assert.deepEqual(b.view(), result);
});

test('Pasangan 17-an tidak bisa menang dengan menyentuh kartu yang sama', () => {
  const b = festivalBoard('summer');
  b.tap(0); b.tap(0);
  assert.equal(b.view().tiles[0].locked,false);
  for (let i=0;i<8;i++) {
    for (let j=i+1;j<8 && !b.view().tiles[i].locked;j++) {
      if (b.view().tiles[j].locked) continue;
      b.tap(i); b.tap(j);
    }
  }
  assert.ok(b.view().done);
});

test('Timbangan bisa dikurangi dan semua target dapat dicapai', () => {
  for (let n=0;n<24;n++) {
    const b = festivalBoard('autumn');
    const initial = b.view();
    b.tap(0); b.tap(0);
    assert.deepEqual(b.view(),initial);
    let remaining = Number(initial.goal.split(' ')[2]);
    for (let kg=8;kg>0;kg--) {
      if (kg>remaining) continue;
      b.tap(initial.tiles.findIndex(t=>t.label.includes(kg+' kg')));
      remaining-=kg;
    }
    assert.ok(b.view().done);
  }
});

test('Wedang meminta tiga gelas dan tidak menghapus kemajuan saat salah', () => {
  const b = festivalBoard('winter');
  for(let cup=0;cup<3;cup++) {
    const {goal,tiles} = b.view();
    const recipe = goal.split(' · ')[1].split(' → ').map(name=>tiles.findIndex(t=>t.label===name));
    b.tap(recipe[0]); b.tap(recipe[0]);
    assert.match(b.view().goal,/✓/);
    b.tap(recipe[1]); b.tap(recipe[2]);
  }
  assert.ok(b.view().done);
});

test('Cap hanya sekali per festival, persisten di save dan dapat diperoleh lagi tahun berikutnya', () => {
  let st = createInitialState();
  for (const day of [7,17,27,37,47]) {
    st.day=day;
    const event=getSeasonalFestivalForDay(day)!;
    const sp=ensureStoryProgress(st);
    assert.equal(awardStamp(st,event.seasonCycleKey),false);
    (sp.seenSeasonalFestivals??=[]).push(event.seasonCycleKey);
    assert.equal(awardStamp(st,event.seasonCycleKey),true);
    st=migrateSave(JSON.stringify(st))!;
    assert.equal(awardStamp(st,event.seasonCycleKey),false);
    assert.equal(st.story?.seenSeasonalFestivals?.length,Math.ceil(day/10));
    st.day++;
    assert.equal(awardStamp(st,event.seasonCycleKey),false);
  }
  assert.equal(Object.keys(st.story!.festivalStamps!).length,4);
  assert.equal(renderRt04FestivalCalendarCard(st).match(/Cap terkumpul/g)?.length,4);
  assert.match(renderRt04FestivalCalendarCard(st),/9 hari lagi → .*Lomba 17-an/);
});
