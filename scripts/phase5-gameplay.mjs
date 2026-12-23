// Dijalankan lewat server QA sementara, dalam profil Chromium sekali pakai.
// Gunakan callback produksi. Hanya gerakan minigame yang diselesaikan otomatis.
export async function checkQuickActions(game) {
  const check = (ok, message) => { if (!ok) throw Error(message); };
  game.checkStoryMilestones = () => {}; // Jangan tutupi dialog aksi dengan perayaan pembukaan blok.
  game.unlockAllForTesting('all-full');
  game.started = true;
  game.isBackgrounded = true; // Jam dan render tidak berjalan selama uji input.
  game.state.testMode = false;
  const st = game.state;
  const room = st.rooms[0];
  const tenant = room.tenant;
  const risk = game.ensureRisk();
  const chores = game.ensureDailyChores();
  const click = id => {
    game.openPhone('home');
    const btn = document.querySelector('#phone-screen-body [data-quick-action="' + id + '"]');
    check(btn && !btn.disabled, 'Tombol tidak aktif: ' + id);
    btn.click();
  };
  const done = (_title, _detail, complete) => complete();
  game.openSweepCleanMinigame = done;
  game.openWateringMinigame = done;
  game.openBrewCoffeeMinigame = done;
  st.timeOfDay = 9;
  click('sweep');
  check(chores.sweptMorning, 'Sapu gagal');
  st.timeOfDay = 16;
  click('water');
  check(chores.wateredAfternoon, 'Siram gagal');
  risk.laundrySupplies = 1;
  const before = st.money;
  click('buy_supplies');
  check(risk.laundrySupplies > 1 && st.money < before, 'Stok/saldo tidak berubah');
  room.lampBroken = true;
  const cash = st.money;
  click('bulk_maintain');
  check(!room.lampBroken && st.money < cash, 'Servis gagal');
  tenant.rentStatus = 'paid';
  tenant.nextBillDay = st.day + 1;
  click('chase_rent');
  check(tenant.lastScheduleReminderBillDay === tenant.nextBillDay &&
    st.whatsappMessages.some(m => m.roomId === room.id && m.isReminder), 'WA pengingat gagal');
  const balance = st.money;
  const previous = new Set(st.bankHistory.map(tx => tx.id));
  click('coffee');
  const choices = () => [...document.querySelectorAll('#rpg-dialogue-choices button')];
  choices().find(b => b.textContent.includes('Pilihan lain'))?.click();
  const coffee = choices().find(b => b.textContent.includes('Traktir Kopi Panas'));
  check(coffee, 'Pilihan traktir tidak muncul');
  await new Promise(resolve => setTimeout(resolve, 300)); // pelindung ketuk ganda dialog
  coffee.click();
  // Peti bonus aktivitas juga bisa cair bersamaan dengan pembayaran kopi.
  const ledger = st.bankHistory.filter(tx => !previous.has(tx.id));
  check(chores.coffeeSoldCount === 1 && ledger.some(tx => tx.amount === -5000 && tx.title.includes('Kopi')),
    'Traktir tidak tercatat');
  check(st.money === balance + ledger.reduce((sum, tx) => sum + tx.amount, 0), 'Saldo tidak cocok');
  game.openPhone('home');
  check(!document.querySelector('#phone-screen-body [data-quick-action]'), 'Aksi selesai masih ditawarkan');
  game.phone.close(true);
  return '6 aksi cepat dan kondisi kosong lulus';
}

// Uji integrasi lima fase harian pada 12 kamar. Bukan simulasi peluang menang.
// Ringkasan, render, dan penyimpanan DOM diganti dengan pemeriksaan state.
export async function checkLongRun(game, days) {
  const { advanceToNextDay } = await import('/src/ui/advanceDay.ts');
  const { performWifiInteraction } = await import('/src/ui/interactions/roomFacilities.ts');
  const { fillRoomWithDemoTenant } = await import('/src/game/testModeUnlock.ts');
  const { migrateSave, createDefaultUpgrades } = await import('/src/game/save/saveState.ts');
  const { sendRentReminderWaAction } = await import('/src/ui/interactions/rentReminderWa.ts');
  const { performBulkRoomMaintenance } = await import('/src/game/economy/roomRent.ts');
  const { ensureLeftLotGarden } = await import('/src/game/sideZone/gardenRules.ts');
  const { ensureLeftLotFishing } = await import('/src/game/sideZone/fishingRules.ts');
  const st = game.state;
  st.upgrades = createDefaultUpgrades(true, { laundry_mewah: true });
  ensureLeftLotGarden(st);
  ensureLeftLotFishing(st);
  st.money = 100_000_000;
  st.rating = 5;
  st.testMode = false;
  game.spawnFloatingFeedback = () => {};
  const host = game.advanceDayHost();
  let replacements = 0, summaries = 0, payments = 0, saves = 0;
  const noop = () => {};
  Object.assign(host, {
    syncAndSave: noop, saveChapterCheckpoint: noop, portraitImageForTenant: () => '',
    openDaySummaryModal: () => summaries++,
    openBankruptcyModal: reason => { throw Error('Hari ' + st.day + ': ' + reason); },
  });
  const collector = {
    ...host, state: st, waMsgSeq: 0, phone: { refresh: noop }, world: { spawnRoomFeedback: noop },
    toast: noop, save: noop,
  };
  for (let n = 1; n <= days; n++) {
    const day = st.day;
    if (st.wifiBroken) performWifiInteraction({
      currentState: () => st, clampRating: delta => host.clampRating(delta),
      openQuickRepairMinigame: (_, __, done) => done(), playPlayerGesture: noop,
      spawnPlayerFeedback: noop, toast: noop, syncAndSave: noop,
    });
    advanceToNextDay(host);
    if (st.day !== day + 1 || summaries !== n) throw Error('Urutan hari rusak: ' + day);
    performBulkRoomMaintenance(st);
    for (const [i, room] of st.rooms.entries()) {
      if (!room.tenant) { fillRoomWithDemoTenant({ state: st }, room); replacements++; }
      const t = room.tenant;
      if (!t) throw Error('Kamar kosong: ' + room.id + ' hari ' + st.day);
      if (t.rentStatus !== 'paid') {
        sendRentReminderWaAction(collector, i);
        if (t.rentStatus === 'paid') payments++;
      }
    }
    if (![st.money, st.rating, st.totalEarned].every(Number.isFinite)) throw Error('Angka rusak hari ' + st.day);
    if (n % 365 === 0 || n === days) {
      const restored = migrateSave(JSON.stringify(st));
      if (!restored || restored.money !== st.money || restored.day !== st.day ||
          restored.rooms.length !== 12 || !restored.leftLotGarden || !restored.leftLotFishing ||
          restored.sideBusiness !== 'laundry') throw Error('Save rusak hari ' + st.day);
      Object.assign(st, restored);
      saves++;
    }
  }
  if (!payments) throw Error('Tidak ada pembayaran');
  return { days, summaries, replacements, payments, saves, money: st.money };
}
