import { upgradePurchasePreview } from '../src/ui/phone/purchasePreview.ts';

// Dipakai fixture HP landscape untuk menguji interaksi nyata dengan event delegation.
export async function checkPhase8bPhone(phone, st, body, check) {
  const waitTap = () => new Promise(resolve => setTimeout(resolve, 300));
  // Pastikan favorit tersimpan pada render ulang, bukan sekadar ikon bintang.
  phone.open(st, 'tugas');
  const favorite = body.querySelector('[data-task-favorite="package"]');
  const before = favorite.getAttribute('aria-pressed');
  favorite.closest('details').open = true;
  favorite.click();
  check(body.querySelector('[data-task-favorite="package"]').getAttribute('aria-pressed') !== before, 'Favorit tidak berubah');
  await waitTap();
  body.querySelector('[data-task-favorite="package"]').click();
  check(body.querySelector('[data-task-favorite="package"]').getAttribute('aria-pressed') === before, 'Favorit tidak bisa dikembalikan');
  const oldMoney = st.money;
  const oldCallback = phone.cb.onBuyFurniture;
  const oldPlant = phone.cb.onBuyPlant;
  let purchased = 0;
  let delivery;
  phone.cb.onBuyFurniture = (_room, _id, mode) => { purchased++; delivery = mode; };
  try {
    st.money = 2_000_000;
    phone.open(st, 'shop');
    const buy = () => body.querySelector('[data-shop-buy="meja_bagus"]');
    check(buy() && !buy().disabled, 'Item preview tidak tersedia');
    const product = buy().closest('details');
    product.querySelector('summary').click();
    check(product.open && buy().offsetHeight >= 44, 'Pesan furnitur tidak dapat diketuk');
    const list = body.querySelector('.phone-shop-body');
    buy().scrollIntoView({ block: 'center', behavior: 'instant' });
    const top = list.scrollTop;
    buy().click();
    check(purchased === 0 && body.querySelector('[data-purchase-preview]'), 'Transaksi mahal langsung berjalan tanpa preview');
    const preview = body.querySelector('[data-purchase-preview]');
    const viewport = preview.parentElement.getBoundingClientRect();
    for (const button of preview.querySelectorAll('button')) {
      const rect = button.getBoundingClientRect();
      check(button.offsetHeight >= 44 && rect.top >= viewport.top - 1 && rect.bottom <= viewport.bottom + 1 &&
        button.scrollWidth <= button.clientWidth + 1, 'Tombol pembelian terpotong: ' + button.textContent);
    }
    check(preview.querySelector('.purchase-copy').clientHeight >= 32, 'Rincian belanja terlalu sempit');
    body.querySelector('[data-cancel-purchase]').click();
    check(!body.querySelector('[data-purchase-preview]') && purchased === 0, 'Batal transaksi tidak aman');
    check(phone.activeTab === 'shop' && Math.abs(list.scrollTop - top) <= 1 && document.activeElement === buy(),
      'Batal tidak kembali ke barang semula');
    await waitTap();
    buy().click();
    const instant = () => body.querySelector('.delivery-choices [data-delivery="instant"]');
    check(body.querySelector('[data-delivery="regular"][aria-pressed="true"]'), 'Reguler harus dipilih dulu');
    instant().click();
    check(instant().getAttribute('aria-pressed') === 'true' && purchased === 0, 'Pilih instan tidak boleh langsung membayar');
    st.money -= 1000; // harga/saldo harus dibaca ulang sebelum commit.
    body.querySelector('[data-confirm-purchase]').click();
    check(purchased === 0 && body.querySelector('[data-purchase-preview]'), 'Preview saldo kedaluwarsa tetap dieksekusi');
    body.querySelector('[data-confirm-purchase]').click();
    check(purchased === 1 && delivery === 'instant' && !body.querySelector('[data-purchase-preview]'), 'Konfirmasi tidak meneruskan pembelian tepat sekali');

    st.money = 12_345_678;
    phone.open(st, 'renovasi');
    body.querySelector('[data-renov-filter="all"]').click();
    const plant = body.querySelector('[data-buy-plant="bonsai"]');
    check(plant, 'Bonsai tidak ditemukan');
    plant.closest('details').open = true;
    let plantOrder;
    phone.cb.onBuyPlant = (kind, mode) => { plantOrder = kind + ':' + mode; };
    st.money = 90_000;
    plant.click();
    instant().click();
    check(body.querySelector('[data-confirm-purchase]').disabled && !plantOrder, 'Instan melebihi saldo');
    body.querySelector('[data-delivery="regular"]').click();
    body.querySelector('[data-confirm-purchase]').click();
    check(plantOrder === 'bonsai:regular', 'Pembelian bonsai reguler gagal');
    st.money = 12_345_678;
    const upgrade = [...body.querySelectorAll('[data-shop-upg]')]
      .filter(btn => !btn.disabled && upgradePurchasePreview(st, btn.dataset.shopUpg)).at(-1);
    check(upgrade, 'Renovasi untuk pratinjau tidak tersedia');
    const detail = upgrade.closest('details');
    if (detail) detail.open = true;
    upgrade.scrollIntoView({ block: 'center', behavior: 'instant' });
    const renovations = body.querySelector('.phone-scroll-body');
    const prevTop = renovations.scrollTop;
    upgrade.click();
    check(body.querySelector('[data-purchase-preview]'), 'Pratinjau renovasi tidak tampil');
    st.money -= 1000;
    body.querySelector('[data-confirm-purchase]').click();
    check(body.querySelector('[data-purchase-preview]'), 'Saldo renovasi tidak diperiksa ulang');
    document.getElementById('phone-nav-back').click();
    check(phone.activeTab === 'renovasi' && !body.querySelector('[data-purchase-preview]') &&
      Math.abs(renovations.scrollTop - prevTop) <= 1 && document.activeElement === upgrade,
      'Kembali setelah saldo berubah tidak memulihkan posisi renovasi');
  } finally {
    st.money = oldMoney;
    phone.cb.onBuyFurniture = oldCallback;
    phone.cb.onBuyPlant = oldPlant;
    phone.open(st, 'home');
  }
}
