import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { WhatsAppMessage } from '../src/types.ts';
import { getWaQuickReplies } from '../src/ui/phone/whatsAppTab.ts';

function waMsg(text: string, extra: Partial<WhatsAppMessage> = {}): WhatsAppMessage {
  return {
    id: 'm1',
    roomIndex: 0,
    roomId: 101,
    senderName: 'Dimas',
    senderRole: 'Mahasiswa Skripsi',
    avatarUrl: '',
    day: 4,
    timeLabel: '21.35',
    text,
    read: false,
    ...extra,
  };
}

test('balasan cepat follow-up nego sewa tidak memakai balasan "sudah tepat waktu"', () => {
  const replies = getWaQuickReplies(
    waMsg(
      'Waduh lumayan berat sih Juragan, tapi saya masih butuh banget tinggal di sini. Saya usahakan Rp 1.800.000 mulai tagihan depan ya 😔',
      { waContext: 'rent_nego_followup' }
    )
  );
  assert.equal(replies.length, 3);
  assert.ok(replies.every((r) => !/tepat waktu/i.test(r)), replies.join(' | '));
  assert.match(replies[0], /makasih|berusaha/i);
});

test('balasan cepat follow-up nego yang pamit pindah tetap bernada perpisahan', () => {
  const replies = getWaQuickReplies(
    waMsg(
      'Waduh berat banget buat kantong saya Juragan 😅 Saya lanjut sampai siklus tagihan ini selesai dulu, habis itu saya pamit pindah ya. Makasih selama ini 🙏',
      { waContext: 'rent_nego_followup' }
    )
  );
  assert.equal(replies.length, 3);
  assert.match(replies[0], /terima kasih|sukses/i);
  assert.ok(replies.every((r) => !/tepat waktu/i.test(r)));
});

test('balasan cepat info kenaikan sewa pakai konteks rent_upgrade, bukan balasan transfer', () => {
  const replies = getWaQuickReplies(
    waMsg(
      'Wah makasih banyak Juragan, Kamar 101 sekarang tambah AC! Siap, mulai tagihan depan sewanya jadi Rp 1.250.000/10 hari ya 😊',
      { waContext: 'rent_upgrade' }
    )
  );
  assert.equal(replies.length, 3);
  assert.ok(replies.every((r) => !/tepat waktu/i.test(r)), replies.join(' | '));
  assert.match(replies[0], /sama-sama|betah/i);
});

test('pesan tagihan biasa tetap mendapat balasan transfer yang sesuai', () => {
  const replies = getWaQuickReplies(waMsg('Sudah saya transfer sewa bulan ini ya'));
  assert.equal(replies.length, 3);
  assert.match(replies[0], /makasih/i);
});
