# Sego Bebek Cak Dul — Web Pemesanan Pre-Order & Takeaway UMKM

Aplikasi web pemesanan online pre-order & takeaway untuk UMKM kuliner **"Sego Bebek Cak Dul"**. Dibangun dengan **Next.js 14 App Router**, **TypeScript (Strict Mode)**, **Prisma ORM**, **Tailwind CSS**, dan **MySQL**.

---

## 📋 Daftar Isi
1. [Prasyarat Sistem](#1-prasyarat-sistem)
2. [Instalasi Proyek](#2-instalasi-proyek)
3. [Setup Basis Data](#3-setup-basis-data)
4. [Konfigurasi Environment (.env)](#4-konfigurasi-environment-env)
5. [Menjalankan Aplikasi](#5-menjalankan-aplikasi)
6. [Akses dari HP di Jaringan WiFi yang Sama](#6-akses-dari-hp-di-jaringan-wifi-yang-sama)
7. [Membuka Akses Internet (Cloudflare Tunnel / ngrok)](#7-membuka-akses-internet-cloudflare-tunnel--ngrok)
8. [Penjadwalan Otomatis (Order Expiry Scheduler)](#8-penjadwalan-otomatis-order-expiry-scheduler)
9. [Pencadangan Basis Data (Database Backup)](#9-pencadangan-basis-data-database-backup)
10. [Build & Menjalankan di Mode Produksi](#10-build--menjalankan-di-mode-produksi)
11. [Keamanan & Dedicated Database User](#11-keamanan--dedicated-database-user)
12. [Pengujian Otomatis (Testing)](#12-pengujian-otomatis-testing)

---

## 1. Prasyarat Sistem

Sebelum memulai, pastikan perangkat Anda telah terpasang:
- **Node.js**: Versi **20 LTS** atau lebih baru (`node -v`)
- **npm**: Versi 10 atau lebih baru (`npm -v`)
- **Laragon**: Terpasang di `C:\laragon` dengan **MySQL 8.0** / **MariaDB** dan **Apache** aktif.
- **Git** (opsional untuk version control)

---

## 2. Instalasi Proyek

1. Buka terminal (PowerShell atau Command Prompt) di folder proyek:
   ```powershell
   cd "c:\laragon\www\PROJEK WEB BARU CAPSTONE"
   ```
2. Pasang seluruh dependensi:
   ```powershell
   npm install
   ```

---

## 3. Setup Basis Data (Supabase PostgreSQL)

Aplikasi ini dikonfigurasi untuk **PostgreSQL** (direkomendasikan menggunakan **Supabase** untuk hosting produksi).

1. Buat project baru di [supabase.com](https://supabase.com).
2. Buka **Connect** / **Database Settings**, lalu salin dua URL koneksi:
   - **Transaction Pooler (port 6543)** dengan `?pgbouncer=true&connection_limit=1` $\rightarrow$ untuk `DATABASE_URL`
   - **Session Pooler (port 5432)** $\rightarrow$ untuk `DIRECT_URL`
3. Terapkan skema tabel ke Supabase dan isi data awal:
   ```powershell
   npx prisma db push
   npx prisma generate
   npm run seed
   ```

*(Untuk penggunaan lokal MySQL Laragon sebelumnya, DDL cadangan tetap tersedia di folder `database/`).*

---

## 4. Konfigurasi Environment (`.env`)

Salin berkas `.env.example` ke `.env` (jika belum ada) dan sesuaikan nilainya:

```env
DATABASE_URL="postgresql://postgres.[PROJECT_REF]:[YOUR_PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1"
DIRECT_URL="postgresql://postgres.[PROJECT_REF]:[YOUR_PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"

# Rahasia untuk Scheduler / Cron Trigger
CRON_SECRET="cakdul-secret-cron-key-2026-safe"

# Akun Admin Default (untuk login awal)
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD="adminpassword123"

# Kunci Sesi iron-session (minimal 32 karakter)
SESSION_SECRET="cakdul-session-secret-must-be-at-least-32-chars-long!"

# Alamat Aplikasi
APP_BASE_URL="http://localhost:3000"

# Cloudinary (wajib diisi saat deploy ke Vercel untuk upload foto menu, QRIS, & bukti bayar)
CLOUDINARY_CLOUD_NAME=""
CLOUDINARY_API_KEY=""
CLOUDINARY_API_SECRET=""
CLOUDINARY_FOLDER="sego-bebek-cak-dul"
```

---

## 5. Menjalankan Aplikasi

Jalankan server pengembangan (development):
```powershell
npm run dev
```

Aplikasi dapat dibuka melalui browser:
- **Katalog Menu & Pemesanan Publik**: [http://localhost:3000](http://localhost:3000)
- **Panel Dashboard Penjual (Admin)**: [http://localhost:3000/admin](http://localhost:3000/admin)
  - *Email Admin*: `admin@example.com`
  - *Kata Sandi*: `adminpassword123`

---

## 6. Akses dari HP di Jaringan WiFi yang Sama

Untuk mencoba pemesanan dari ponsel atau tablet di jaringan WiFi lokal yang sama:

1. Buka terminal baru di Windows, jalankan:
   ```powershell
   ipconfig
   ```
2. Cari bagian **Wireless LAN adapter Wi-Fi** dan temukan **IPv4 Address** (misalnya `192.168.1.15`).
3. Buka browser di ponsel yang terhubung ke WiFi yang sama, lalu ketik alamat:
   ```
   http://192.168.1.15:3000
   ```
4. Anda dapat langsung menguji alur keranjang belanja, pemilihan slot takeaway, dan checkout.

---

## 7. Membuka Akses Internet (Cloudflare Tunnel / ngrok)

Jika Anda ingin mendemokan aplikasi ke pelanggan di luar jaringan WiFi lokal tanpa konfigurasi router (port forwarding):

### Opsi A: Cloudflare Tunnel (Gratis, Stabil, Tanpa Batas Waktu)
1. Unduh binary `cloudflared` untuk Windows.
2. Jalankan perintah:
   ```powershell
   cloudflared tunnel --url http://localhost:3000
   ```
3. Salin URL publik yang muncul (contoh: `https://contoh-acak.trycloudflare.com`).
4. Perbarui variabel `APP_BASE_URL` di `.env` dengan URL HTTPS tersebut agar tautan WhatsApp dan tracking sesuai.

### Opsi B: ngrok
1. Unduh dan pasang ngrok (`winget install ngrok` atau unduh zip).
2. Jalankan:
   ```powershell
   ngrok http 3000
   ```
3. Salin domain forwarding yang diberikan untuk diakses dari internet.

---

## 8. Penjadwalan Otomatis (Order Expiry Scheduler)

Pesanan pembayaran QRIS yang belum dibayar dalam batas waktu (`qrisPayWindowMinutes`, default 15 menit) harus dibatalkan otomatis agar kuota slot waktu dan stok makanan kembali tersedia.

Sistem telah dilengkapi dengan dua lapisan:
1. **Lazy Expiry**: Otomatis dievaluasi setiap kali ada pengunjung yang membuka halaman tracking pesanan atau memuat slot waktu pengambilan.
2. **Background Cron Scheduler**:

### Menjalankan Scheduler Terus-Menerus
```powershell
npm run cron
```
Skrip ini akan memeriksa endpoint `/api/cron/expire-orders` setiap 1 menit menggunakan node-cron.

### Menggunakan Windows Task Scheduler (Mode One-Shot)
Untuk server produksi Windows tanpa jendela terminal terbuka terus:
1. Buka **Task Scheduler** di Windows.
2. Buat **Basic Task**, set trigger **Daily** dan ulangi setiap **1 menit**.
3. Pada tab **Action**:
   - *Program/script*: `node`
   - *Add arguments*: `scripts/expire-orders.mjs --once`
   - *Start in*: `C:\laragon\www\PROJEK WEB BARU CAPSTONE`

---

## 9. Pencadangan Basis Data (Database Backup)

Aplikasi memiliki skrip otomatis untuk membuat backup database MySQL berbasis `mysqldump.exe` bawaan Laragon:

```powershell
npm run db:backup
```

Berkas SQL hasil backup berstempel waktu (misalnya `sego_bebek_cak_dul_2026-11-18_23-39.sql`) akan tersimpan di dalam folder `backups/`.

---

## 10. Build & Menjalankan di Mode Produksi

Untuk performa maksimal dan performa cache App Router:

1. Buat build produksi:
   ```powershell
   npm run build
   ```
2. Jalankan server produksi:
   ```powershell
   npm start
   ```
Aplikasi akan melayani permintaan di `http://localhost:3000` dengan security headers dan optimasi aset statis aktif.

---

## 11. Keamanan & Dedicated Database User

### Security Headers & Rate Limiting
Aplikasi telah diperkuat dengan:
- **Security Headers** (`next.config.mjs`):
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `X-XSS-Protection: 1; mode=block`
- **In-Memory Rate Limiting** (`src/lib/rateLimit.ts`):
  - Pemesanan (`POST /api/orders`): Maksimal 5x/menit per IP dan per nomor WhatsApp.
  - Login Admin (`POST /api/admin/auth/login`): Maksimal 10x/menit per IP.
  - Unggah Bukti Bayar (`POST /api/orders/[token]/proof`): Maksimal 3x/menit per token pesanan.
  - Permintaan OTP Tunai (`POST /api/otp/send`): Maksimal 3x per 5 menit per nomor WhatsApp.

### Membuat Dedicated MySQL User (`sego_app`)
Disarankan tidak menggunakan akun `root` dengan password kosong di lingkungan produksi:
1. Buka phpMyAdmin di `http://localhost/phpmyadmin`.
2. Klik tab **User accounts** > **Add user account**.
3. Masukkan:
   - **User name**: `sego_app`
   - **Host**: `Local` (`127.0.0.1`)
   - **Password**: Masukkan kata sandi yang kuat.
4. Pada opsi **Database for user account**, centang *"Grant all privileges on database 'sego_bebek_cak_dul'"*.
5. Klik **Go** dan perbarui string koneksi di `.env`:
   ```env
   DATABASE_URL="mysql://sego_app:KATA_SANDI_ANDA@127.0.0.1:3306/sego_bebek_cak_dul"
   ```

---

## 12. Pengujian Otomatis (Testing)

Proyek ini dilengkapi dengan 34 suite pengujian unit dan integrasi menggunakan **Vitest**:

```powershell
# Jalankan seluruh unit & integration test
npm test

# Periksa kesesuaian tipe data TypeScript
npx tsc --noEmit
```

Semua pengujian memverifikasi logika bisnis kritis: state machine pesanan, pembatasan pesanan tunai, verifikasi OTP WhatsApp, alokasi kapasitas slot waktu, dan transaksi atomik MySQL.
