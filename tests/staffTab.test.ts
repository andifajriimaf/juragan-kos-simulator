import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { renderStaffApp } from '../src/ui/phone/staffTab.ts';

test('Staf menampilkan syarat rekrut lalu menghitung gaji sesuai kontrak yang aktif', () => {
  const st = createInitialState();
  const locked = renderStaffApp(st);
  assert.match(locked, /0 staf aktif/);
  assert.match(locked, /id="phone-hire-staff"\s+disabled/);
  assert.match(locked, /id="phone-hire-laundry-staff"\s+disabled/);
  assert.doesNotMatch(locked, /data-staff-salary/);
  st.staffHired = true;
  st.staffSalary = { ujang: 480_000, rini: 520_000 };
  st.laundryStaffHired = true;
  assert.match(renderStaffApp(st), /<strong>Rp 480\.000<\/strong>/);
  st.sideBusiness = 'laundry';
  st.staffSalaryNegotiatedDay = { ujang: st.day };
  const active = renderStaffApp(st);
  assert.match(active, /2 staf aktif/);
  assert.match(active, /<strong>Rp 1\.000\.000<\/strong>/);
  assert.match(active, /data-staff-automation="ujangAutoMaintain"/);
  assert.match(active, /data-staff-automation="riniAutoLaundry"/);
  assert.match(active, /data-staff-salary="ujang" data-staff-offer="\d+" disabled/);
  assert.match(active, /data-staff-salary="rini" data-staff-offer="\d+">/);
});

test('Tunggakan gaji dibayar sekali dari rincian dan hanya jika saldo cukup', () => {
  const st = createInitialState();
  assert.ok(st.risk);
  st.staffHired = st.laundryStaffHired = true;
  st.sideBusiness = 'laundry';
  st.risk.unpaidStaffSalary = 950_000;
  st.money = 949_999;
  const html = renderStaffApp(st);
  assert.equal(html.match(/data-pay-staff-arrears/g)?.length, 1);
  assert.match(html, /data-pay-staff-arrears="1" disabled/);
  st.money += 1;
  assert.match(renderStaffApp(st), /data-pay-staff-arrears="1">Lunasi/);
});
