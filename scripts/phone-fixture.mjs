import { checkPhoneAccess } from './phone-access-checks.mjs';
import { checkLaundryDesk, checkLaundryWa } from './laundry-desk-checks.mjs';
import { checkCompactApps } from './phone-compact-checks.mjs';
import { checkPhoneOperations } from './phone-operations-checks.mjs';
import { checkSlimApp } from './phone-slim-checks.mjs';
import { PHONE_THEME_KEY } from '../src/ui/phone/themeTab.ts';
import { checkPhase8bPhone } from './phase8b-phone-checks.mjs';
import '../src/ui/phone/hub.css';
import '../src/style.css';
import '../src/ui/modals/laundryDesk.css';
import { createNotificationCenter, markWaNoticesRead, pushNotification } from '../src/ui/notifications/notificationCenter.ts';
import { createPhoneCallbacks } from '../src/ui/phone/phoneCallbacks.ts';
import { JuraganPhoneUI } from '../src/ui/phone/JuraganPhoneUI.ts';
import '../src/ui/settings/accessibility.css';
import { createInitialState } from '../src/game/save/saveState.ts';
import { initCapacitorLifecycle } from '../src/native/capacitorLifecycle.ts';

const required = 'wa calendar billing rooms tugas peta bank laporan cuaca shop renovasi staf rival usaha panduan notices'.split(' ');
const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
function check(value, message) {
  if (!value) throw new Error(message);
}

