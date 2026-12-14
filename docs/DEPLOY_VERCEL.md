# Memasang dashboard di Vercel

Hasil akhirnya: dashboard punya alamat `https://…vercel.app`, bisa dibuka dari HP dan laptop mana pun, dan hanya akun Google pemilik yang bisa masuk.

Dashboard di komputer (`localhost:3000`) tetap bisa dipakai, tetapi **datanya terpisah** dari versi online. Setelah pindah, pakai versi online saja.

## Yang dibutuhkan

| Layanan | Untuk apa | Biaya (dicek 13 Desember 2026) |
|---|---|---|
| Vercel | Menjalankan dashboard | Hobby gratis, hanya untuk pemakaian pribadi/non-komersial |
| Turso | Menyimpan data | Free: $0, tanpa kartu kredit, 5 GB |
| Google Cloud | Login dan Search Console | Memakai OAuth client yang sudah ada |

Turso sedang diakuisisi Supabase (diumumkan 2 Oktober 2026). Supabase menulis bahwa tidak ada perubahan bagi pengguna yang sudah ada, tetapi tidak menyebut nasib paket gratisnya. Unduh cadangan secara berkala. Isinya format SQLite biasa, jadi bisa dipindah ke tempat lain.

## Langkah

### 1. Buat project dan database

Di folder project:

```powershell
vercel link
```

```powershell
vercel integration add tursocloud/database
```

Pilih paket **Free**. Syarat layanan Turso harus disetujui sendiri oleh pemilik akun. Vercel lalu mengisi `TURSO_DATABASE_URL` dan `TURSO_AUTH_TOKEN` di project. Kalau namanya berbeda, samakan dengan dua nama itu.

### 2. Isi tiga pengaturan

Di Vercel: **Project → Settings → Environment Variables**, lingkungan **Production**. Isi sendiri, jangan kirim nilainya lewat chat.

| Nama | Isi |
|---|---|
| `OWNER_EMAIL` | Alamat Gmail yang boleh masuk |
| `GOOGLE_CLIENT_ID` | Sama dengan di `.env.local` |
| `GOOGLE_CLIENT_SECRET` | Sama dengan di `.env.local`, tandai **Sensitive** |

`GOOGLE_REDIRECT_URI` tidak perlu diisi. Alamatnya mengikuti domain production.

Cara cepat untuk ketiganya, tanpa menyalin nilai satu per satu (skrip hanya menanyakan alamat email):

```powershell
node --env-file=.env.local scripts/set-vercel-env.ts
```

### 3. Pindahkan data

Matikan dashboard di komputer, lalu:

```powershell
vercel env pull .env.online --environment=production
```

```powershell
node --env-file=.env.online scripts/copy-to-online.ts
```

Skrip ini hanya membaca `data/seo.db`, dan berhenti kalau database online sudah berisi data. Hapus `.env.online` setelah selesai.

Sambungan Search Console ikut pindah selama `GOOGLE_CLIENT_SECRET` sama. Kalau berbeda, hubungkan ulang di **Pengaturan**.

### 4. Terbitkan

```powershell
vercel --prod
```

### 5. Daftarkan alamatnya di Google Cloud

**Google Auth Platform → Clients →** client dashboard ini **→ Authorized redirect URIs → Add URI**:

```text
https://ALAMAT-PROJECT.vercel.app/api/integrations/google/callback
```

Biarkan alamat `localhost` tetap ada. Perubahan di Google bisa butuh beberapa menit sampai berlaku.

### 6. Periksa

1. Buka alamatnya di jendela penyamaran. Yang tampil harus halaman login, tanpa data apa pun.
2. Masuk dengan akun lain. Harus ditolak.
3. Masuk dengan akun pemilik. Website, keyword, artikel, dan angka Search Console harus sama dengan di komputer.

## Keamanan

- Login berlaku 30 hari per perangkat. Mengganti `OWNER_EMAIL` atau `GOOGLE_CLIENT_SECRET` langsung mengeluarkan semua perangkat.
- HP hilang? Ganti client secret di Google Cloud dan di Vercel, terbitkan ulang, lalu hubungkan ulang Search Console.
- Tanpa `OWNER_EMAIL`, tidak ada yang bisa masuk.
- Alamat preview Vercel sengaja tidak bisa dipakai login. Pakai alamat production.
- `.vercelignore` menahan `data/`, cadangan, dan file `.env` supaya tidak ikut terunggah.

## Kalau bermasalah

| Pesan | Penyebab |
|---|---|
| `redirect_uri_mismatch` dari Google | Alamat di langkah 5 belum sama persis |
| "Email pemilik (OWNER_EMAIL) belum diatur" | Langkah 2 terlewat, atau belum diterbitkan ulang sesudahnya |
| "Buka dashboard lewat alamat utamanya" | Dibuka lewat alamat preview |
| "Terjadi kesalahan di server" | Lihat **Project → Logs**. Paling sering `TURSO_DATABASE_URL` belum ada |
