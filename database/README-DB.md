# Panduan Basis Data — Sego Bebek Cak Dul (Supabase PostgreSQL & Legacy MySQL)

Aplikasi **Sego Bebek Cak Dul** saat ini menggunakan **Prisma ORM (`prisma/schema.prisma`)** dengan engine **PostgreSQL** yang siap dihubungkan ke **Supabase** untuk deployment produksi di **Vercel**.

> **Catatan Arsip MySQL:** File `database/legacy-mysql/schema.sql` dan `database/legacy-mysql/seed.sql` dipertahankan hanya sebagai arsip referensi DDL MySQL/Laragon sebelumnya. **Jangan mengimpor file tersebut ke Supabase**, karena Supabase menggunakan **PostgreSQL** (bukan MySQL/phpMyAdmin).

---

## 1. Setup Basis Data Produksi di Supabase (PostgreSQL)

1. Masuk ke [supabase.com](https://supabase.com) dan buat project baru (disarankan region **Southeast Asia / Singapore — `ap-southeast-1`** agar latensi rendah ke Indonesia dan Vercel region `sin1`).
2. Buka menu **Connect** di dashboard Supabase, lalu salin dua connection string:
   - **Transaction Pooler (port `6543`)** → masukkan ke `DATABASE_URL` dengan tambahan `?pgbouncer=true&connection_limit=1` (wajib untuk Vercel Serverless).
   - **Session Pooler (port `5432`) atau Direct Connection** → masukkan ke `DIRECT_URL` (dipakai oleh `npx prisma db push`, `prisma migrate`, dan `pg_dump`).
3. Terapkan skema Prisma ke Supabase dan isi data awal:
   ```powershell
   npx prisma db push
   npx prisma generate
   npm run seed
   ```
4. Verifikasi di **Supabase Dashboard → Table Editor**: pastikan 12 tabel (`User`, `Category`, `MenuItem`, `Order`, `OrderItem`, `OrderEvent`, `DailyCounter`, `SlotUsage`, `CustomerFlag`, `StoreSettings`, `Notification`, `OtpCode`) telah terbentuk.
5. **Keamanan Supabase (Penting):** Aktifkan **Row Level Security (RLS)** pada seluruh tabel di schema `public` (tanpa membuka policy `anon`/`authenticated` public), karena seluruh akses aplikasi berjalan melalui Prisma di server Next.js.

---

## 2. Setup Penyimpanan Gambar di Supabase Storage (Pengganti `public/uploads`)

Filesystem Vercel bersifat *read-only / ephemeral*, sehingga unggahan foto menu, QRIS, dan bukti transfer harus disimpan di object storage:

1. Di Supabase Dashboard → **Storage**, buat bucket baru bernama **`uploads`** (centang **Public bucket** agar URL gambar bisa ditampilkan di browser).
2. Salin **Project URL** (`https://<project-ref>.supabase.co`) dan **Service Role Key** (dari **Project Settings → API**).
3. Isi variabel berikut di `.env` (lokal) dan **Vercel Environment Variables**:
   ```env
   SUPABASE_URL="https://<project-ref>.supabase.co"
   SUPABASE_SERVICE_ROLE_KEY="<service-role-key-rahasia>"
   SUPABASE_STORAGE_BUCKET="uploads"
   ```
   *(Alternatif: Cloudinary tetap didukung melalui `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` apabila tidak memakai Supabase Storage).*

---

## 3. Backup Database (`pg_dump`)

Skrip `scripts/backup.mjs` otomatis mendeteksi protokol database dari `DIRECT_URL` / `DATABASE_URL`:

```powershell
npm run db:backup
```

- Untuk **PostgreSQL / Supabase**, skrip memakai `pg_dump` dengan `PGPASSWORD` via environment variable (bukan argumen CLI) dan menyimpan hasil ke folder `backups/`.
- Untuk **MySQL (legacy)**, skrip memakai `mysqldump` dengan `MYSQL_PWD`.

---

## 4. Arsip Legacy MySQL / phpMyAdmin (`database/legacy-mysql/`)

Jika Anda masih memiliki data lama di MySQL/phpMyAdmin lokal (Laragon) yang ingin dipindahkan ke Supabase:
- **Skema tabel**: Gunakan `npx prisma db push` (jangan impor `schema.sql` MySQL ke PostgreSQL karena sintaks berbeda).
- **Data menu/admin**: Jalankan `npm run seed` atau ekspor data MySQL sebagai CSV per tabel lalu impor ke Supabase lewat Table Editor / skrip migrasi Prisma.
