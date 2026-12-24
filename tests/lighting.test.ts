import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeLighting } from '../src/world/lighting.ts';

test('fase hari mengikuti jam: pagi, siang, sore, senja, malam', () => {
  assert.equal(computeLighting(7).phase, 'morning');
  assert.equal(computeLighting(12).phase, 'day');
  assert.equal(computeLighting(17).phase, 'evening');
  assert.equal(computeLighting(20).phase, 'dusk');
  assert.equal(computeLighting(23).phase, 'night');
  assert.equal(computeLighting(3).phase, 'night');
});

test('matahari paling terang saat siang dan paling redup saat malam', () => {
  const day = computeLighting(12);
  const night = computeLighting(23);
  assert.ok(day.sunIntensity > night.sunIntensity * 4);
  assert.ok(day.ambientIntensity > night.ambientIntensity);
  assert.ok(day.hemiIntensity > night.hemiIntensity);
});

test('lampu teras menyala sore/malam dan padam saat siang', () => {
  assert.equal(computeLighting(12).nightLampIntensity, 0);
  assert.ok(computeLighting(18).nightLampIntensity > 0);
  assert.equal(computeLighting(23).nightLampIntensity, 8.5);
  assert.ok(computeLighting(23).haloOpacity > 0);
});

test('jendela hangat & bohlam teras menyala saat gelap atau hujan', () => {
  assert.equal(computeLighting(12).cozyGlow, 0);
  assert.ok(computeLighting(20).cozyGlow > 0);
  assert.ok(computeLighting(12, true).cozyGlow > 0);
  assert.equal(computeLighting(12).bulbGlow, 0.35);
  assert.equal(computeLighting(12, true).bulbGlow, 1.22);
});

test('hujan meredupkan matahari dan menyalakan lampu', () => {
  const dry = computeLighting(12);
  const rain = computeLighting(12, true);
  assert.ok(rain.sunIntensity < dry.sunIntensity);
  assert.ok(rain.nightLampIntensity >= 4.2);
  assert.equal(rain.rainMix, 0.52);
  assert.equal(dry.rainMix, 0);
});

test('kubah langit: warna siang/sore/pagi/malam dan redup saat hujan', () => {
  assert.equal(computeLighting(12).zenithHex, 0x3a8fd9);
  assert.equal(computeLighting(17).horizonHex, 0xf9a466);
  assert.equal(computeLighting(7).horizonHex, 0xffe1b8);
  assert.equal(computeLighting(23).zenithHex, 0x0b132b);
  // Siang tapi hujan: warna khusus dimatikan (null = pakai warna langit redup)
  assert.equal(computeLighting(12, true).zenithHex, null);
});

test('halo matahari redup saat malam atau hujan', () => {
  assert.equal(computeLighting(12).sunStrength, 1.0);
  assert.equal(computeLighting(12, true).sunStrength, 0.05);
  assert.equal(computeLighting(22).sunStrength, 0.05);
});

test('sudut matahari naik dari pagi ke siang lalu turun lagi', () => {
  const morning = computeLighting(7).sunAngle;
  const noon = computeLighting(12).sunAngle;
  const evening = computeLighting(18).sunAngle;
  assert.ok(noon > morning);
  assert.ok(evening > noon);
  assert.ok(Math.abs(noon - Math.PI / 2) < 1e-9);
});

test('warna ambient hangat di pagi & sore golden hour, sejuk di malam hari', () => {
  assert.equal(computeLighting(7).ambientColorHex, 0xfff3e2);
  assert.equal(computeLighting(17).ambientColorHex, 0xffdfc2);
  assert.equal(computeLighting(23).ambientColorHex, 0x3b5998);
  assert.ok(computeLighting(17.2).cozyGlow > 0);
});

test('kontras siang-malam: matahari jelas dominan, ambient & fill tipis', () => {
  const day = computeLighting(12);
  const night = computeLighting(23);
  assert.ok(day.sunIntensity > day.hemiIntensity * 2);
  assert.ok(day.ambientIntensity < day.sunIntensity * 0.2);
  assert.ok(day.fillLightIntensity < day.sunIntensity * 0.1);
  assert.ok(night.fillLightIntensity < day.fillLightIntensity);
});

test('eksposur & fog menyesuaikan: siang tidak over-bright, malam tidak gelap total', () => {
  const day = computeLighting(12);
  const night = computeLighting(23);
  assert.ok(night.exposure > day.exposure);
  assert.ok(night.exposure <= 1.4);
  assert.ok(day.exposure >= 1.0);
  assert.ok(night.fogFar < day.fogFar);
  assert.ok(night.fogNear < night.fogFar);
  assert.ok(computeLighting(18).exposure > day.exposure);
  // Hujan: fog lebih rapat & eksposur sedikit dinaikkan agar tetap terbaca
  const rain = computeLighting(12, true);
  assert.ok(rain.fogFar < day.fogFar);
  assert.ok(rain.exposure > day.exposure);
});

test('malam tetap terang bulanan: ujung jalan terbaca dari jauh, bukan hitam pekat', () => {
  const night = computeLighting(23);
  // Jarak pandang malam cukup panjang supaya ujung jalan & mulut gapura tidak tenggelam.
  assert.ok(night.fogFar >= 72, `fog malam tidak terlalu rapat (${night.fogFar})`);
  assert.ok(night.fogNear >= 26);
  // Cahaya bulan menerangi aspal & bangunan di luar lingkaran lampu jalan.
  assert.ok(night.sunIntensity >= 0.24, `bulan malam cukup terang (${night.sunIntensity})`);
  assert.ok(night.hemiIntensity >= 0.3, `langit malam tetap mengisi bayangan (${night.hemiIntensity})`);
  // Tetap lebih redup dari siang agar lampu hangat & jendela tetap mendominasi.
  assert.ok(computeLighting(12).sunIntensity > night.sunIntensity * 4);
  assert.ok(computeLighting(12).hemiIntensity > night.hemiIntensity);
});

test('transisi fase menyambung mulus: senja→malam tidak melompat di 21.00', () => {
  const before = computeLighting(20.999);
  const after = computeLighting(21.001);
  assert.ok(Math.abs(before.sunIntensity - after.sunIntensity) < 0.01);
  assert.ok(Math.abs(before.hemiIntensity - after.hemiIntensity) < 0.01);
  assert.ok(Math.abs(before.fogNear - after.fogNear) < 0.01);
  assert.ok(Math.abs(before.fogFar - after.fogFar) < 0.01);
  assert.ok(Math.abs(before.exposure - after.exposure) < 0.01);
});
