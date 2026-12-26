# PEMIRA KM POLMAN 2026–2027 (E-Voting System)

> **Status Proyek:** WIP (~20–30%) — Setup dasar backend, database SQLite, seeder dummy, serta antarmuka bilik suara & dashboard admin KPR sudah dapat dijalankan secara lokal.

Aplikasi *e-voting* berbasis web lokal untuk **Pemilihan Raya (PEMIRA) Presiden Keluarga Mahasiswa Politeknik Manufaktur Bandung (POLMAN) 2026–2027**. Sistem mengedepankan asas **LUBER JURDIL** dengan pemisahan mutlak (*zero-trace*) antara identitas pemilih (`voters`) dan data suara masuk (`votes`).

---

## Ringkasan Fitur & Arsitektur

* **Single-App:** Fokus penuh pada bilik suara dan dashboard rekapitulasi KPR (tanpa portal informasi terpisah).
* **Multi-Session Venue:** Satu ajang pemilihan (Presiden KM) dibagi dalam 2 sesi tempat & waktu berbeda (**Sesi 1: Kampus Majalengka**, **Sesi 2: Kampus Kanayakan — Rupantama**) dengan satu database terpadu agar tidak terjadi suara ganda.
* **Anonimitas Mutlak:** Tabel `votes` tidak menyimpan `voter_id`, NIM, maupun stempel waktu presisi detik.
* **Jalur Remote & Darurat:** Mendukung flag `is_remote_allowed` (mahasiswa magang via Cloudflare Tunnel) dan fitur *override* QR KTM rusak yang tercatat di `audit_logs`.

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
* **Node.js** (`>= 20`) & `npm`
* **Laravel CLI** (versi terbaru yang mendukung `--rust`)

---

## Cara Menjalankan di Lokal (Quick Start)

1. **Clone repository & masuk ke folder proyek:**
   ```bash
   git clone <URL_REPO_GITHUB>
   cd pemira-2027
   ```

2. **Install dependensi frontend:**
   ```bash
   npm install
   ```

3. **Siapkan file `.env`:**
   Salin `.env.example` menjadi `.env` (atau sesuaikan nilainya):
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

5. **Siapkan folder database & jalankan migrasi + seeder dummy:**
   ```bash
   mkdir -p database storage/backups public/images/candidates
   laravel migrate
   ```
   *(Catatan: seeder dummy dijalankan otomatis saat migrasi awal dari `src/pemira_seeders.rs`.)*

6. **Jalankan server development:**
   ```bash
   laravel dev
   ```

---

## Akses Aplikasi & Akun Dummy

* **Bilik Suara:** `http://127.0.0.1:8000`
* **Dashboard Panitia KPR:** `http://127.0.0.1:8000/kpr/dashboard`

### Akun Admin KPR (Dummy)
* **Username:** `kpr_admin`
* **Password:** `atminkapeer2027`

### Contoh DPT Dummy (untuk tes scan QR)
* `225443001` — Abdul Majid (`2AEB-1`, reguler)
* `225443002` — Rizal Pratama (`2MEB-1`, reguler)
* `224443010` — Farhan Maulana (`3DEB-2`, *remote allowed*)

> **Tips Uji Coba:** Jadwal default kedua sesi adalah **UPCOMING** (Januari 2027). Agar bisa langsung mengetes alur voting di `/`, login dulu ke `/kpr/dashboard` lalu klik **Buka (Override Waktu)** pada Sesi 1.

---

## Catatan untuk Tim

* **Jangan commit** file sensitif/lokal ke GitHub: `.env`, `database/pemira.sqlite` (beserta `-wal`/`-shm`), `storage/backups/`, `target/`, dan `node_modules/`.
* Untuk pengembangan lokal di laptop sendiri, cukup akses lewat `http://127.0.0.1:8000` (browser tetap mengizinkan webcam di `127.0.0.1`/`localhost`). **Caddy (HTTPS lokal)** baru diperlukan saat uji coba multi-laptop melalui IP jaringan LAN.
* Jika ingin mereset data uji coba ke kondisi awal, hentikan server (`Ctrl + C`), hapus `database/pemira.sqlite*`, lalu jalankan `laravel migrate` kembali.