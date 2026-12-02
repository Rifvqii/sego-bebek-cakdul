# Panduan Manajemen Database Laragon & phpMyAdmin: "Sego Bebek Cak Dul"

Panduan ini menjelaskan cara mengelola database MySQL aplikasi **Sego Bebek Cak Dul** menggunakan **phpMyAdmin** bawaan Laragon di Windows.

---

## 1. Menjalankan Layanan Laragon & Membuka phpMyAdmin

1. Buka aplikasi **Laragon**.
2. Klik tombol **Start All**. Pastikan status **Apache** dan **MySQL** keduanya bertanda hijau (*Running*).
   > **Catatan:** Apache pada Laragon digunakan khusus untuk menjalankan antarmuka web phpMyAdmin (`http://localhost/phpmyadmin`). Aplikasi Next.js dijalankan terpisah melalui Node.js.
3. Buka browser dan akses alamat:
   ```
   http://localhost/phpmyadmin
   ```
4. Jika phpMyAdmin belum terpasang di Laragon:
   - Klik kanan pada jendela Laragon > **Tools** > **Quick add** > **phpMyAdmin**.
   - Atau unduh phpMyAdmin dari situs resmi, ekstrak ke folder `C:\laragon\etc\apps\phpMyAdmin`.
   - Buka kembali `http://localhost/phpmyadmin`.

---

## 2. Membuat Database Baru (Collation Wajib)

1. Di menu sebelah kiri atau bilah atas phpMyAdmin, klik **New** (Baru).
2. Masukkan nama database:
   ```
   sego_bebek_cak_dul
   ```
3. Pada dropdown Collation / Penyortiran, pilih:
   ```
   utf8mb4_unicode_ci
   ```
   *(Penting: Jangan gunakan default utf8mb4_0900_ai_ci agar kompatibel penuh di seluruh versi MySQL & MariaDB).*
4. Klik tombol **Create** (Buat).

---

## 3. Mengimpor Skema Tabel (`schema.sql`) dan Data Awal (`seed.sql`)

Jika Anda tidak menjalankan migrasi Prisma lewat terminal, Anda dapat mengimpor file SQL secara manual:

### Langkah A: Import Skema Tabel
1. Klik database `sego_bebek_cak_dul` di panel sebelah kiri.
2. Klik tab **Import** di bilah navigasi atas.
3. Pada bagian **File to import** (Berkas untuk diimpor), klik tombol **Choose File** / **Browse**.
4. Arahkan ke folder proyek Anda:
   ```
   c:\laragon\www\PROJEK WEB BARU CAPSTONE\database\schema.sql
   ```
5. Gulir ke bawah dan klik tombol **Import** / **Go** (Kirim).
6. Tunggu hingga muncul notifikasi hijau: *"Import has been successfully finished"*.
7. Periksa panel kiri: pastikan 11 tabel (`user`, `category`, `menuitem`, `order`, `orderitem`, `orderevent`, `dailycounter`, `slotusage`, `customerflag`, `storesettings`, `notification`) telah terbentuk dengan mesin **InnoDB**.

### Langkah B: Import Data Awal (Seed Data)
1. Tetap berada di database `sego_bebek_cak_dul`.
2. Klik kembali tab **Import**.
3. Pilih berkas:
   ```
   c:\laragon\www\PROJEK WEB BARU CAPSTONE\database\seed.sql
   ```
4. Klik tombol **Import** / **Go** (Kirim).
5. Data akun admin awal, kategori menu, 12 menu contoh, dan pengaturan toko akan terisi otomatis.

---

## 4. Melihat & Memverifikasi Data

1. Klik tabel `user` untuk melihat akun admin (`admin@example.com`).
2. Klik tabel `menuitem` untuk melihat daftar 12 menu makanan, minuman, dan tambahan.
3. Klik tabel `storesettings` untuk melihat konfigurasi default toko (jam buka 09:00, jam tutup 20:00 WIB, kapasitas slot 5, dll.).

---

## 5. Cara Backup Basis Data (Export)

### Cara 1: Ekspor Cepat Lewat phpMyAdmin
1. Klik database `sego_bebek_cak_dul` di panel sebelah kiri.
2. Klik tab **Export** di bilah atas.
3. Pilih metode ekspor: **Quick - display only the minimal options** (Cepat).
4. Format: **SQL**.
5. Klik **Export** / **Go**. Berkas `.sql` akan terunduh ke komputer Anda.

### Cara 2: Backup Otomatis via Terminal Node.js
Proyek ini menyediakan skrip backup otomatis yang mendeteksi `mysqldump.exe` dari Laragon:
```bash
npm run db:backup
```
Berkas cadangan bertanggal akan otomatis tersimpan di folder `backups/backup-sego-bebek-YYYY-MM-DD-HHmmss.sql`.

---

## 7. Membuat Pengguna Basis Data Khusus (Dedicated User: `sego_app`)

Untuk lingkungan produksi atau pengamanan database yang lebih baik, disarankan membuat pengguna MySQL khusus dengan hak akses terbatas pada database `sego_bebek_cak_dul` saja:

1. Di phpMyAdmin, klik tab **User accounts** (Akun pengguna) di halaman utama.
2. Klik **Add user account** (Tambah akun pengguna).
3. Isi informasi login:
   - **User name**: `sego_app`
   - **Host name**: `Local` (`localhost` / `127.0.0.1`)
   - **Password**: Masukkan kata sandi kuat (misalnya `CakDulSecure2026!`)
4. Pada bagian **Database for user account**:
   - Centang *"Grant all privileges on database 'sego_bebek_cak_dul'"*.
5. Gulir ke bawah dan klik tombol **Go** (Kirim).
6. Perbarui nilai `DATABASE_URL` pada berkas `.env`:
   ```env
   DATABASE_URL="mysql://sego_app:CakDulSecure2026!@127.0.0.1:3306/sego_bebek_cak_dul"
   ```
   *Pengguna `sego_app` kini hanya memiliki akses penuh ke database ini tanpa hak mengubah database sistem lainnya.*
