---
name: koskita-character-creator
description: Buat, revisi, optimalkan, atau uji karakter humanoid Cozy 3D KosKita / Juragan Kos Simulator dengan Blender, rig V4, animasi Idle dan Walk, preview GLB, dan integrasi Three.js. Gunakan untuk pemilik kos, penghuni, warga, staf, atau NPC yang memakai rig ini.
---

# KosKita Character Creator

## Tentukan hasil

- Baca nama, peran, pakaian, referensi, tujuan dan lingkup izin dari percakapan. Pakai keputusan yang sudah disetujui. Jika hanya diminta preview, berhenti di preview. Bila diminta langsung membuat model, lanjut sampai GLB dan pemeriksaan.
- Untuk konsep baru, tampilkan depan, samping dan belakang dengan pose netral. Untuk satu batch gunakan lembar perbandingan dahulu. Bedakan gambar konsep dari render GLB. Jangan mengganti karakter yang sudah disetujui tanpa diminta.
- Gunakan proporsi dewasa stylized V4, material matte, bentuk membulat dan siluet jelas di HP. Pertahankan ciri Indonesia. Periksa rambut dari belakang, alur dari ubun-ubun sampai tengkuk, telinga dan kerah. Hindari bagian botak dan gumpalan paralel mirip jari.

## Produksi

Tetapkan K ke direktori yang berisi SKILL.md ini. Jalankan dari direktori kerja terpisah. Gunakan Blender 4.3.2, Python 3.10+ dan FFmpeg dengan H.264 untuk video. Setiap keluaran memakai direktori baru.

```bash
blender -b --python-exit-code 1 -P "$K/scripts/build.py" -- --out work/v4 --draft
python3 "$K/scripts/validate.py" work/v4/character.glb
blender -b --python-exit-code 1 -P "$K/scripts/motion.py" -- work/v4/character.glb
```

- Tanpa konfigurasi, build.py membuat ulang pemilik pria V4. Gunakan preview.png dari impor ulang dan character.mp4 (kiri Idle, kanan Walk). Hilangkan --draft untuk kualitas akhir. Gunakan --no-preview untuk varian internal. Jalankan motion.py setelah pemilihan desain.
- Untuk variasi tambahkan --config path/karakter.json sesudah --out work/nama. Contoh JSON berikut mengatur warna rambut, highlight dan volume.

```json
{"name":"Contoh","hair_volume":0.88,"colors":{"h":"312220","H":"483331","j":"293349","J":"35445F"}}
```

- Gunakan warna hex enam digit tanpa tanda pagar. h/H rambut, j/J celana, t/T lengan dan kerah, a/c sepatu dan sol, s kulit dasar. hair_volume 0.75–1.25. Wajah dan bagian depan kemeja memakai assets/atlas.png. Kunci atlas menerima path PNG 936×896 relatif terhadap file JSON dengan layout UV yang sama.
- Untuk karakter berbeda, salin scripts dan assets ke folder kerja. Edit salinan build.py untuk wajah, siluet, rambut, pakaian dan aksesori. Sesuaikan atlas serta fungsi UV dengan desain yang disetujui. Mengganti palet saja hanya menghasilkan varian pemilik pria. Periksa ulang klasifikasi bobot berdasarkan koordinat setelah mengubah bentuk. Pertahankan rig, titik pijak dan klip kecuali ada kebutuhan baru. Jangan menyunting template bersama untuk satu NPC.
- Hemat pekerjaan dengan memakai kembali aset yang sudah disetujui. Untuk batch gunakan satu folder per karakter, jalankan validator sekali dengan beberapa path GLB, lalu satu build dan test per batch. Jangan render ulang file yang tidak berubah.

## Pemeriksaan

Gunakan validator untuk GLB mandiri keluaran template V4. Periksa peringatan di atas 30.000 triangle atau 2 MiB. Periksa manual sambungan pakaian, clipping dan kaki bergeser saat berjalan. Validator memeriksa struktur, bobot dan loop, bukan kualitas visual atau FPS. Pertahankan Hips, Spine, Head dan pasangan Left/Right untuk Arm, ForeArm, Hand, UpLeg, Leg, Foot. Arah depan +Z dan atas +Y pada GLB. Walk harus in-place. Uji pose tambahan lewat kode game jika tersedia.

## Integrasi bila diminta

Baca AGENTS.md dan periksa branch terbaru, src/world/QuaterniusCharacterLoader.ts, src/world/characters/riggedNpc.ts dan pemetaan aset target. Pastikan memakai rig yang sesuai. Ganti hanya GLB tujuan di public/models dan naikkan penanda cache URL terkait bila dibutuhkan. Jangan menyertakan folder kerja atau preview dalam perubahan game. Ikuti alur branch fitur dari dev, npm test dan npm run build sebelum PR ke dev. Uji smoke E2E jika tersedia. Laporkan hasil sebenarnya, termasuk batas tes HP dan status PR. Berikan file hasil, jumlah triangle, ukuran dan daftar animasi.
