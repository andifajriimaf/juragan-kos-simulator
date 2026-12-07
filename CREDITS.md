# Kredit & Lisensi Aset

Kode game: MIT (lihat `LICENSE`).

**Penting:** folder `public/models/` berisi aset 3D dari beberapa sumber berbeda. Setiap aset punya lisensinya sendiri, dan lisensi MIT untuk kode **tidak** otomatis berlaku untuk aset-aset itu. Sebelum merilis, menjual, atau memakai ulang aset, periksa ulang ketentuan masing-masing pembuat.

## Model karakter & makhluk

| Aset | Sumber | Catatan lisensi |
| --- | --- | --- |
| `models/chars/Adventurer.fbx`, `Casual.fbx`, `Casual2.fbx`, `Suit.fbx` | Quaternius (quaternius.com) | Umumnya dirilis CC0; cek ulang halaman paket "Ultimate Modular Characters". |
| `models/chars/Smooth_Female_*.fbx` | Quaternius | Sama seperti di atas. |
| `models/chars/Modular_Animations.fbx` | Quaternius / Mixamo | Clip animasi bersama; pastikan izin pakai animasi. |
| `models/smooth/*.glb` (mahasiswa, karyawan, gadis-hijab, ojol-smooth, dll) | Quaternius | CC0 pada umumnya; verifikasi tiap file. |
| `models/ibu_kos.glb`, `pak-budi-3d.glb`, `pak_rw.glb` | Aset karakter (Rigify / Blender) | Rigify adalah bagian dari Blender (GPL). Hasil ekspor rig bisa dipakai di game, tapi jangan mendistribusikan file rig/rigify itu sendiri sebagai bagian dari library Blender. |
| `models/pets/cat_oyen.glb`, `pug_dog.glb` | Quaternius (pets pack) | Cek ulang lisensi paket pets. |
| `portraits/*.png`/`*.jpg` | Render in-game / snapshot pemain | Dibuat dari model di atas; ikut ketentuan aset asalnya. |

## Properti & kendaraan

| Aset | Sumber | Catatan |
| --- | --- | --- |
| `models/props/*.glb` (ac, basin, bed, bonsai, chair_eames, fan_room, highway_road, japanese_maple, light_switch, roof_tile, snow_pine, tree, tree_2, tree_3) | Quaternius / paket properti lain | Cek ulang per paket. |
| `models/vehicles/*.glb` (audi_rs_q8, jeep_compass, motor_sport) | Paket kendaraan | Cek ulang lisensi paket kendaraan. |

## Suara

Semua suara (BGM, hujan, burung, jangkrik, kentongan, bakso, thunder, footstep, klik UI) dibuat **prosedural** dengan Web Audio API di `src/audio.ts`. Tidak ada file audio dari pihak ketiga.

## Pustaka

- [three.js](https://threejs.org) — MIT.
- [Vite](https://vite.dev) — MIT.
- [TypeScript](https://www.typescriptlang.org) — Apache-2.0.

## Nama, merek, dan budaya

Game ini memakai nama-nama generik (Juragan Kos, Ibu Kos, Pak RT, Warung Pecel, ojol) sebagai latar cerita fiktif. Tidak ada afiliasi dengan merek atau layanan nyata.

## Cara melaporkan kredit yang kurang

Kalau kamu menemukan aset yang sumbernya belum tercantum di sini, buka issue atau hubungi pemilik repo sebelum aset itu dipublikasikan ulang.
