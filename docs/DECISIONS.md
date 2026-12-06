# Keputusan Teknis

## Seed Dasar dan Demo

- `Major` menjadi sumber data jurusan; urutan daftar berasal dari `sortOrder`, dan kuota awal enam jurusan adalah 40 kursi per jurusan.
- `db:seed:base` memakai upsert: ia membuat konfigurasi awal dan akun admin dari `ADMIN_EMAIL`/`ADMIN_PASSWORD`, tetapi tidak menimpa biaya/pengaturan yang telah ada, kuota jurusan yang sudah diubah, maupun status gelombang setelah pembuatan awal.
- `db:seed:demo` hanya untuk development dan menolak `NODE_ENV=production`. Seed demo mensyaratkan seed dasar sudah dijalankan; reset demo tetap dibatasi pada ID berawalan `seed-`.

## Login Admin dan OTP

- Login memakai pembatas Better Auth yang tersimpan di database: maksimal 5 permintaan per alamat IP selama 60 detik pada endpoint email/password.
- OTP berlaku 5 menit, hanya berlaku untuk sesi dan admin yang meminta, dan disimpan sebagai HMAC-SHA-256 menggunakan `BETTER_AUTH_SECRET`.
- Kode OTP dapat dicoba maksimal 5 kali. Percobaan kelima mengunci verifikasi selama 15 menit; pengiriman ulang hanya tersedia setelah 60 detik dan tidak melewati masa kunci.
- Sesi admin tetap tertahan di halaman OTP sampai `otpVerifiedAt` tersimpan di database. Cookie Better Auth memakai `HttpOnly`, `SameSite=Lax`, dan `Secure` di production.
- Resend digunakan saat `RESEND_API_KEY` tersedia. Jika kosong, kode hanya dicetak di console server pada mode development; aplikasi production menolak pengiriman.

## Bank Soal TKA

- Status, tingkat kesulitan, kode unik, dan gambar disimpan per soal. `QuestionBank.status` lama tetap dipertahankan untuk kompatibilitas bank yang sudah dirujuk sesi tes; status soal menjadi sumber kebenaran untuk daftar dan soal aktif.
- Migrasi Bank Soal hanya menambahkan kolom dan mengisi kode/status dari bank yang sudah ada; tidak ada tabel atau data soal yang dihapus.
- Gambar soal untuk tahap ini disimpan sebagai byte di kolom database dengan validasi magic bytes dan batas 2 MB. Lapisan ini dapat diganti Vercel Blob privat; jangan mengandalkan filesystem deployment.

## Manajemen Tes

- Migrasi B4 hanya menambahkan ruangan dan opsi acak pada `TestSession`, waktu tambahan, koneksi, serta nilai per mata uji pada `TestAttempt`, dan tabel `TestSupervisionLog`; data sesi dan attempt lama tetap dipertahankan.
- Sesi yang sedang berlangsung hanya dapat diubah pada kuota, dan nilainya tidak boleh turun di bawah jumlah peserta yang sudah dialokasikan.
- Nilai per mata uji memakai seluruh soal Aktif pada empat mata uji sebagai bobot total, sehingga jawaban yang belum diisi tidak mengurangi denominator. Nilai hanya disimpan ketika attempt selesai.

## Kelayakan TKA dan Seleksi

- Hasil kelayakan disimpan per peserta dan gelombang; override menjadi catatan terpisah yang tidak mengubah nilai TKA asli.
- Dokumen pendukung override disimpan pada private Vercel Blob dengan nama acak. Nama asli dan pathname privat disimpan di database; unggahan memerlukan private Blob store yang terhubung di Vercel atau `BLOB_READ_WRITE_TOKEN` lokal.
- Hasil seleksi yang belum dipublikasikan disimpan sebagai versi `Publication` berstatus draf/ditinjau. Siswa hanya boleh membaca hasil dari versi yang dipublikasikan.

## Pengumuman Admin dan Laporan

- Tabel `Announcement` dan `ReportExport` telah tersedia. Migrasi C2 bersifat aditif: menambah kategori, target, metadata lampiran privat, serta `AnnouncementRecipient` untuk status terkirim, dibaca, dan email. Tidak ada data lama yang dihapus.
- Target penerima disimpan sebagai tipe plus nilai (semua siswa, gelombang, jurusan, atau status pendaftaran). Setiap siswa mendapat satu Notification dan satu receipt dalam transaksi publikasi; email dikirim setelah commit agar kegagalan penyedia email tidak membatalkan notifikasi di portal.
- Lampiran pengumuman disimpan sebagai Vercel Blob privat dengan nama acak, validasi magic bytes, dan batas 5 MB. Akses melalui route handler berautentikasi dan dibatasi ke admin atau penerima yang dituju.
- Route `/api/cron/publish-announcements` hanya menerima Bearer `CRON_SECRET`; Vercel Cron memanggilnya setiap lima menit. Nilai rahasia harus ditetapkan terpisah di tiap environment.
- Laporan operasional dihitung dari gelombang dan periode aktif di database. Jumlah pendaftar tahun sebelumnya disimpan di SiteSetting (`report_previous_year_registrants`) karena dataset operasional seeded berisi cohort 2027/2028.
- Ekspor langsung dihasilkan dan setiap permintaan dicatat pada `ReportExport`; ekspor CSV dan XLSX diproses bertahap, sementara berkas PDF menggunakan stream renderer. Riwayat dapat menghasilkan ulang format berdasarkan filter yang tercatat.
