use argon2::{Argon2, PasswordVerifier, password_hash::PasswordHash};
use chrono::Local;
use laravel::db;
use laravel::http::{Json, Request, Response, StatusCode};
use laravel::inertia::{self, Page, props};
use laravel::prelude::{Redirect, Session};
use laravel::rate_limit::{self, Limit};
use rand::{Rng, distributions::Alphanumeric};

#[laravel::input]
pub struct AdminLoginPayload {
    pub username: String,
    pub password: String,
}

#[laravel::input]
pub struct ToggleSessionPayload {
    pub session_id: i64,
    pub status: String, // "OPEN" | "CLOSED"
    pub time_override: Option<bool>,
}

#[laravel::input]
pub struct ManualOverridePayload {
    pub nim: String,
    pub reason: String,
    pub booth_identifier: String,
}

/// Halaman Login Panitia KPR
pub async fn login_page() -> laravel::Result<Page> {
    Ok(inertia::render("Admin/Login", props! {}))
}

/// Proses Login Panitia (Argon2id)
pub async fn login(session: Session, req: Request) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let payload: AdminLoginPayload = req.json()?;

    // Batasi percobaan gagal: 5 kali per menit per username + IP.
    let limit = Limit::per_minute(5);
    let throttle_key = format!("kpr-login:{}|{}", payload.username.to_lowercase(), req.ip());
    rate_limit::check(&throttle_key, limit).await??;

    let admin_opt = db::query!(
        "SELECT id, username, password_hash, role FROM admin_users WHERE username = {payload.username} LIMIT 1"
    )
    .select_one()
    .await?;

    let Some(admin) = admin_opt else {
        rate_limit::hit(&throttle_key, limit).await?;
        record_failed_login(&payload.username, req.ip().to_string()).await?;
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({ "ok": false, "message": "Username atau kata sandi panitia salah." })),
        ));
    };

    let hash_str: String = admin.try_get("password_hash")?;
    let parsed_hash = PasswordHash::new(&hash_str).map_err(|_| laravel::Error::msg("Invalid hash"))?;

    if Argon2::default()
        .verify_password(payload.password.as_bytes(), &parsed_hash)
        .is_err()
    {
        rate_limit::hit(&throttle_key, limit).await?;
        record_failed_login(&payload.username, req.ip().to_string()).await?;
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({ "ok": false, "message": "Username atau kata sandi panitia salah." })),
        ));
    }

    rate_limit::clear(&throttle_key).await?;

    let admin_id: i64 = admin.try_get("id")?;
    session.regenerate()?;
    session.put("kpr_admin_id", admin_id);

    db::query!(
        "INSERT INTO audit_logs (admin_id, action, description) VALUES ({admin_id}, 'ADMIN_LOGIN', 'Panitia KPR masuk ke dashboard')"
    )
    .insert()
    .await?;

    Ok((StatusCode::OK, Json(serde_json::json!({ "ok": true }))))
}

async fn record_failed_login(username: &str, ip: String) -> laravel::Result<()> {
    let description = format!("Percobaan login gagal untuk username {username} dari {ip}");
    db::query!("INSERT INTO audit_logs (action, description) VALUES ('ADMIN_LOGIN_FAILED', {description})")
        .insert()
        .await?;
    Ok(())
}

/// Keluar dari sesi Panitia KPR
pub async fn logout(session: Session) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    if let Some(admin_id) = session.get::<i64>("kpr_admin_id") {
        db::query!(
            "INSERT INTO audit_logs (admin_id, action, description)
             VALUES ({admin_id}, 'ADMIN_LOGOUT', 'Panitia KPR keluar dari dashboard')"
        )
        .insert()
        .await?;
    }

    session.invalidate()?;

    Ok((StatusCode::OK, Json(serde_json::json!({ "ok": true }))))
}

