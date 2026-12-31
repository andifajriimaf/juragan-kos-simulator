import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { staffGoingHomeWaMessages } from '../src/game/economy/staffHomeWa.ts';

function makeState(overrides: Partial<GameState> = {}): GameState {
  const st = createInitialState();
  st.sideBusiness = 'laundry';
  st.staffHired = true;
  st.laundryStaffHired = true;
  Object.assign(st, overrides);
  return st;
}

test('Mbak Rini mengabari pulang jam 18.00 (tanpa menutup toko)', () => {
  const msgs = staffGoingHomeWaMessages(makeState(), 17, 18);
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].name, 'Mbak Rini');
  assert.match(msgs[0].text, /18\.00/);
  assert.match(msgs[0].text, /pulang/);
  assert.match(msgs[0].text, /08\.00/);
  const st = makeState();
  st.laundry!.acceptingOrders = true;
  assert.deepEqual(staffGoingHomeWaMessages(st, 17, 18), [], 'Jangan gandakan permintaan izin tutup');
  assert.equal(st.laundry?.acceptingOrders, true);
});

test('Kang Ujang mengabari pulang jam 23.00 setelah selesai jaga gerbang', () => {
  const msgs = staffGoingHomeWaMessages(makeState(), 22, 23);
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].name, 'Kang Ujang');
  assert.match(msgs[0].text, /jaga gerbang/);
  assert.match(msgs[0].text, /pulang/);
  assert.match(msgs[0].text, /06\.00/);
});

test('tidak ada WA saat jam biasa, saat mogok, atau saat Laundry tidak aktif', () => {
  assert.equal(staffGoingHomeWaMessages(makeState(), 12, 13).length, 0);
  assert.equal(staffGoingHomeWaMessages(makeState({ sideBusiness: 'none' }), 17, 18).length, 0);
  assert.equal(staffGoingHomeWaMessages(makeState({ laundryStaffHired: false }), 17, 18).length, 0);

  const strike = makeState();
  strike.risk!.staffStrikeUntilDay = strike.day;
  assert.equal(staffGoingHomeWaMessages(strike, 17, 18).length, 0);
  assert.equal(staffGoingHomeWaMessages(strike, 22, 23).length, 0);
});
