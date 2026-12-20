# Panduan Build Store — KosKita Simulator (Android & iOS)

KosKita Simulator dibundel **100% offline** menggunakan Vite + Capacitor (`capacitor.config.ts`, `appId: id.koskita.simulator`, `webDir: dist`).

## 1. Prasyarat
- Node.js `>= 22.18.0`
- **Android:** Android Studio + JDK 17+ + Android SDK (target API terbaru Google Play)
- **iOS:** macOS + Xcode terbaru + CocoaPods / Swift Package Manager

## 2. Build & Sinkronisasi Native
```bash
npm ci
npm run build
```
Pasang CLI & paket platform native sekali saja di mesin build (sengaja tidak dibundel di build web agar instalasi GitHub Pages tetap ringan), lalu tambahkan platform:
```bash
npm install -D @capacitor/cli @capacitor/android @capacitor/ios
npx cap add android
npx cap add ios
```
Setiap kali ada update kode/aset web:
```bash
npm run build
npx cap sync
npx cap open android   # buka di Android Studio untuk build AAB/APK
npx cap open ios       # buka di Xcode untuk Archive IPA
```

## 3. Penyimpanan Save & Cloud Hook
- **Web / GitHub Pages:** Otomatis memakai `WebLocalStorageAdapter` (`localStorage`).
- **Android / iOS Native:** Otomatis memakai `CapacitorFilesystemStorageAdapter` ke `Directory.Data/koskita-saves/` sehingga progres pemain aman dari *iOS WKWebView storage eviction*.
- **Cloud Save (Opsional):** `src/game/save/saveStorage.ts` menyediakan `registerCloudSaveProvider(...)` untuk menyambungkan Google Play Games Saved Games atau Apple iCloud tanpa mengubah format save lokal.

## 4. Checklist Privasi & Rilis Store
- **Orientasi:** Dikunci ke landscape lewat `@capacitor/screen-orientation` (pastikan `AndroidManifest.xml` & `Info.plist` juga mengaktifkan orientasi landscape).
- **Audio & Background:** `src/native/capacitorLifecycle.ts` otomatis menyimpan progres, menjeda game, dan menghentikan audio saat app masuk background.
- **Tombol Back Android:** Menutup dialog/modal/HP terlebih dahulu lalu menampilkan modal konfirmasi keluar in-game (tanpa `window.confirm`).
- **Data Safety / App Privacy:** Game berjalan 100% offline tanpa pelacakan pihak ketiga; seluruh progres disimpan lokal di perangkat (deklarasikan "Data not collected" jika Cloud Save belum diaktifkan).
- **Signing:** Simpan keystore Android (`.jks`) dan sertifikat Apple Distribution di luar repo (jangan pernah commit ke git).
