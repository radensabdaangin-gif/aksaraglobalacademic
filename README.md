# Aksara Global Academic

Portal pendidikan dan LMS berbasis HTML, CSS, dan JavaScript modules. Tidak membutuhkan framework build, database server, atau konfigurasi Supabase. Seluruh tampilan memakai hash routing sehingga dapat di-host dari root GitHub Pages.

## Menjalankan lokal

Jalankan server statis dari direktori repo, misalnya:

```sh
python3 -m http.server 8000
```

Buka `http://localhost:8000`. Kamera membutuhkan izin browser dan konteks aman (HTTPS atau localhost). Koneksi internet diperlukan untuk memuat Tailwind dan pustaka CDN.

## Demo login

| Peran | Email | Kata sandi |
| --- | --- | --- |
| Admin | `admin@aksara.id` | `admin2026` |
| Peserta | `siswa@aksara.id` | `siswa2026` |

ID demo untuk layanan publik: `AGA-2026-001` (PIN kelulusan `140508`) dan surat `AGA/SK/VI/2026/014`.

## Deploy ke GitHub Pages

1. Push file repo ke branch `main`.
2. Pada GitHub, buka **Settings → Pages**.
3. Pilih **Deploy from a branch**, pilih `main` dan folder `/ (root)`, lalu simpan.
4. Buka URL Pages yang ditampilkan GitHub. Routing `#/...` tetap bekerja tanpa aturan rewrite server.

## Struktur

```text
index.html             Entry point, CDN libraries, konfigurasi Tailwind
styles.css             Gaya responsif, komponen dan layout
app.js                 Router hash, halaman, event handler, interaksi LMS
services/storage.js    Seed demo, LocalStorage, IndexedDB berkas
```

## Fitur demo

- Portal publik: acara, legalitas surat dan QR, arsip SK, panduan persuratan, pencarian peserta/kelulusan, serta program/pengajuan beasiswa.
- Peserta: jadwal mingguan, pembaca PDF.js, ujian pilihan ganda bertimer dan auto-grading, presensi foto kamera langsung, dan konfirmasi pembayaran SPP.
- Admin: generator QR dan unggah PDF surat final, peninjauan pengajuan beasiswa, pemantauan presensi, konfirmasi pembayaran, serta pembuatan/unggah tanda tangan PNG.
- Data teks dan sesi tersimpan di LocalStorage; berkas PDF/foto disimpan di IndexedDB pada browser yang sama. Data awal dan PDF contoh dibuat otomatis saat aplikasi dibuka.

## Batasan keamanan dan penyimpanan

Ini adalah demo frontend statis, bukan sistem produksi untuk data pribadi atau transaksi. Akun demo dan seluruh data berada di sisi klien, tidak memiliki autentikasi/otorisasi server, tidak tersinkron antarperangkat, dan dapat diubah oleh pengguna browser. Status “resmi” dan tanda tangan yang ditampilkan hanya simulasi lokal—bukan pengesahan hukum atau tanda tangan digital kriptografis. Jangan masukkan data pribadi nyata, unggah dokumen sensitif, atau gunakan instruksi pembayaran demo untuk transaksi.

File `services/storage.js` memusatkan akses penyimpanan agar adapter backend dapat ditambahkan kemudian. Integrasi Firebase atau Google Apps Script memerlukan implementasi backend/rules, validasi identitas, kebijakan akses berkas, dan perlindungan data sebelum dipakai secara nyata.
