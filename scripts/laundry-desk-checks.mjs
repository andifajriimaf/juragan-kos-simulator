import { requestLaundryWa, RINI_THREAD } from '../src/game/economy/laundryWa.ts';
import { performLaundrySignInteraction } from '../src/ui/interactions/business.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { openLaundryPanelModal, refreshLaundryPanel } from '../src/ui/modals/laundryPanelModal.ts';

export function checkLaundryDesk(check) {
  const st = createInitialState('normal');
  const l = st.laundry;
  st.money = 500_000;
  st.sideBusiness = 'laundry';
  st.laundryStaffHired = true;
  st.timeOfDay = 9;
  l.customers.push({ id: 'first', name: 'Maharani', clothesCount: 3, status: 'waiting_pickup',
    serviceTier: 'kilat', deadlineSeconds: 15, paymentMethod: 'qris' });
  Object.assign(l.machines[0], { customerName: 'Maharani', customerId: 'first', clothesCount: 3, status: 'washing', progress: 0.3 });
  l.machines[1].condition = 15;
  const body = document.getElementById('modal-body');
  const backdrop = document.getElementById('modal-backdrop');
  const title = document.getElementById('modal-title');
  const oldTitle = title.textContent;
  const tx = [];
  let chatOpened = false;
  const host = {
    currentState: () => st, ensureLaundry: () => l, elModalBody: body,
    isLaundryOpen: () => l.acceptingOrders, setLaundryPanelOpen() {}, toast() {}, syncAndSave() {},
    openRiniWa() { chatOpened = true; },
    logBankTx: (...args) => tx.push(args),
    openModal(name, html) {
      title.textContent = name;
      body.innerHTML = html;
      backdrop.classList.remove('hidden');
    },
  };
  function tap(selector) {
    const el = body.querySelector(selector);
    check(el?.offsetHeight >= 44 && !el.disabled, 'Tombol Laundry terlalu kecil ' + selector);
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    check(el.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2)), 'Tombol Laundry tertutup ' + selector);
    el.click();
    check(body.scrollWidth <= body.clientWidth + 1, 'Panel Laundry melebar ' + selector);
  }
  try {
    openLaundryPanelModal(host);
    check(body.innerText.includes('15 dtk'), 'Tenggat Kilat tidak terbaca');
    tap('nav [data-tab="machines"]');
    check(body.innerText.includes('30%') && body.innerText.includes('Perlu servis'), 'Status mesin hilang');
    body.scrollTop = body.scrollHeight;
    const top = body.scrollTop;
    l.machines[0].progress = 0.5;
    refreshLaundryPanel(body);
    check(body.innerText.includes('50%') && Math.abs(body.scrollTop - top) <= 1, 'Pembaruan mesin menggeser daftar');
    tap('nav [data-tab="manage"]');
    tap('[data-rini-wa]');
    check(!l.acceptingOrders && chatOpened, 'Kelola harus mengarah ke WA tanpa membuka Laundry');
    tap('[data-service="1"]');
    check(l.machines[1].condition === 100 && tx.length === 1 && st.money === 500_000 + tx[0][1], 'Servis tidak sesuai biaya');
    tap('nav [data-tab="customers"]');
  } finally {
    body.replaceChildren();
    title.textContent = oldTitle;
    backdrop.classList.add('hidden');
  }
}

export function checkLaundryWa(phone, body, check) {
  const st = createInitialState('normal');
  st.sideBusiness = 'laundry';
  st.timeOfDay = 8;
  const l = st.laundry;
  const board = {
    currentState: () => st, ensureLaundry: () => l, toast() {}, syncAndSave() {},
    openRiniWa() {
      requestLaundryWa(st, true);
      phone.open(st, 'wa');
      phone.openWaThread(RINI_THREAD);
    },
  };
  performLaundrySignInteraction(board);
  check(l.acceptingOrders, 'Papan tanpa staf tidak bisa membuka Laundry');
  performLaundrySignInteraction(board);
  check(!l.acceptingOrders, 'Papan tanpa staf tidak bisa menutup Laundry');
  st.laundryStaffHired = true;
  st.player.gender = 'female';
  const request = requestLaundryWa(st);
  request.read = true;
  st.whatsappMessages.push({ id: 'news', roomId: 0, roomIndex: -1, senderName: 'Pak RT',
    senderRole: 'Pengumuman', text: 'Selamat pagi', timeLabel: '08.05', day: st.day, read: false, avatarUrl: '' });
  phone.open(st, 'wa');
  check(body.querySelector('[data-mid]')?.dataset.mid === RINI_THREAD,
    'Izin yang sudah dibaca harus di atas kabar biasa yang belum dibaca');
  const tap = selector => {
    const btn = body.querySelector(selector);
    check(btn?.offsetHeight >= 44 && btn.scrollWidth <= btn.clientWidth + 1 && btn.scrollHeight <= btn.clientHeight + 1,
      'Pilihan izin Laundry terpotong ' + selector);
    btn.click();
  };
  const allow = '[data-wa-action="laundry-allow"]';
  tap('[data-mid="' + RINI_THREAD + '"]');
  check(body.innerText.includes('Mbak,') && !l.acceptingOrders, 'Membaca WA membuka Laundry atau sapaan keliru');
  tap('[data-wa-action="laundry-later"]');
  check(!l.acceptingOrders, 'Nanti tidak boleh membuka Laundry');
  performLaundrySignInteraction(board);
  check(phone.activeWaMsgId === RINI_THREAD && !l.acceptingOrders, 'Papan harus membuka WA Rini');
  tap(allow);
  check(l.acceptingOrders && !body.querySelector(allow), 'Izin buka gagal');
  st.timeOfDay = 18;
  requestLaundryWa(st);
  performLaundrySignInteraction(board);
  check(l.acceptingOrders && body.innerText.includes('Boleh tutup'), 'Papan menutup tanpa izin');
  tap(allow);
  check(!l.acceptingOrders && !body.querySelector(allow), 'Izin tutup gagal');
}
