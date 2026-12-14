# Menghubungkan Google Search Console

Sekali saja, sekitar 10 menit, gratis. Pakai akun Google yang punya akses ke properti website di Search Console.

## 1. Buat kredensial (Personal mode)

1. Buka <https://console.cloud.google.com/auth/overview/personal>.
2. Pilih untuk membuat project baru. Project lama yang sudah bertipe External atau Internal tidak bisa diubah ke Personal.
3. Application type: **Web application**.
4. Authorized redirect URI, salin persis:

   ```
   http://localhost:3000/api/integrations/google/callback
   ```

5. Selesaikan, lalu simpan **Client ID** dan **Client Secret**. Jangan kirim secret lewat chat.

Kenapa Personal mode: hanya akun Anda yang bisa login, tidak perlu verifikasi Google, dan izinnya tidak kedaluwarsa tiap 7 hari seperti aplikasi External berstatus Testing.

## 2. Aktifkan API

Dengan project yang sama terpilih di bagian atas halaman, buka <https://console.cloud.google.com/apis/library/searchconsole.googleapis.com> lalu klik **Enable**.

## 3. Isi `.env.local`

Salin `.env.example` menjadi `.env.local` di folder project, lalu isi dua baris ini:

```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
```

File ini diabaikan Git. Jalankan ulang `npm run dev` setelah mengubahnya.

## 4. Hubungkan

1. Buka `http://localhost:3000` (bukan `127.0.0.1`).
2. **Website → Tambah website**, isi domain Anda.
3. **Pengaturan → Hubungkan Google**, login, izinkan akses baca Search Console.
4. Pilih properti, klik **Simpan & sinkronkan**.

## Mencocokkan angka

Di Search Console buka **Performance → Search results**, jenis penelusuran **Web**, lalu pakai rentang tanggal yang sama dengan yang tertulis di dashboard. Tanggal memakai waktu Pasifik dan hanya data final, jadi biasanya tertinggal 2–3 hari.

## Data dan keamanan

- Izin yang diminta hanya `webmasters.readonly`. Aplikasi tidak bisa mengubah apa pun di Search Console.
- Data dan refresh token (terenkripsi) ada di `data/seo.db`, di komputer ini. Kunci enkripsinya berasal dari Client Secret, jadi mengganti secret berarti harus menghubungkan ulang.
- Siapa pun yang bisa membaca `data/seo.db` **dan** `.env.local` sekaligus bisa memakai akses itu. Jangan bagikan keduanya.
- Cadangan di Pengaturan **tidak** memuat data Search Console. Salin folder `data/` saat server mati untuk mencadangkannya.
- Di `localhost` tidak ada login, dan server hanya menerima koneksi dari komputer ini. Untuk memasangnya online dengan login, ikuti [DEPLOY_VERCEL.md](DEPLOY_VERCEL.md).

## Kalau gagal

| Pesan | Perbaikan |
|---|---|
| `redirect_uri_mismatch` (halaman Google) | Redirect URI di langkah 1 tidak sama persis, atau server berjalan di port selain 3000 |
| `client_user_mismatch` (halaman Google) | Login dengan akun selain pembuat project |
| API belum diaktifkan | Ulangi langkah 2; tunggu beberapa menit |
| Izin berakhir atau dicabut | Pengaturan → Hubungkan Google lagi. Data lama tetap ada |
