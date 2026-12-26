# PEMIRA KM POLMAN 2026–2027 (E-Voting System)

> **Status Proyek:** WIP (~20–30%) — Setup dasar backend, database SQLite, seeder dummy, serta antarmuka bilik suara & dashboard admin KPR sudah dapat dijalankan secara lokal.

Aplikasi *e-voting* berbasis web lokal untuk **Pemilihan Raya (PEMIRA) Presiden Keluarga Mahasiswa Politeknik Manufaktur Bandung (POLMAN) 2026–2027**. Sistem mengedepankan asas **LUBER JURDIL** dengan pemisahan mutlak (*zero-trace*) antara identitas pemilih (`voters`) dan data suara masuk (`votes`).

---

## Ringkasan Fitur & Arsitektur

* **Single-App:** Fokus penuh pada bilik suara dan dashboard rekapitulasi KPR (tanpa portal informasi terpisah).
* **Multi-Session Venue:** Satu ajang pemilihan (Presiden KM) dibagi dalam 2 sesi tempat & waktu berbeda (**Sesi 1: Kampus Majalengka**, **Sesi 2: Kampus Kanayakan — Rupantama**) dengan satu database terpadu agar tidak terjadi suara ganda.
* **Anonimitas Mutlak:** Tabel `votes` tidak menyimpan `voter_id`, NIM, maupun stempel waktu presisi detik.
* **Jalur Remote & Darurat:** Mendukung flag `is_remote_allowed` (mahasiswa magang via Cloudflare Tunnel) dan fitur *override* QR KTM rusak yang tercatat di `audit_logs`.
* **Real-Time (opsional):** Perolehan suara dapat disiarkan lewat Laravel Reverb (WebSocket); lihat bagian [Mengaktifkan Reverb](#mengaktifkan-reverb-real-time-opsional).

---

## Tech Stack

| Layer | Teknologi |
| :--- | :--- |
| **Backend** | Laravel Rust (`laravel-rust 0.2`, Axum/Tokio) |
| **Frontend** | Inertia.js + React + TypeScript + Tailwind CSS + Framer Motion |
| **Database** | SQLite (WAL Mode) |
| **Real-Time** | Laravel Reverb (WebSocket) |
| **QR Scanner** | `html5-qrcode` |
| **Reverse Proxy (Hari-H)** | Caddy (HTTPS lokal untuk akses kamera via LAN) |

---

## Prasyarat

Pastikan perangkat sudah terinstal:
* **Rust Toolchain** (`>= 1.99`)
* **Node.js** (`^22.18.0 || ^24.11.0 || >=26.0.0`) & `npm`
* **Git**

> **Penting:** Semua perintah aplikasi dijalankan lewat `cargo run -- <perintah>` (mis. `cargo run -- migrate`). CLI `laravel` di PATH (Laravel Installer PHP) **bukan** CLI aplikasi ini dan tidak mengenal perintah seperti `migrate` atau `dev`.

---

## Cara Menjalankan di Lokal (Quick Start)

1. **Clone repository & masuk ke folder proyek:**
   ```bash
   git clone https://github.com/Figliaaa/E-Voting-BEM-KM-Polman-2026-2027.git
   cd E-Voting-BEM-KM-Polman-2026-2027
   ```

2. **Install dependensi frontend:**
   ```bash
   npm install
   ```

3. **Siapkan file `.env`:**
   Salin `.env.example` menjadi `.env`:
   ```bash
   cp .env.example .env
   ```
   Nilai default yang dipakai aplikasi:
   ```env
   APP_URL=http://127.0.0.1:8000
   APP_KEY=

   DB_CONNECTION=sqlite
   DATABASE_URL="sqlite://database/pemira.sqlite?mode=rwc&journal_mode=wal&synchronous=normal&busy_timeout=5000"

   SESSION_DRIVER=database
   CACHE_STORE=database
   QUEUE_CONNECTION=database
   ```

4. **Generate `APP_KEY`:**
   ```bash
   cargo run -- key:generate
   ```

5. **Siapkan folder lokal:**
   ```bash
   mkdir -p database storage/backups public/images/candidates
   ```
   Di **PowerShell** gunakan:
   ```powershell
   New-Item -ItemType Directory -Force database, storage/backups, public/images/candidates
   ```

6. **Jalankan migrasi + seeder dummy:**
   ```bash
   cargo run -- migrate
   ```
   *(Catatan: seeder dummy dijalankan otomatis saat migrasi awal dari `src/pemira_seeders.rs`.)*

7. **Jalankan server development:**
   ```bash
   npm run dev
   ```
   Script ini menjalankan migrasi lalu menyalakan server aplikasi (`cargo run`), queue worker (`queue:work`), dan Vite secara bersamaan.

---

## Akses Aplikasi & Akun Dummy

* **Bilik Suara:** `http://127.0.0.1:8000`
* **Dashboard Panitia KPR:** `http://127.0.0.1:8000/kpr/dashboard`
* **Halaman Login KPR:** `http://127.0.0.1:8000/kpr/login`

### Akun Admin KPR (Dummy)
* **Username:** `kpr_admin`
* **Password:** `atminkapeer2027`

### Contoh DPT Dummy (untuk tes scan QR)
| NIM | Nama | Prodi | Kelas | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `225443001` | Abdul Majid | Teknik Otomasi Manufaktur dan Mekatronika | `2AEB-1` | Reguler |
| `225443002` | Ujang Kedu | Teknik Manufaktur | `2MEB-1` | Reguler |
| `224443010` | Icikiwir | Teknik Perancangan Manufaktur | `3DEB-2` | *Remote allowed* |
| `225443008` | Farhan Maulana | Teknik Otomasi Manufaktur dan Mekatronika | `2AEC-1` | Reguler |

> **Tips Uji Coba:** Jadwal default kedua sesi adalah **UPCOMING** (25–26 Januari 2027). Agar bisa langsung mengetes alur voting di `/`, login dulu ke `/kpr/login` atau `/kpr/dashboard`, lalu klik **Buka (Override Waktu)** pada Sesi 1.

### Jadwal Sesi Default

| Sesi | Lokasi | Waktu |
| :--- | :--- | :--- |
| Sesi 1 — Kampus Majalengka | Aula / Gedung Utama POLMAN Majalengka | 25 Januari 2027, 08.00–16.00 |
| Sesi 2 — Kampus Kanayakan | Rupantama, Kanayakan POLMAN | 26 Januari 2027, 08.00–16.00 |

---

## Perintah Penting

Semua perintah dijalankan dari root proyek:

| Perintah | Fungsi |
| :--- | :--- |
| `cargo run -- migrate` | Menjalankan migrasi yang belum dijalankan |
| `cargo run -- migrate:status` | Melihat status migrasi |
| `cargo run -- migrate:fresh` | Menghapus semua tabel lalu migrasi ulang + seed |
| `cargo run -- key:generate` | Membuat `APP_KEY` di `.env` |
| `cargo run -- route:list` | Menampilkan daftar route |
| `cargo run -- serve --port 8001` | Menjalankan server di port tertentu |
| `cargo run -- queue:work` | Menjalankan queue worker |
| `cargo run -- reverb:start` | Menjalankan server WebSocket Reverb |

---

## Mengaktifkan Reverb (Real-Time, Opsional)

Secara default `.env.example` memakai `BROADCAST_CONNECTION=log` dan `REVERB_*` kosong, sehingga dashboard **tidak** menerima update otomatis — perolehan suara baru berubah setelah aksi atau reload halaman.

Untuk mengaktifkan update real-time di lokal:

1. Isi variabel Reverb di `.env` (contoh):
   ```env
   BROADCAST_CONNECTION=reverb
   REVERB_APP_ID=pemira
   REVERB_APP_KEY=kunci-app-lokal
   REVERB_APP_SECRET=rahasia-app-lokal
   REVERB_HOST=localhost
   REVERB_PORT=8080
   REVERB_SCHEME=http
   ```
2. Pastikan `VITE_REVERB_*` di `.env` mengacu ke nilai yang sama (sudah tersedia di `.env.example`).
3. Jalankan Reverb di terminal terpisah:
   ```bash
   cargo run -- reverb:start
   ```
4. Restart `npm run dev` agar Vite membaca ulang variabel `VITE_REVERB_*`.

> Dashboard mendengarkan channel `pemira.live` untuk event `VoteCastEvent` yang dikirim saat suara berhasil masuk.

---

## Uji Coba LAN dengan Caddy (Hari-H)

Browser hanya mengizinkan kamera (QR scanner) pada **localhost/127.0.0.1** atau **HTTPS**. Untuk uji coba multi-laptop lewat jaringan LAN:

1. Sesuaikan alamat di `Caddyfile` (saat ini `pemira.local, 10.123.159.142`) dengan IP/hostname mesin server.
2. Caddy meneruskan trafik aplikasi ke `127.0.0.1:8001` dan Reverb `/app/*` ke `127.0.0.1:8081`. Jalankan aplikasi dan Reverb di port tersebut:
   ```bash
   cargo run -- serve --port 8001
   REVERB_SERVER_PORT=8081 cargo run -- reverb:start
   ```
   (Di PowerShell: `$env:REVERB_SERVER_PORT = '8081'; cargo run -- reverb:start`.)
3. Bila memakai Reverb lewat Caddy HTTPS, atur di `.env`:
   ```env
   REVERB_HOST=pemira.local
   REVERB_PORT=443
   REVERB_SCHEME=https
   REVERB_SERVER_PORT=8081
   ```
   lalu restart Vite agar `VITE_REVERB_PORT`/`VITE_REVERB_SCHEME` ikut berubah.
4. Jalankan Caddy dengan `Caddyfile` tersebut, lalu akses `https://pemira.local` (atau IP LAN) dari perangkat lain.

---

## Foto Paslon

Foto pasangan calon dibaca dari path yang tersimpan di kolom `candidates.photo_path`:

* `public/images/candidates/paslon-1.jpg`
* `public/images/candidates/paslon-2.jpg`

Folder `public/images/candidates/` sengaja kosong di repository. Bila file belum tersedia, halaman bilik suara otomatis menampilkan placeholder **lokal** (SVG bawaan, tanpa koneksi internet).

Data paslon (nama, visi, misi) pada seeder masih berbentuk placeholder (`Calon Presiden 01` dst.). Ganti lewat tabel `candidates` di database sebelum demo/hari-H.

---

## Pengujian & Linting

```bash
# Backend
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test

# Frontend
npm run types:check
npm run check
npm run build
```

> **Catatan pengujian:** `cargo test` berjalan di SQLite lokal. `src/testing.rs` mengarahkan `DATABASE_URL` test ke path absolut SQLite (dengan forward slash) agar `refresh_database` bekerja di Windows maupun Unix — setiap test memakai salinan database terpisah yang di-rollback otomatis. CI (`.github/workflows/ci.yml`) juga menjalankan rangkaian perintah yang sama.

---

## Troubleshooting

| Gejala | Penyebab & Solusi |
| :--- | :--- |
| `Command "migrate" is not defined` saat menjalankan `laravel migrate` | `laravel` di PATH adalah Laravel Installer PHP. Gunakan `cargo run -- migrate`. |
| `npm run dev` berhenti di langkah migrasi | Pastikan toolchain Rust tersedia dan `cargo run -- migrate` berhasil dijalankan manual. |
| Kamera QR tidak bisa dibuka | Browser butuh secure context. Akses lewat `http://127.0.0.1:8000`/`http://localhost:8000`, atau gunakan Caddy HTTPS untuk akses LAN. |
| Quick count tidak berubah otomatis | Reverb belum aktif (`BROADCAST_CONNECTION=log`). Ikuti bagian [Mengaktifkan Reverb](#mengaktifkan-reverb-real-time-opsional). |
| Foto paslon tidak tampil | Tambahkan `paslon-1.jpg` dan `paslon-2.jpg` di `public/images/candidates/`, atau biarkan placeholder dipakai. |
| Port 8000 sudah dipakai | Jalankan `cargo run -- serve --port 8001` (sesuaikan `APP_URL` bila perlu). |
| Ingin mereset data uji coba | Hentikan server (`Ctrl + C`), hapus `database/pemira.sqlite*` (termasuk `-wal`/`-shm`), lalu jalankan `cargo run -- migrate`. |

---

## Catatan untuk Tim

* **Jangan commit** file sensitif/lokal ke GitHub: `.env`, `database/*.sqlite*` (termasuk `-wal`/`-shm`), `storage/backups/`, `target/`, `node_modules/`, dan `public/build/`. Pola-pola ini sudah diabaikan di `.gitignore`.
* Untuk pengembangan lokal di laptop sendiri, cukup akses lewat `http://127.0.0.1:8000` (browser tetap mengizinkan webcam di `127.0.0.1`/`localhost`). **Caddy (HTTPS lokal)** baru diperlukan saat uji coba multi-laptop melalui IP jaringan LAN.
* Jika ingin mereset data uji coba ke kondisi awal, hentikan server (`Ctrl + C`), hapus `database/pemira.sqlite*`, lalu jalankan `cargo run -- migrate` kembali.
