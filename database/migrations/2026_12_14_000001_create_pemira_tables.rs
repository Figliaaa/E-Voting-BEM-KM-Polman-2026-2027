use laravel::db::{self, AnyTransaction};

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    // 1. Tabel Sesi Lokasi & Waktu Pemilihan (Sesi 1 & Sesi 2)
    db::query!(
        tx,
        "CREATE TABLE IF NOT EXISTS election_sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_code TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            location TEXT NOT NULL,
            start_time DATETIME NOT NULL,
            end_time DATETIME NOT NULL,
            status TEXT NOT NULL DEFAULT 'UPCOMING',
            time_override BOOLEAN NOT NULL DEFAULT 0
        )",
    )
    .unprepared()
    .await?;

    // 2. Tabel Daftar Pemilih Tetap (DPT)
    db::query!(
        tx,
        "CREATE TABLE IF NOT EXISTS voters (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nim TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            major TEXT NOT NULL,
            class_group TEXT NOT NULL,
            is_remote_allowed BOOLEAN NOT NULL DEFAULT 0,
            has_voted BOOLEAN NOT NULL DEFAULT 0,
            voted_session_id INTEGER NULL REFERENCES election_sessions(id),
            voted_via TEXT NULL
        )",
    )
    .unprepared()
    .await?;

    // 3. Tabel Pasangan Calon Presiden & Wakil Presiden KM
    db::query!(
        tx,
        "CREATE TABLE IF NOT EXISTS candidates (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            candidate_number INTEGER UNIQUE NOT NULL,
            president_name TEXT NOT NULL,
            vice_president_name TEXT NOT NULL,
            vision TEXT NOT NULL,
            mission TEXT NOT NULL,
            photo_path TEXT NOT NULL
        )",
    )
    .unprepared()
    .await?;

    // 4. Tabel Kotak Suara Anonim (ZERO-TRACE: Tanpa voter_id / NIM / presisi detik)
    db::query!(
        tx,
        "CREATE TABLE IF NOT EXISTS votes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            election_session_id INTEGER NOT NULL REFERENCES election_sessions(id),
            candidate_id INTEGER NOT NULL REFERENCES candidates(id),
            booth_identifier TEXT NOT NULL,
            cast_date DATE NOT NULL
        )",
    )
    .unprepared()
    .await?;

    // 5. Tabel Akun Panitia KPR
    db::query!(
        tx,
        "CREATE TABLE IF NOT EXISTS admin_users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'OPERATOR'
        )",
    )
    .unprepared()
    .await?;

    // 6. Tabel Log Audit Keamanan Panitia
    db::query!(
        tx,
        "CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            admin_id INTEGER NULL,
            session_id INTEGER NULL,
            action TEXT NOT NULL,
            description TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )",
    )
    .unprepared()
    .await?;

    // 7. Tabel Token Sesi Sementara Pemilih (Berlaku 5 Menit & Single-Use)
    db::query!(
        tx,
        "CREATE TABLE IF NOT EXISTS voter_tokens (
            token TEXT PRIMARY KEY,
            nim TEXT NOT NULL,
            election_session_id INTEGER NOT NULL,
            booth_identifier TEXT NOT NULL,
            voted_via TEXT NOT NULL,
            expires_at DATETIME NOT NULL
        )",
    )
    .unprepared()
    .await?;

    // 8. Tabel Cache bawaan (dibutuhkan oleh queue worker & cache store database)
 db::query!(
     tx,
     "CREATE TABLE IF NOT EXISTS cache (
         key TEXT PRIMARY KEY,
         value TEXT NOT NULL,
         expiration INTEGER NOT NULL
     )",
 )
 .unprepared()
 .await?;

 // 9. Tabel Jobs bawaan (dibutuhkan oleh queue worker database)
 db::query!(
     tx,
     "CREATE TABLE IF NOT EXISTS jobs (
         id INTEGER PRIMARY KEY AUTOINCREMENT,
         queue TEXT NOT NULL,
         payload TEXT NOT NULL,
         attempts INTEGER NOT NULL DEFAULT 0,
         reserved_at INTEGER NULL,
         available_at INTEGER NOT NULL,
         created_at INTEGER NOT NULL
     )",
 )
 .unprepared()
 .await?;

 db::query!(
     tx,
     "CREATE INDEX IF NOT EXISTS jobs_queue_index ON jobs (queue)",
 )
 .unprepared()
 .await?;

 // 10. Tabel Sessions bawaan (dibutuhkan oleh SESSION_DRIVER=database)
 db::query!(
     tx,
     "CREATE TABLE IF NOT EXISTS sessions (
         id TEXT PRIMARY KEY,
         user_id INTEGER NULL,
         ip_address TEXT NULL,
         user_agent TEXT NULL,
         payload TEXT NOT NULL,
         last_activity INTEGER NOT NULL
     )",
 )
 .unprepared()
 .await?;

 db::query!(
     tx,
     "CREATE INDEX IF NOT EXISTS sessions_user_id_index ON sessions (user_id)",
 )
 .unprepared()
 .await?;

 db::query!(
     tx,
     "CREATE INDEX IF NOT EXISTS sessions_last_activity_index ON sessions (last_activity)",
 )
 .unprepared()
 .await?;

 crate::pemira_seeders::run_initial_seed(tx).await?;
    Ok(())
}