/// Dashboard Admin & Live Quick Count
pub async fn dashboard(req: Request) -> laravel::Result<Response> {
    if req.session()?.get::<i64>("kpr_admin_id").is_none() {
        return Ok(Response::new(Redirect::to("/kpr/login")));
    }

    let sessions_rows = db::query!(
        "SELECT s.id, s.session_code, s.name, s.location, s.start_time, s.end_time, s.status, s.time_override,
                (SELECT COUNT(*) FROM votes v WHERE v.election_session_id = s.id) AS vote_count
         FROM election_sessions s ORDER BY s.id ASC"
    )
    .select()
    .await?;

    let tally_rows = db::query!(
        "SELECT c.id, c.candidate_number, c.president_name, c.vice_president_name,
                (SELECT COUNT(*) FROM votes v WHERE v.candidate_id = c.id) AS total_votes
         FROM candidates c ORDER BY c.candidate_number ASC"
    )
    .select()
    .await?;

    let logs_rows = db::query!("SELECT id, action, description, created_at FROM audit_logs ORDER BY id DESC LIMIT 15")
        .select()
        .await?;

    let blank_votes: i64 = db::query!("SELECT COUNT(*) AS cnt FROM votes WHERE is_blank = 1")
        .scalar::<i64>()
        .await?
        .ok_or_else(|| laravel::Error::msg("Blank vote count query returned no result"))?;

    let total_dpt: i64 = db::query!("SELECT COUNT(*) AS cnt FROM voters")
        .scalar::<i64>()
        .await?
        .ok_or_else(|| laravel::Error::msg("Voter count query returned no result"))?;
    let total_voted: i64 = db::query!("SELECT COUNT(*) AS cnt FROM voters WHERE has_voted = 1")
        .scalar::<i64>()
        .await?
        .ok_or_else(|| laravel::Error::msg("Voted count query returned no result"))?;
    let remote_voted: i64 = db::query!("SELECT COUNT(*) AS cnt FROM voters WHERE voted_via = 'REMOTE_TUNNEL'")
        .scalar::<i64>()
        .await?
        .ok_or_else(|| laravel::Error::msg("Remote vote count query returned no result"))?;

    let participation_rows = db::query!(
        "SELECT major, class_group,
                COUNT(*) AS total,
                SUM(CASE WHEN has_voted = 1 THEN 1 ELSE 0 END) AS voted
         FROM voters
         GROUP BY major, class_group
         ORDER BY major ASC, class_group ASC"
    )
    .select()
    .await?;

    let sessions: Vec<serde_json::Value> = sessions_rows
        .into_iter()
        .map(|r| {
            Ok(serde_json::json!({
                "id": r.try_get::<i64>("id")?,
                "session_code": r.try_get::<String>("session_code")?,
                "name": r.try_get::<String>("name")?,
                "location": r.try_get::<String>("location")?,
                "start_time": r.try_get::<String>("start_time")?,
                "end_time": r.try_get::<String>("end_time")?,
                "status": r.try_get::<String>("status")?,
                "time_override": r.try_get::<bool>("time_override")?,
                "vote_count": r.try_get::<i64>("vote_count")?,
            }))
        })
        .collect::<laravel::Result<_>>()?;

    let candidates: Vec<serde_json::Value> = tally_rows
        .into_iter()
        .map(|r| {
            Ok(serde_json::json!({
                "id": r.try_get::<i64>("id")?,
                "candidate_number": r.try_get::<i64>("candidate_number")?,
                "president_name": r.try_get::<String>("president_name")?,
                "vice_president_name": r.try_get::<String>("vice_president_name")?,
                "total_votes": r.try_get::<i64>("total_votes")?,
            }))
        })
        .collect::<laravel::Result<_>>()?;

    let audit_logs: Vec<serde_json::Value> = logs_rows
        .into_iter()
        .map(|r| {
            Ok(serde_json::json!({
                "id": r.try_get::<i64>("id")?,
                "action": r.try_get::<String>("action")?,
                "description": r.try_get::<String>("description")?,
                "created_at": r.try_get::<String>("created_at")?,
            }))
        })
        .collect::<laravel::Result<_>>()?;

    let participation: Vec<serde_json::Value> = participation_rows
        .into_iter()
        .map(|r| {
            Ok(serde_json::json!({
                "major": r.try_get::<String>("major")?,
                "class_group": r.try_get::<String>("class_group")?,
                "total": r.try_get::<i64>("total")?,
                "voted": r.try_get::<i64>("voted")?,
            }))
        })
        .collect::<laravel::Result<_>>()?;

    Ok(Response::new(inertia::render(
        "Admin/Dashboard",
        props! {
            "sessions" => sessions,
            "candidates" => candidates,
            "auditLogs" => audit_logs,
            "participation" => participation,
            "stats" => serde_json::json!({
                "totalDpt": total_dpt,
                "totalVoted": total_voted,
                "remoteVoted": remote_voted,
                "blankVotes": blank_votes,
            })
        },
    )))
}

