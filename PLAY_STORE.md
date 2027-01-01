# Jalur Sipeal ke Google Play Store

Sipeal dibungkus sebagai aplikasi Android memakai TWA (Trusted Web Activity). Tampilan dan kodenya tetap situs ini, jadi setiap pembaruan di GitHub Pages ikut masuk ke aplikasi.

## Yang sudah siap
- `manifest.webmanifest` lengkap (id, ikon maskable, screenshot, kategori).
- `privasi.html`: kebijakan privasi (alamatnya dipakai di formulir Play Console).
- `pasang.html`: halaman pemasangan untuk pengguna yang belum lewat Play Store.

## Yang perlu dilakukan pemilik
1. Daftar Google Play Console (biaya sekali bayar sekitar US$25): https://play.google.com/console
2. Buat repo bernama `akhmadadrian0712-collab.github.io` (repo situs pengguna). Tujuannya agar berkas `assetlinks.json` bisa berada di akar domain.
3. Buat berkas `.nojekyll` (kosong) di repo itu. Tanpa ini GitHub Pages mengabaikan folder berawalan titik dan `.well-known` tidak terlayani.
4. Buat aplikasi lewat https://www.pwabuilder.com dengan memasukkan `https://akhmadadrian0712-collab.github.io/sipeal/`, lalu pilih paket Android (Google Play). Simpan berkas keystore dan kata sandinya di tempat aman (jangan di repo).
5. Unggah berkas `.aab` ke Play Console, jalur **Pengujian tertutup**. Akun pribadi baru wajib memiliki minimal 12 penguji yang ikut selama 14 hari berturut-turut sebelum boleh rilis publik.
6. Di Play Console buka **Integritas aplikasi** untuk menyalin sidik jari SHA-256 kunci penandatanganan, lalu buat `.well-known/assetlinks.json` di repo situs pengguna:

```json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "ISI_NAMA_PAKET_APLIKASI",
    "sha256_cert_fingerprints": ["ISI_SIDIK_JARI_SHA256"]
  }
}]
```

   Alamat akhirnya harus terbuka di `https://akhmadadrian0712-collab.github.io/.well-known/assetlinks.json`. Bila sudah benar, bilah alamat Chrome tidak muncul di dalam aplikasi.
7. Isi kartu toko: deskripsi, ikon 512px, gambar fitur 1024x500, minimal 2 screenshot, alamat kebijakan privasi `https://akhmadadrian0712-collab.github.io/sipeal/privasi.html`, dan formulir keamanan data (lihat "Keamanan data" di bawah).

## Keamanan data (formulir Play Console)
- Data dikumpulkan: nama, email, informasi keuangan yang diketik pengguna (transaksi).
- Dibagikan ke pihak ketiga: tidak.
- Dienkripsi saat dikirim: ya (HTTPS).
- Pengguna bisa meminta data dihapus: ya, lewat kontak di kebijakan privasi.

## Catatan
- Nama paket (`package_name`) tidak bisa diganti setelah rilis, pilih dengan hati-hati (contoh: `id.begrowth.sipeal`).
- Jangan membagikan berkas APK langsung ke teman. Android sekarang meminta verifikasi pengembang untuk aplikasi di luar Play Store.
- Play Store meminta opsi hapus akun yang mudah dicari untuk aplikasi dengan login. Sementara ini jalurnya lewat kontak di kebijakan privasi. Tombol "Hapus akun" di Pengaturan adalah pekerjaan berikutnya.
