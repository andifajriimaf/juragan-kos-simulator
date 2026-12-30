import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { taskStep, activePin, togglePin, pinTarget, rewardForLevel } from '../src/game/core/questAgenda.ts';
import { renderTasksTab } from '../src/ui/phone/tasksTab.ts';
import { renderMapTab } from '../src/ui/phone/mapTab.ts';
import { recordDailyReportSnapshot } from '../src/game/core/weeklyReport.ts';
import type { GameState, TenantData } from '../src/types.ts';

test('Agenda: batas jam 14 dan reset pin',()=>{
  const s = createInitialState();
  s.timeOfDay=13+59/60;
  assert.match(taskStep(s,'sweep').hint,/1 mnt/);
  assert.equal(taskStep(s,'water').status,'Menunggu');
  togglePin(s,'sweep');
  s.timeOfDay=14;
  assert.equal(activePin(s),undefined);
  assert.equal(taskStep(s,'sweep').status,'Terlewat');
  assert.equal(taskStep(s,'water').status,'Tersedia');
  togglePin(s,'water');
  s.day++;
  assert.equal(activePin(s),undefined);
  assert.deepEqual([1,2,3,4,5,6,99].map(i=>rewardForLevel(2500,i)),[2500,3000,4000,5000,6500,7500,7500]);
});

test('Agenda tidak menawarkan kopi sekalipun ada penghuni',()=>{
  const s=createInitialState();
  s.rooms[0].tenant={name:'A', satisfaction:80} as TenantData;
  assert.doesNotMatch(renderTasksTab(s), /coffee|kopi/i);
});

test('Agenda: rute paket berubah dan nama dirender sebagai teks',()=>{
  const s=createInitialState();
  s.ojolOrder={ active:true,roomIndex:0,tenantName:'<b>Adi</b>',itemLabel:'Buku',pickedUp:false,orderType:'package' };
  togglePin(s,'package');
  assert.equal(pinTarget(s)?.label,'Gerbang Kos');
  s.ojolOrder.pickedUp=true;
  assert.equal(pinTarget(s)?.label,'Kamar '+s.rooms[0].id);
  assert.match(renderMapTab(s),/📌/);
  assert.match(renderTasksTab(s),/&lt;b&gt;Adi/);
  s.ojolOrder.placedAtDoor=true;
  assert.match(activePin(s)!.hint,/WA/);
  assert.equal(pinTarget(s),null);
  s.dailyChores={ day:s.day,codDelivered:true } as GameState['dailyChores'];
  assert.equal(activePin(s),undefined);
});

test('Agenda: rekap satu kali per hari dan kompatibilitas save lama',()=>{
  const s=createInitialState();
  s.dailyChores={day:s.day,sweptMorning:true} as GameState['dailyChores'];
  s.bankHistory=[{day:s.day,id:'1',amount:2500,category:'lainnya',title:'Bonus Kebersihan Pagi'}];
  recordDailyReportSnapshot(s);
  recordDailyReportSnapshot(s);
  assert.equal(s.dailyReportHistory!.length,1);
  assert.deepEqual(s.dailyReportHistory![0].completedTaskIds,['sweep']);
  s.day++;
  assert.match(renderTasksTab(s),/Bonus Kebersihan Pagi/);
  delete s.dailyReportHistory![0].completedTaskIds;
  assert.doesNotMatch(renderTasksTab(s), /Detail belum tercatat/);
  // Simulate a truly legacy save without either task detail field.
  delete s.dailyReportHistory![0].tasks;
  assert.match(renderTasksTab(s),/Detail belum tercatat/);
});