/// Kontrol Buka/Tutup Sesi (Hanya boleh 1 sesi OPEN pada satu waktu)
pub async fn toggle_session(
    session: Session,
    Json(payload): Json<ToggleSessionPayload>,
) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let Some(admin_id) = session.get::<i64>("kpr_admin_id") else {
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({ "ok": false, "message": "Sesi admin tidak valid." })),
        ));
    };

    let time_override = payload.time_override.unwrap_or(false);
    let action = if payload.status == "OPEN" {
        "SESSION_OPENED"
    } else {
        "SESSION_CLOSED"
    };
    let desc = format!(
        "Sesi ID {} diubah status menjadi {} (time_override={})",
        payload.session_id, payload.status, time_override
    );

    db::transaction(async |tx| {
        if payload.status == "OPEN" {
            // Pastikan semua sesi lain ditutup agar tidak ada dua sesi aktif bersamaan
            db::query!(
                tx,
                "UPDATE election_sessions SET status = 'CLOSED' WHERE status = 'OPEN'"
            )
            .update()
            .await?;
        }

        db::query!(
            tx,
            "UPDATE election_sessions
             SET status = {payload.status}, time_override = {time_override}
             WHERE id = {payload.session_id}"
        )
        .update()
        .await?;

        db::query!(
            tx,
            "INSERT INTO audit_logs (admin_id, session_id, action, description)
             VALUES ({admin_id}, {payload.session_id}, {action}, {desc})"
        )
        .insert()
        .await?;

        Ok(())
    })
    .await?;

    Ok((StatusCode::OK, Json(serde_json::json!({ "ok": true }))))
}

/// Login Darurat Teraudit apabila QR KTM fisik rusak
pub async fn manual_qr_override(
    session: Session,
    Json(payload): Json<ManualOverridePayload>,
) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let Some(admin_id) = session.get::<i64>("kpr_admin_id") else {
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({ "ok": false, "message": "Unauthorized" })),
        ));
    };

    if payload.reason.trim().len() < 8 {
        return Ok((
            StatusCode::BAD_REQUEST,
            Json(
                serde_json::json!({ "ok": false, "message": "Alasan override darurat wajib diisi minimal 8 karakter." }),
            ),
        ));
    }

    let session_row = db::query!("SELECT id, name FROM election_sessions WHERE status = 'OPEN' LIMIT 1")
        .select_one()
        .await?;

    let Some(session) = session_row else {
        return Ok((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "ok": false, "message": "Tidak ada sesi pemilihan yang berstatus OPEN." })),
        ));
    };

    let session_id: i64 = session.try_get("id")?;
    let voter_opt =
        db::query!("SELECT nim, name, major, class_group, has_voted FROM voters WHERE nim = {payload.nim} LIMIT 1")
            .select_one()
            .await?;

    let Some(voter) = voter_opt else {
        return Ok((
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "ok": false, "message": "NIM tidak ditemukan di DPT." })),
        ));
    };

    if voter.try_get::<bool>("has_voted")? {
        return Ok((
            StatusCode::CONFLICT,
            Json(serde_json::json!({ "ok": false, "message": "Mahasiswa ini sudah memberikan suara." })),
        ));
    }

    let token: String = rand::thread_rng()
        .sample_iter(&Alphanumeric)
        .take(48)
        .map(char::from)
        .collect();

    db::query!("DELETE FROM voter_tokens WHERE nim = {payload.nim}")
        .delete()
        .await?;
    db::query!(
        "INSERT INTO voter_tokens (token, nim, election_session_id, booth_identifier, voted_via, expires_at)
         VALUES ({token}, {payload.nim}, {session_id}, {payload.booth_identifier}, 'MANUAL_OVERRIDE', datetime('now', '+5 minutes'))"
    )
    .insert()
    .await?;

    let desc = format!(
        "Override QR rusak untuk NIM {} di {}. Alasan: {}",
        payload.nim, payload.booth_identifier, payload.reason
    );
    db::query!(
        "INSERT INTO audit_logs (admin_id, session_id, action, description)
         VALUES ({admin_id}, {session_id}, 'MANUAL_QR_OVERRIDE', {desc})"
    )
    .insert()
    .await?;

    Ok((
        StatusCode::OK,
        Json(serde_json::json!({
            "ok": true,
            "voter_token": token,
            "voter": {
                "nim": voter.try_get::<String>("nim")?,
                "name": voter.try_get::<String>("name")?,
                "major": voter.try_get::<String>("major")?,
                "class_group": voter.try_get::<String>("class_group")?,
            },
            "session_name": session.try_get::<String>("name")?,
        })),
    ))
}

