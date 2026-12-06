# SPMB SMK Citra Negara

Sistem Penerimaan Murid Baru untuk tiga role: Calon Siswa, Admin, dan Kepala Sekolah (login terpisah, data tersinkron dalam satu database).

**Stack:** Next.js (App Router, TypeScript), Prisma, Neon Postgres, Better Auth, Vercel Blob, Midtrans, Resend, Tailwind + shadcn/ui. Deploy: GitHub -> Vercel.

## Dokumentasi

- `AGENTS.md`: konteks lengkap proyek, aturan arsitektur dan keamanan
- `docs/design.pdf`: desain final dari Figma
- `docs/DECISIONS.md`: catatan keputusan teknis

## Setup lokal (diisi lengkap pada Tahap 11)

1. `npm install`
2. Salin `.env.example` menjadi `.env.local`, lalu isi nilainya
3. `npm run db:migrate`
4. `npm run db:seed:base` (atau `npm run db:seed`) untuk konfigurasi produksi dan enam jurusan. Akun admin pertama memakai `ADMIN_EMAIL` dan `ADMIN_PASSWORD`.
5. Hanya di development, jalankan `npm run db:seed:demo` untuk membuat pendaftar contoh. Untuk menghapus lalu mengisi ulang data demo, jalankan `npm run db:reset-demo`; perintah ini hanya menghapus baris ber-ID awalan `seed-` dan menolak environment production.
6. `npm run dev`

Jangan pernah commit file `.env`.
