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
  let purchased = 0;
  phone.cb.onBuyFurniture = () => purchased++;
  try {
    st.money = 2_000_000;
    phone.open(st, 'shop');
    const buy = () => body.querySelector('[data-shop-buy="meja_bagus"]');
    check(buy() && !buy().disabled, 'Item preview tidak tersedia');
    const product = buy().closest('details');
    product.querySelector('summary').click();
    check(product.open && buy().offsetHeight >= 44, 'Pesan furnitur tidak dapat diketuk');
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
    await waitTap();
    buy().click();
    st.money -= 1000; // harga/saldo harus dibaca ulang sebelum commit.
    body.querySelector('[data-confirm-purchase]').click();
    check(purchased === 0 && body.querySelector('[data-purchase-preview]'), 'Preview saldo kedaluwarsa tetap dieksekusi');
    body.querySelector('[data-confirm-purchase]').click();
    check(purchased === 1 && !body.querySelector('[data-purchase-preview]'), 'Konfirmasi tidak meneruskan pembelian tepat sekali');
  } finally {
    st.money = oldMoney;
    phone.cb.onBuyFurniture = oldCallback;
    phone.open(st, 'home');
  }
}