/// Backup SQLite Aman Tanpa Mengunci Transaksi (VACUUM INTO)
pub async fn backup_database(req: Request) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let Some(admin_id) = req.session()?.get::<i64>("kpr_admin_id") else {
        return Ok((StatusCode::UNAUTHORIZED, Json(serde_json::json!({ "ok": false }))));
    };

    let filename = format!(
        "storage/backups/pemira_backup_{}.sqlite",
        Local::now().format("%Y%m%d_%H%M%S")
    );
    db::query!("VACUUM INTO {filename}").statement().await?;

    let size_bytes = std::fs::metadata(&filename).map(|meta| meta.len()).unwrap_or(0);
    let description = format!("{filename} ({size_bytes} bytes)");
    db::query!(
        "INSERT INTO audit_logs (admin_id, action, description)
         VALUES ({admin_id}, 'BACKUP_CREATED', {description})"
    )
    .insert()
    .await?;

    Ok((
        StatusCode::OK,
        Json(serde_json::json!({ "ok": true, "file": filename })),
    ))
}

/// Ekspor Berita Acara Rekapitulasi (CSV)
pub async fn export_csv(session: Session) -> laravel::Result<Response> {
    let Some(admin_id) = session.get::<i64>("kpr_admin_id") else {
        return Ok(Response::new(Redirect::to("/kpr/login")));
    };

    let total_votes: i64 = db::query!("SELECT COUNT(*) AS cnt FROM votes")
        .scalar::<i64>()
        .await?
        .ok_or_else(|| laravel::Error::msg("Vote count query returned no result"))?;
    let total_dpt: i64 = db::query!("SELECT COUNT(*) AS cnt FROM voters")
        .scalar::<i64>()
        .await?
        .ok_or_else(|| laravel::Error::msg("Voter count query returned no result"))?;

    let description = format!("Berita acara rekapitulasi diunduh ({total_votes} suara dari {total_dpt} DPT)");
    db::query!(
        "INSERT INTO audit_logs (admin_id, action, description)
         VALUES ({admin_id}, 'CSV_EXPORTED', {description})"
    )
    .insert()
    .await?;

    let rows = db::query!(
        "SELECT c.candidate_number, c.president_name, c.vice_president_name,
                (SELECT COUNT(*) FROM votes v WHERE v.candidate_id = c.id AND v.election_session_id = 1) AS sesi_1,
                (SELECT COUNT(*) FROM votes v WHERE v.candidate_id = c.id AND v.election_session_id = 2) AS sesi_2,
                (SELECT COUNT(*) FROM votes v WHERE v.candidate_id = c.id) AS total
         FROM candidates c ORDER BY c.candidate_number ASC"
    )
    .select()
    .await?;

    let blank_rows = db::query!(
        "SELECT
            (SELECT COUNT(*) FROM votes v WHERE v.is_blank = 1 AND v.election_session_id = 1) AS sesi_1,
            (SELECT COUNT(*) FROM votes v WHERE v.is_blank = 1 AND v.election_session_id = 2) AS sesi_2,
            (SELECT COUNT(*) FROM votes v WHERE v.is_blank = 1) AS total"
    )
    .select_one()
    .await?;

    let mut csv =
        String::from("No Urut,Calon Presiden KM,Calon Wakil Presiden KM,Suara Sesi 1,Suara Sesi 2,Total Suara Sah\n");
    for r in rows {
        csv.push_str(&format!(
            "{},\"{}\",\"{}\",{},{},{}\n",
            r.try_get::<i64>("candidate_number")?,
            r.try_get::<String>("president_name")?,
            r.try_get::<String>("vice_president_name")?,
            r.try_get::<i64>("sesi_1")?,
            r.try_get::<i64>("sesi_2")?,
            r.try_get::<i64>("total")?
        ));
    }

    if let Some(blank) = blank_rows {
        let blank_total: i64 = blank.try_get("total")?;
        if blank_total > 0 {
            csv.push_str(&format!(
                "0,\"KOTAK KOSONG\",\"\",{},{},{}\n",
                blank.try_get::<i64>("sesi_1")?,
                blank.try_get::<i64>("sesi_2")?,
                blank_total
            ));
        }
    }

    Ok(Response::new(csv)
        .with_status(StatusCode::OK)
        .with_header("Content-Type", "text/csv; charset=utf-8")
        .with_header(
            "Content-Disposition",
            "attachment; filename=\"berita_acara_pemira_polman_2026_2027.csv\"",
        ))
}
