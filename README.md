# GIBEI Voting — Pemilihan Presiden & Wakil Presiden

Aplikasi voting berbasis skor: setiap pemilih memberi nilai 1–10 untuk **setiap** pasangan calon,
dan pemenangnya adalah pasangan dengan rata-rata tertinggi.

```
Browser (React)  ──HTTPS + cookie sesi──▶  Server API (Express, folder server/)  ──token──▶  Turso (libSQL)
```

Browser **tidak pernah** terhubung langsung ke database. Token Turso hanya ada di server, jadi
pemilih tidak bisa membaca atau mengubah data selain lewat API yang sudah dibatasi.

## Struktur folder

| Folder | Isi |
|---|---|
| `src/` | Website (React + Vite) |
| `server/` | API: login, surat suara, panel admin |
| `shared/` | Aturan validasi yang dipakai website, server, dan skrip |
| `scripts/` | Perintah CLI: buat tabel, impor pemilih, buat admin |
| `api/index.js` | Titik masuk untuk Vercel |
| `data/` | File CSV pemilih dan database lokal (diabaikan git — berisi data pribadi) |

## Setup pertama kali

### 1. Buat database Turso

1. Daftar/masuk di <https://app.turso.tech>.
2. Buat database baru bertipe **libSQL**, lokasi **Singapore** (`aws-ap-southeast-1`). Jika memilih lokasi lain,
   samakan juga nilai `regions` di `vercel.json` agar server dekat dengan database (Tokyo = `hnd1`, Mumbai = `bom1`).
3. Salin **Database URL** (diawali `libsql://`).
4. Buat **token** untuk database tersebut (akses read & write).

Alternatif lewat Turso CLI: `turso db create gibei-voting`, lalu `turso db show gibei-voting --url`
dan `turso db tokens create gibei-voting`.

### 2. Isi `.env`

Salin `.env.example` menjadi `.env`, lalu isi:

```
TURSO_DATABASE_URL=libsql://nama-database-anda.turso.io
TURSO_AUTH_TOKEN=token-dari-langkah-1
```

> Jangan pernah memberi awalan `VITE_` pada variabel ini — semua variabel `VITE_*` ikut terkirim
> ke browser dan bisa dibaca siapa saja.

### 3. Buat tabel, impor pemilih, buat admin

```bash
npm install
npm run db:migrate
npm run db:import -- data/staf-gibei-2026.csv --dry-run   # cek dulu tanpa menyimpan
npm run db:import -- data/staf-gibei-2026.csv
npm run admin:create -- --username admin.gibei --name "Nama Anda"
```

`admin:create` membuat password acak yang kuat dan menampilkannya **sekali**. Simpan di password
manager. Menjalankan perintah ini lagi dengan username yang sama akan me-reset password-nya.

### 4. Jalankan secara lokal

```bash
npm run dev
```

Buka <http://localhost:3000>. Perintah ini menjalankan website (port 3000) dan API (port 8787)
sekaligus.

### 5. Tambahkan pasangan calon

Masuk sebagai admin → **Manage Access** → tab **Candidates** → **Add Candidate**.

## Akun

- **Pemilih:** username = NIM, password = NIM.
- **Admin:** username + password sendiri (minimal 12 karakter), dibuat lewat `admin:create`
  atau dari tab **Admins** di website.
- **Staf baru:** tambah satu per satu dengan **Add Voter**, atau sekaligus dengan
  **Import CSV / Excel** (file harus memiliki kolom `NIM` dan `Nama Lengkap`). NIM yang sudah
  terdaftar dilewati, jadi mengimpor file yang sama dua kali tetap aman.

## Deploy

### Opsi A — Vercel

1. Push proyek ini ke GitHub.
2. Di Vercel: **Add New → Project**, pilih repository tersebut. **Root Directory** dibiarkan `./`.
3. Tambahkan Environment Variables `TURSO_DATABASE_URL` dan `TURSO_AUTH_TOKEN`.
4. Deploy. `vercel.json` sudah mengatur rute API, rute halaman, dan header keamanan.

### Opsi B — Render / Railway / VPS (satu server Node)

- Build command: `npm install && npm run build`
- Start command: `npm start`
- Environment variables: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` (`PORT` biasanya diisi otomatis
  oleh platform)

Server ini melayani website sekaligus API.

## Keamanan dan privasi

- **Surat suara anonim.** Tabel `ballots` tidak menyimpan NIM, nama, sesi, maupun waktu, dan
  urutan penyimpanannya acak. Admin hanya melihat total suara dan jumlah pemilih yang sudah
  memilih. Ekspor Excel juga hanya berisi surat suara tanpa identitas, dalam urutan acak.
- **Satu orang satu suara.** Penandaan "sudah memilih" dan penyimpanan surat suara terjadi
  dalam satu transaksi database. Sudah diuji dengan 6 request paralel: hanya 1 yang diterima.
- **Password** disimpan sebagai hash scrypt, tidak pernah dalam bentuk teks biasa.
- **Sesi** memakai cookie `HttpOnly` + `SameSite=Strict` (dan `Secure` di HTTPS), sehingga tidak
  bisa dibaca oleh JavaScript. Sesi pemilih berlaku 2 jam, sesi admin 8 jam.
- **Batas percobaan login:** 5 password salah mengunci akun selama 15 menit; 60 kegagalan dari
  satu IP juga dikunci selama 15 menit.
- **Perlindungan CSRF:** request dari situs lain ditolak (pemeriksaan Origin, body wajib JSON,
  cookie SameSite).
- **Header keamanan:** Content-Security-Policy, HSTS, larangan iframe, `nosniff`.
- **Data minimal:** dari CSV hanya NIM dan nama yang disimpan; email dan jenis kelamin tidak.

**Keterbatasan yang perlu dipahami:** karena password = NIM, siapa pun yang mengetahui NIM
seseorang bisa masuk dan memilih atas nama orang tersebut. Jika itu terjadi, pemilih asli akan
melihat pesan "sudah memilih", tetapi suara tersebut tidak bisa dibatalkan satu per satu karena
surat suara memang anonim.

## Live score

Dashboard admin → **Live Score** membuka layar untuk ditampilkan ke peserta (ada tombol
**Fullscreen**). Isinya rata-rata nilai tiap paslon, diperbarui setiap 3 detik; peringkat muncul jika
paslon lebih dari satu. Halaman ini hanya bisa dibuka admin.

Catatan privasi: saat suara masih sedikit, orang yang melihat layar bisa menebak nilai pemilih yang
baru saja mengirim (suara pertama = rata-ratanya sendiri).

## Checklist hari pemilihan

1. Pastikan semua pasangan calon sudah benar di tab **Candidates**.
2. Jika sebelumnya ada uji coba voting, buka Dashboard → **Ballot box** → **Delete All** sebelum
   pemilihan dibuka.
3. Jangan mengubah daftar calon saat voting sedang berlangsung. Pemilih yang sedang membuka
   halaman voting akan diminta memuat ulang halaman.
4. Setelah selesai, gunakan **Export** di Dashboard untuk mengunduh laporan Excel.

## Daftar perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan website dan API secara lokal |
| `npm run build` | Membuat build website ke `dist/` |
| `npm start` | Menjalankan server produksi (website + API) |
| `npm run db:migrate` | Membuat tabel (aman dijalankan berulang kali) |
| `npm run db:import -- <file> [--dry-run]` | Mengimpor pemilih dari file CSV atau Excel |
| `npm run admin:create -- --username <u> --name "<nama>"` | Membuat admin atau me-reset password admin |
