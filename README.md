# Sego Bebek Cak Dul — Web Pemesanan Pre-Order & Takeaway UMKM

Aplikasi web pemesanan online pre-order & takeaway untuk UMKM kuliner **"Sego Bebek Cak Dul"**. Dibangun dengan **Next.js 14 App Router**, **TypeScript (Strict Mode)**, **Prisma ORM**, **Tailwind CSS**, dan **PostgreSQL (Supabase)** — siap deploy ke **Vercel + Supabase**.

---

## 📋 Daftar Isi
1. [Prasyarat Sistem](#1-prasyarat-sistem)
2. [Instalasi Proyek](#2-instalasi-proyek)
3. [Setup Basis Data & Storage (Supabase)](#3-setup-basis-data--storage-supabase)
4. [Konfigurasi Environment (.env)](#4-konfigurasi-environment-env)
5. [Menjalankan Aplikasi Lokal](#5-menjalankan-aplikasi-lokal)
6. [Deploy ke Vercel + Supabase](#6-deploy-ke-vercel--supabase)
7. [Penjadwalan Otomatis (Order Expiry Scheduler)](#7-penjadwalan-otomatis-order-expiry-scheduler)
8. [Pencadangan Basis Data (Database Backup)](#8-pencadangan-basis-data-database-backup)
9. [Keamanan Aplikasi](#9-keamanan-aplikasi)
10. [Pengujian Otomatis (Testing)](#10-pengujian-otomatis-testing)

---

## 1. Prasyarat Sistem

- **Node.js**: Versi **20 LTS** atau lebih baru (`node -v`)
- **npm**: Versi **10** atau lebih baru (`npm -v`)
- **Akun Supabase** (PostgreSQL + Storage) & **Akun Vercel** (untuk hosting produksi)
- **Git**

---

## 2. Instalasi Proyek

```powershell
git clone <url-repositori-anda>
cd sego-bebek-cakdul
npm install
```

---

## 3. Setup Basis Data & Storage (Supabase)

Aplikasi ini dikonfigurasi untuk **PostgreSQL (Supabase)** pada `prisma/schema.prisma`.

1. Buat project baru di [supabase.com](https://supabase.com) (region `ap-southeast-1` / Singapore).
2. Buka **Connect** / **Database Settings**, lalu salin dua URL koneksi:
   - **Transaction Pooler (port `6543`)** dengan `?pgbouncer=true&connection_limit=1` → `DATABASE_URL`
   - **Session Pooler (port `5432`)** atau **Direct Connection** → `DIRECT_URL`
3. Di menu **Storage**, buat bucket publik bernama `uploads` untuk menyimpan foto menu, QRIS toko, dan bukti transfer pelanggan.
4. Terapkan skema tabel ke Supabase dan isi data awal:
   ```powershell
   npx prisma db push
   npx prisma generate
   npm run seed
   ```

*(Detail lengkap & arsip skema MySQL lama tersedia di [`database/README-DB.md`](database/README-DB.md)).*

---

## 4. Konfigurasi Environment (`.env`)

Salin berkas `.env.example` menjadi `.env` dan isi seluruh nilai rahasia:

```powershell
Copy-Item .env.example .env
```

Variabel wajib untuk produksi di Vercel:
- `DATABASE_URL` & `DIRECT_URL` (Supabase PostgreSQL)
- `SESSION_SECRET` (string acak kuat minimal 32 karakter — aplikasi akan menolak start di production jika memakai nilai default/lemah)
- `CRON_SECRET` (token acak untuk endpoint `/api/cron/expire-orders`)
- `APP_BASE_URL` (URL HTTPS produksi, mis. `https://sego-bebek-cakdul.vercel.app`)
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` *(atau kredensial Cloudinary sebagai alternatif)*
- `ADMIN_EMAIL` & `ADMIN_PASSWORD` (ganti dengan password kuat sebelum menjalankan `npm run seed` di produksi)

---

## 5. Menjalankan Aplikasi Lokal

```powershell
npm run dev
```

- **Katalog Menu & Pemesanan Publik**: `http://localhost:3000`
- **Panel Dashboard Penjual (Admin)**: `http://localhost:3000/admin`

---

## 6. Deploy ke Vercel + Supabase

1. Push repositori ke GitHub.
2. Import project di [vercel.com](https://vercel.com) (file `vercel.json` sudah mengonfigurasi region `sin1` Singapore).
3. Masukkan seluruh environment variables di **Vercel Project Settings → Environment Variables**.
4. Pastikan database Supabase sudah di-push (`npx prisma db push`) dan di-seed (`npm run seed`) dengan password admin produksi yang kuat.
5. Aktifkan Row Level Security (RLS) pada seluruh tabel `public` di Supabase, lalu deploy dan verifikasi halaman pembeli, portal `/admin`, serta unggah gambar ke Supabase Storage.

---

## 7. Penjadwalan Otomatis (Order Expiry Scheduler)

Pesanan QRIS yang melewati batas waktu (`qrisPayWindowMinutes`, default 15 menit) dibatalkan otomatis melalui dua lapisan:
1. **Lazy Expiry**: Dievaluasi otomatis saat endpoint slot, detail pesanan, claim-paid, atau dashboard admin dipanggil.
2. **Scheduled Cron Trigger**:
   - **Di Produksi (Vercel Hobby / Free Plan)**: Gunakan scheduler eksternal gratis (seperti `cron-job.org`, GitHub Actions, atau Supabase `pg_cron` + `pg_net`) setiap 1–5 menit untuk memanggil `GET https://<domain>/api/cron/expire-orders` dengan header `Authorization: Bearer <CRON_SECRET>`. *(Catatan: Vercel Cron bawaan di paket Hobby hanya mendukung jadwal harian, bukan per menit).*
   - **Lokal / VPS**: Jalankan `npm run cron` atau `node scripts/expire-orders.mjs --once`.

---

## 8. Pencadangan Basis Data (Database Backup)

```powershell
npm run db:backup
```

Skrip `scripts/backup.mjs` otomatis memakai `pg_dump` untuk Supabase PostgreSQL (melalui `DIRECT_URL`) dan menyimpan file `.sql` bertanggal di folder `backups/`.

---

## 9. Keamanan Aplikasi

- **Security Headers** (`next.config.mjs`): `CSP`, `HSTS` (production), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, dan `poweredByHeader: false`.
- **Autentikasi & Sesi Admin**: `iron-session` terenkripsi (`httpOnly`, `sameSite: lax`, `secure` di production) + edge middleware `src/middleware.ts` untuk `/admin/*` + `requireAdminSession()` di seluruh endpoint `/api/admin/*`.
- **Validasi Input & Upload**: Schema Zod di boundary API, validasi magic bytes binary file gambar (JPG/PNG/WEBP), sanitasi CSV Formula Injection, validasi anti-XSS URL, dan perbandingan `CRON_SECRET` constant-time.
- **Rate Limiting**: Perlindungan rate limit per IP/phone/token pada checkout, login, OTP, dan upload bukti *(disarankan memakai Upstash Redis untuk distribusi lintas instance di skala produksi besar)*.

---

## 10. Pengujian Otomatis (Testing)

```powershell
# TypeScript strict check
npm run typecheck

# Unit test murni (tanpa perlu koneksi database)
npm run test:unit

# Integration test (membutuhkan database terkonfigurasi & ter-seed)
npm run test:integration

# Jalankan seluruh test suite
npm test

# Build produksi
npm run build
```
