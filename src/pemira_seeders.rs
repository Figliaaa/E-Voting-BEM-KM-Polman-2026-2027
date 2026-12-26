use argon2::{
    Argon2,
    password_hash::{PasswordHasher, SaltString, rand_core::OsRng},
};
use laravel::db::{self, AnyTransaction};

pub async fn run_initial_seed(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    // 1. Seed 2 Sesi Lokasi & Waktu
    db::query!(
        tx,
        "INSERT OR IGNORE INTO election_sessions
            (id, session_code, name, location, start_time, end_time, status)
         VALUES
            (1, 'SESI_1_MAJALENGKA', 'Sesi 1 — Kampus Majalengka', 'Aula / Gedung Utama POLMAN MAJALENGKA', '2027-01-25 08:00:00', '2027-01-25 16:00:00', 'UPCOMING'),
            (2, 'SESI_2_KANAYAKAN', 'Sesi 2 — Kampus Kanayakan', 'Rupantama, Kanayakan POLMAN', '2027-01-26 08:00:00', '2027-01-26 16:00:00', 'UPCOMING')",
    )
    .unprepared()
    .await?;

    // 2. Hash Password Super Admin KPR (Argon2id)
    let salt = SaltString::generate(&mut OsRng);
    let hash = Argon2::default()
        .hash_password(b"atminkapeer2027", &salt)
        .expect("Gagal hash password admin")
        .to_string();

    // Catatan: pada `laravel-rust 0.2.0`, `tx` sudah masuk sebagai argumen pertama
    // di `db::query!(tx, ...)`. Karena saya belum melihat contoh query berparameter
    // yang sudah sukses compile di handler proyekmu (mis. `admin.rs`), pastikan
    // cara bind `hash` di baris ini sama persis dengan pola di proyekmu (hapus
    // `.execute_global()` lama dan jangan pakai `&mut *tx` lagi).
    db::query!(
        tx,
        "INSERT OR IGNORE INTO admin_users (id, username, password_hash, role)
         VALUES (1, 'kpr_admin', {hash}, 'SUPER_ADMIN')",
    )
    .insert()
    .await?;

    // 3. Seed Pasangan Calon
    db::query!(
        tx,
        "INSERT OR IGNORE INTO candidates
            (id, candidate_number, president_name, vice_president_name, vision, mission, photo_path)
         VALUES
            (1, 1, 'Calon Presiden 01', 'Calon Wakil 01', 'Mewujudkan KM POLMAN yang Inovatif, Kolaboratif, dan Berintegritas.', '1. Digitalisasi layanan aspirasi mahasiswa.\n2. Sinergi riset dan karya antar-himpunan.', '/images/candidates/paslon-1.jpg'),
            (2, 2, 'Calon Presiden 02', 'Calon Wakil 02', 'KM POLMAN Progresif, Inklusif, dan Berdaya Saing Nasional.', '1. Penguatan advokasi kesejahteraan mahasiswa.\n2. Akselerasi prestasi teknologi manufaktur.', '/images/candidates/paslon-2.jpg')",
    )
    .unprepared()
    .await?;

    // 4. Seed DPT Awal
    db::query!(
        tx,
        "INSERT OR IGNORE INTO voters
            (nim, name, major, class_group, is_remote_allowed)
         VALUES
            ('225443001', 'Abdul Majid', 'Teknik Otomasi Manufaktur dan Mekatronika', '2AEB-1', 0),
            ('225443002', 'Ujang Kedu', 'Teknik Manufaktur', '2MEB-1', 0),
            ('224443010', 'Icikiwir', 'Teknik Perancangan Manufaktur', '3DEB-2', 1),
            ('225443008', 'Farhan Maulana', 'Teknik Otomasi Manufaktur dan Mekatronika', '2AEC-1', 0)
        ",
    )
    .unprepared()
    .await?;

    Ok(())
}