window.testPhone = async (large, expectedWidth, expectedHeight) => {
  // Fixture langsung di gameplay, tanpa skrip boot yang biasanya menutup intro.
  document.getElementById('intro-overlay')?.remove();
  document.getElementById('start-overlay')?.classList.add('hidden');
  document.body.classList.toggle('text-scale-besar', large);
  const st = createInitialState('normal');
  st.whatsappMessages = [{ id: 'qa', senderName: 'Pak RT Hendra', senderRole: 'Pak RT',
    roomId: 101, roomIndex: 0, day: 1, text: 'Uji navigasi pesan', timeLabel: '07.30', avatarUrl: '' }];
  let closed = 0;
  const previousTheme = localStorage.getItem(PHONE_THEME_KEY);
  localStorage.setItem(PHONE_THEME_KEY, 'glass');
  const recipients = [];
  const notices = createNotificationCenter();
  const { onMarkWaRead, onKosChoice, onLaundryPermission } = createPhoneCallbacks({
    get state() { return phone.state; },
    markWaNoticesRead: (roomId, hasUnreadWa) => markWaNoticesRead(notices, roomId, hasUnreadWa),
    updateHUD() {}, save() {}, syncAndSave() {}, toast() {}, renderPhone: () => phone.render(),
  });
  const phone = new JuraganPhoneUI({ onSendRentReminder(i) { recipients.push(i); }, onMarkWaRead, onKosChoice, onLaundryPermission, onClose() { closed++; } });
  const body = document.getElementById('phone-screen-body');
  let back;
  const lifecycle = await initCapacitorLifecycle({
    dialogueVisible: false, modalOpen: false,
    get phoneVisible() { return phone.visible; },
    closePhone: () => phone.navigateBack(),
    openExitConfirmModal: () => { throw new Error('Back keluar dari game'); },
  }, {
    forceActive: true,
    bridge: {
      async lockLandscape() {},
      async addAppStateChangeListener() { return { remove() {} }; },
      async addBackButtonListener(callback) {
        back = callback;
        return { remove() { back = null; } };
      },
    },
  });
  try {
    phone.open(st);
    await document.fonts.ready;
    await frame();
    check(innerWidth === expectedWidth && innerHeight === expectedHeight, 'Ukuran viewport berbeda');
    const scale = getComputedStyle(document.body).getPropertyValue('--ui-text-scale');
    check(Number(scale) === (large ? 1.15 : 1), 'Skala teks tidak diterapkan');
    const device = document.getElementById('phone-device');
    const nav = device.querySelector('.phone-nav-bar');
    check(nav.offsetHeight <= (expectedHeight <= 520 ? 35 : 41), 'Navigasi HP terlalu tinggi');
    const navButtons = [...nav.querySelectorAll('.phone-nav-btn')];
    check(navButtons.length === 3 && navButtons.every(btn => btn.offsetWidth >= 44 && btn.offsetHeight >= 34),
      'Area ketuk navigasi HP terlalu kecil');
    const homeWidth = device.offsetWidth;
    check(device.offsetWidth <= device.offsetHeight * 0.65, 'Beranda HP terlalu lebar');
    const buttons = [...body.querySelectorAll('.phone-app-icon[data-app]')];
    check(!body.querySelector('.phone-app-section-title, .phone-help-link, .phone-home > .hp-tools'),
      'Beranda masih memuat judul atau tombol teks');
    check(body.querySelectorAll('.phone-app-grid .phone-app-glyph + .phone-app-label').length === 20,
      'Ikon atau nama aplikasi tidak lengkap');
    const ids = new Set(buttons.map(b => b.dataset.app));
    for (const grid of body.querySelectorAll('.phone-app-grid.hp-four')) {
      const icons = [...grid.querySelectorAll('.phone-app-icon')];
      check(icons.every(icon => icon.offsetTop === icons[0].offsetTop), 'Ikon aplikasi turun baris');
      check(icons.every(icon => icon.offsetWidth >= 44 && icon.offsetHeight >= 44), 'Area ketuk ikon terlalu kecil');
    }
    check(!ids.has('theme') && body.querySelector('.phone-home.theme-daylight'), 'Tema HP belum dinonaktifkan');
    check(localStorage.getItem(PHONE_THEME_KEY) === 'glass', 'Preferensi tema lama tertimpa');
    for (const id of required) check(ids.has(id), 'Aplikasi hilang: ' + id);
    check(body.querySelector('#btn-open-phone-guide')?.offsetHeight >= 44, 'Tombol Panduan terlalu kecil');
    // Lebar font sistem berbeda antarperangkat dan runner Linux.
    const labels = body.querySelectorAll('.phone-app-label');
    const checkLabels = () => {
      for (const label of labels) {
        const style = getComputedStyle(label);
        const info = label.innerText + ' (' + style.fontFamily + ', ' + label.clientWidth + 'px)';
        check(label.innerText.trim() && parseFloat(style.fontSize) >= 10 &&
          label.offsetHeight <= Math.ceil(parseFloat(style.lineHeight)) + 1,
          'Label kosong, terlalu kecil atau patah baris: ' + info);
        check(label.clientWidth && label.scrollWidth <= label.clientWidth + 1 &&
          label.scrollHeight <= label.clientHeight + 1, 'Label terpotong: ' + info);
      }
    };
    checkLabels();
    for (const label of labels) label.style.fontFamily = '"DejaVu Sans", system-ui, sans-serif';
    checkLabels();
    for (const label of labels) label.style.removeProperty('font-family');
    for (const id of ids) {
      const button = body.querySelector(`.phone-app-icon[data-app="${id}"]`);
      check(button?.offsetWidth && button.offsetHeight, 'Ikon tersembunyi: ' + id);
      button.scrollIntoView({ block: 'center', behavior: 'instant' });
      await frame();
      const rect = button.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      check(hit && button.contains(hit), 'Ikon terhalang: ' + id);
      hit.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      await frame();
      check(phone.activeTab === id && !body.querySelector('.phone-app-grid') &&
        body.innerText.trim().length >= 10, 'Layar gagal dibuka: ' + id);
      check(body.scrollWidth <= body.clientWidth + 1, 'Isi melebar keluar layar: ' + id);
      check(device.offsetWidth === homeWidth && !device.classList.contains("phone-landscape"), "Bingkai HP melebar di " + id);
      checkSlimApp(id, device, body, check);
      for (const text of body.querySelectorAll('.slim-room .slim-copy b, .agenda-list .agenda-copy')) {
        check(text.scrollWidth <= text.clientWidth + 1 && text.scrollHeight <= text.clientHeight + 1,
          'Teks kamar atau tugas terpotong: ' + text.innerText);
      }
      for (const summary of body.querySelectorAll('.agenda-body > details.hp-card > summary')) {
        check(summary.offsetHeight >= 44, 'Area ketuk kecil: ' + summary.innerText);
      }
      const tip = body.querySelector('.phone-ctx-tip');
      if (tip) {
        const sheet = tip.closest('.agenda-sheet');
        if (sheet) sheet.open = true;
        const fold = tip.closest('.phone-tip-section');
        check(fold.querySelector('summary').offsetHeight >= 44, 'Tips terlalu kecil di ' + id);
        fold.open = true;
        check(tip.querySelector('.phone-ctx-tip-btn')?.offsetHeight >= 44, 'Tombol Paham terlalu kecil di ' + id);
        const scroll = tip.closest('.agenda-panel, .phone-scroll-body, .wa-list, .wa-thread');
        check(scroll && scroll.clientHeight >= 44 && scroll.scrollWidth <= scroll.clientWidth + 1,
          'Tips atau area gulir terpotong: ' + id);
        fold.open = false;
        if (sheet) sheet.open = false;
      }
      document.getElementById('phone-nav-back').click();
      check(phone.visible && phone.activeTab === 'home', 'Gagal kembali: ' + id);
    }
    // Phase 8A: prioritas beranda, refresh dan kembali ke layar tanpa kehilangan filter.
    const appOrder = [...body.querySelectorAll('.phone-app-icon[data-app]')].map(el => el.dataset.app);
    check(appOrder.slice(0,4).join(',') === 'wa,billing,rooms,tugas', 'Aplikasi utama tidak berada di depan');
    body.querySelector('.phone-app-icon[data-app="rooms"]').click();
    const search = body.querySelector('[data-hp-filter="room"]');
    check(search, 'Pencarian kamar hilang');
    search.value = 'tidak-ada-kamar';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    search.focus();
    search.setSelectionRange(2, 6);
    phone.refresh(st);
    const refreshed = body.querySelector('[data-hp-filter="room"]');
    check(refreshed.value === search.value && document.activeElement === refreshed &&
      refreshed.selectionStart === 2 && refreshed.selectionEnd === 6, 'Fokus atau filter hilang saat refresh');
    check([...body.querySelectorAll('[data-room-card]')].every(el => el.hidden), 'Filter kamar tidak diterapkan ulang');
    document.getElementById('phone-home-bar').click();
    body.querySelector('.phone-app-icon[data-app="rooms"]').click();
    check(body.querySelector('[data-hp-filter="room"]').value === search.value, 'Filter hilang saat kembali ke kamar');
    document.getElementById('phone-home-bar').click();
    body.querySelector('.phone-app-icon[data-app="tugas"]').click();
    body.querySelector('[data-task-view="story"]').click();
    const story = body.querySelector('[data-phone-section="story"]');
    story.open = true;
    phone.refresh(st);
    check(body.querySelector('[data-phone-section="story"]').open, 'Bagian cerita menutup saat refresh');
    document.getElementById('phone-home-bar').click();
    body.querySelector('.phone-app-icon[data-app="tugas"]').click();
    check(body.querySelector('[data-phone-section="story"]').open, 'Bagian cerita menutup saat kembali');
    document.getElementById('phone-home-bar').click();
    // Phase 8C: pencarian chat, pencarian dan pengurutan mutasi.
    body.querySelector('.phone-app-icon[data-app="wa"]').click();
    const waSearch = body.querySelector('[data-hp-filter="waquery"]');
    waSearch.value = 'Hendra navigasi';
    waSearch.dispatchEvent(new Event('input', { bubbles: true }));
    check([...body.querySelectorAll('[data-wa-search]')].some(el => !el.hidden), 'Cari WA gagal menemukan chat');
    waSearch.value = 'tidak-ada-pesan';
    waSearch.dispatchEvent(new Event('input', { bubbles: true }));
    check([...body.querySelectorAll('[data-wa-search]')].every(el => el.hidden) &&
      !body.querySelector('[data-hp-empty]').hidden, 'Cari WA tidak menyaring chat');
    document.getElementById('phone-home-bar').click();
    // Aplikasi agenda mengikuti lebar beranda, juga saat panel dibuka dan ditutup.
    const checkSlim = () => check(!device.classList.contains('phone-landscape') && device.offsetWidth === homeWidth,
      'Lebar aplikasi berubah: ' + phone.activeTab);
    body.querySelector('.phone-app-icon[data-app="tugas"]').click();
    checkSlim();
    body.querySelector('[data-task-view="daily"]').click();
    const tasks = body.querySelectorAll('.agenda-list > details > summary');
    check(tasks.length === 3 && !body.querySelector('[data-task="coffee"]'), 'Daftar tugas inti tidak sesuai');
    check([...tasks].every(el => el.offsetHeight >= 44), 'Kartu tugas terlalu kecil');
    tasks[0].click();
    check(body.querySelector('.agenda-sheet[open] [data-pin-task="sweep"]')?.offsetHeight >= 44, 'Lacak tugas tidak terbuka');
    back();
    check(phone.activeTab === 'tugas' && !body.querySelector('.agenda-sheet[open]'), 'Back rincian tugas gagal');
    back();
    body.querySelector('.phone-app-icon[data-app="calendar"]').click();
    checkSlim();
    check(body.querySelectorAll('.cal-grid [data-cal-date]').length === 30, 'Tanggal tidak lengkap');
    const dates = [...body.querySelectorAll('.cal-grid [data-cal-date]')];
    check(dates.every(el => el.offsetHeight >= 44 && el.offsetWidth >= 44), 'Tanggal terlalu kecil');
    for (const index of [0, 29, 14]) {
      const date = dates[index];
      date.scrollIntoView({ block: 'center', behavior: 'instant' });
      const rect = date.getBoundingClientRect();
      check(date.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)),
        'Tanggal tertutup agenda: ' + date.dataset.calDate);
    }
    dates[14].click();
    body.querySelector('.agenda-body > details > summary').click();
    check(body.querySelector('.agenda-sheet[open] .agenda-panel')?.innerText.includes('Inspeksi Pak RT Hendra'),
      'Agenda tidak mengikuti tanggal');
    body.querySelector('.agenda-sheet[open] .agenda-close').click();
    back();
    st.bankHistory = [
      { id: 'c1', day: 1, title: 'Sewa uji', amount: 500000, category: 'sewa' },
      { id: 'c2', day: 1, title: 'Belanja uji', amount: -10000, category: 'belanja' },
    ];
    body.querySelector('.phone-app-icon[data-app="bank"]').click();
    checkSlim();
    for (const tab of ['keuangan', 'pinjaman', 'mutasi']) {
      const entry = body.querySelector('[data-bank-tab="' + tab + '"]');
      check(entry?.offsetHeight >= 44, 'Menu Bank tidak tersedia: ' + tab);
      entry.click();
      checkSlim();
      check(phone.bankTab === tab && body.querySelector('[data-bank-tab="ringkasan"]'), 'Gagal membuka ' + tab);
      if (tab !== 'mutasi') back();
    }
    body.querySelector('.agenda-search summary').click();
    const flow = body.querySelector('[data-hp-filter="flow"]');
    flow.value = 'in';
    flow.dispatchEvent(new Event('change', { bubbles: true }));
    check(body.querySelector('[data-flow="out"]').hidden && !body.querySelector('[data-flow="in"]').hidden,
      'Filter pemasukan gagal');
    flow.value = '';
    flow.dispatchEvent(new Event('change', { bubbles: true }));
    back();
    check(phone.bankTab === 'mutasi' && !body.querySelector('.agenda-sheet[open]'), 'Back filter Mutasi gagal');
    const sort = body.querySelector('[data-hp-filter="txsort"]');
    sort.value = 'amount';
    sort.dispatchEvent(new Event('change', { bubbles: true }));
    check(body.querySelector('[data-flow]').dataset.txAmount === '500000', 'Urutkan mutasi gagal');
    const txSearch = body.querySelector('[data-hp-filter="txquery"]');
    txSearch.value = 'belanja uji';
    txSearch.dispatchEvent(new Event('input', { bubbles: true }));
    check([...body.querySelectorAll('[data-flow]')].filter(el => !el.hidden).length === 1 &&
      !body.querySelector('[data-flow="out"]').hidden, 'Cari mutasi gagal');
    document.getElementById('phone-home-bar').click();
    // Modal panjang harus menggulir isi, dengan tombol tutup tetap terlihat.
    if (expectedHeight <= 520) {
      const backdrop = document.getElementById('modal-backdrop');
      const modalBody = document.getElementById('modal-body');
      const modalClose = document.getElementById('modal-close');
      modalBody.innerHTML = Array.from({length: 30}, (_, i) => `<p>Baris pengaturan ${i + 1}</p>`).join('');
      backdrop.classList.remove('hidden');
      await frame();
      // uiPopIn starts at scale(.96); measure the usable modal after its 200ms entry animation.
      // A bounding rect during the transition is not the physical CSS touch target.
      const modalBox = document.getElementById('modal-box');
      await Promise.all(modalBox.getAnimations().map(animation => animation.finished.catch(() => {})));
      await frame();
      const closeRect = modalClose.getBoundingClientRect();
      check(closeRect.height >= 44 && closeRect.top >= 0 && closeRect.bottom <= expectedHeight,
        `Tombol tutup modal terpotong atau terlalu kecil: height=${closeRect.height.toFixed(2)}, top=${closeRect.top.toFixed(2)}, bottom=${closeRect.bottom.toFixed(2)}, viewport=${expectedHeight}`);
      check(modalBody.scrollHeight > modalBody.clientHeight, 'Modal panjang tidak dapat digulir');
      modalBody.scrollTop = modalBody.scrollHeight;
      check(modalBody.scrollTop > 0, 'Isi modal tidak dapat digulir');
      backdrop.classList.add('hidden');
      modalBody.replaceChildren();
    }
    for (const tab of ['tema_kos', 'keuangan']) {
      phone.open(st, tab);
      check(body.innerText.trim().length >= 10 && !body.querySelector('.phone-app-grid'), 'Tab kosong: ' + tab);
      document.getElementById('phone-home-bar').click();
    }
    await checkPhase8bPhone(phone, st, body, check);
    const identityState = createInitialState('normal');
    phone.cb.onKosFocus = createPhoneCallbacks({ state: identityState, syncAndSave() {}, toast() {} }).onKosFocus;
    phone.open(identityState, 'rooms');
    body.querySelector('.rooms-header .slim-menu > summary').click();
    body.querySelector('.kos-identity > summary').click();
    const paths = [...body.querySelectorAll('.kos-path')];
    check(paths.length === 5, 'Lima ciri khas kos');
    for (const path of paths) {
      path.querySelector('summary').click();
      const button = path.querySelector('button');
      const panel = path.closest('.slim-panel');
      check(button.offsetHeight >= 44 && button.scrollWidth <= button.clientWidth + 1 &&
        panel.scrollWidth <= panel.clientWidth + 1, 'Syarat dan prioritas kos harus muat: ' + button.dataset.kosFocus);
    }
    paths.at(-1).querySelector('button').click();
    check(identityState.kosFocus === 'keluarga' && !identityState.kosIdentity, 'Prioritas berlaku besok');
    const auto = body.querySelector('[data-kos-focus="auto"]');
    auto.closest('details').querySelector('summary').click();
    check(auto.offsetHeight >= 44, 'Kembali otomatis bisa disentuh');
    auto.click();
    check(!identityState.kosFocus, 'Prioritas kos bisa dihapus');
    delete phone.cb.onKosFocus;
    checkPhoneOperations(phone, body, check, checkSlim, back, recipients);
    checkCompactApps(phone, body, check, checkSlim, back);
    checkLaundryWa(phone, body, check);
    checkPhoneAccess(phone, body, check, back);
    const courtyard = createInitialState('normal');
    courtyard.day = 5;
    phone.open(courtyard, 'rival');
    courtyard.story.courtyard = { kind: 'gerobak', day: 5, nextDay: 8 };
    body.querySelector('[data-rival-tab="cerita"]').click();
    const offers = [...body.querySelectorAll('[data-kos-choice]')];
    check(offers.length === 2 && offers.every(b => b.offsetHeight >= 44 && b.scrollWidth <= b.clientWidth + 1), 'Pilihan kabar kos');
    const seeds = courtyard.leftLotGarden?.seedStock?.tomat ?? 0;
    offers[0].click();
    check(courtyard.leftLotGarden?.seedStock?.tomat === seeds + 2 && !body.querySelector('[data-kos-choice]'), 'Kabar kos dan bibit');
    const paintState = createInitialState('normal');
    paintState.rooms[1].tenant = {
      name: 'Sari', archetypeLabel: 'Mahasiswa',
      complaint: { id: 'qa-paint', kind: 'paint', targetPaint: 'sage', message: 'Minta cat sage', resolved: false },
    };
    phone.open(paintState, 'shop');
    phone.shopRoomIdx = 1;
    phone.shopCategory = 'dekor_cat';
    phone.render();
    const oldList = body.querySelector('.phone-shop-body');
    oldList.scrollTop = oldList.scrollHeight;
    pushNotification(notices, 'peringatan', 'WA Baru dari Sari (Kamar 102)! Ada keluhan kamar', 1000);
    phone.open(paintState, 'wa');
    check(notices.unreadImportant, 'Membuka daftar WA menandai keluhan sudah dibaca');
    phone.shopRoomIdx = 0;
    body.querySelector('[data-mid]').click();
    check(!notices.unreadImportant, 'Titik merah HP masih aktif setelah chat keluhan dibaca');
    body.querySelector('[data-wa-action="shop"]').click();
    await frame();
    const list = body.querySelector('.phone-shop-body').getBoundingClientRect();
    const chip = body.querySelector('[data-shop-paint="sage"].shop-requested').getBoundingClientRect();
    check(chip.height > 0 && chip.top + chip.height / 2 >= list.top && chip.top + chip.height / 2 <= list.bottom,
      'Buka Toko dari WA tidak menampilkan cat yang diminta');
    phone.open(st, 'home');
    body.querySelector('.phone-app-icon[data-app="wa"]').click();
    body.querySelector('[data-mid]').click();
    const thread = body.querySelector('#wa-thread-scroll');
    check(thread && thread.clientHeight >= body.clientHeight / 2, 'Ruang percakapan WA terlalu sempit');
    check(!device.classList.contains('phone-landscape') && !thread.querySelector('.phone-ctx-tip'),
      'Chat melebar atau tertutup tips');
    const more = body.querySelector('.slim-replies summary');
    more.click();
    check(body.querySelector('.slim-panel [data-wa-reply]').offsetHeight >= 44, 'Pilihan balasan tidak terlihat');
    back();
    check(!more.closest('details').open && phone.activeWaMsgId, 'Back harus menutup pilihan dahulu');
    back();
    check(body.querySelector('[data-mid]') && !phone.activeWaMsgId, 'Back WA gagal');
    back();
    check(phone.activeTab === 'home' && phone.visible, 'Back beranda gagal');
    back();
    // close() memanggil onClose seketika, tapi overlay HP baru disembunyikan setelah animasi
    // tutup 140 ms selesai — tunggu sampai hilang, lalu pastikan onClose terjadi tepat sekali.
    const closeDeadline = performance.now() + 1000;
    while (phone.visible && performance.now() < closeDeadline) await frame();
    await frame();
    check(!phone.visible && closed === 1, 'HP tidak tertutup tepat sekali');
    checkLaundryDesk(check);
    const { checkKitchen } = await import("./home-kitchen-checks.mjs");
    checkKitchen(check);
    return { count: ids.size };
  } finally {
    await lifecycle.dispose();
    phone.dispose();
    if (previousTheme === null) localStorage.removeItem(PHONE_THEME_KEY);
    else localStorage.setItem(PHONE_THEME_KEY, previousTheme);
  }
};
