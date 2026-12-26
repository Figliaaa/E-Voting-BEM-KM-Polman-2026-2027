use crate::events::vote_cast::VoteCastEvent;
use chrono::Utc;
use laravel::db;
use laravel::event;
use laravel::http::{Json, Request, StatusCode};
use laravel::inertia::{self, Page, props};
use rand::{Rng, distributions::Alphanumeric};
use regex::Regex;
use serde::Serialize;

#[derive(Serialize)]
pub struct ActiveSessionDto {
    pub id: i64,
    pub session_code: String,
    pub name: String,
    pub location: String,
    pub status: String,
}

#[derive(Serialize)]
pub struct CandidateDto {
    pub id: i64,
    pub candidate_number: i64,
    pub president_name: String,
    pub vice_president_name: String,
    pub vision: String,
    pub mission: String,
    pub photo_path: String,
}

#[laravel::input]
pub struct ScanQrPayload {
    pub qr_raw: String,
    pub booth_identifier: Option<String>,
}

#[laravel::input]
pub struct SubmitVotePayload {
    pub voter_token: String,
    pub candidate_id: Option<i64>,
    pub is_blank: Option<bool>,
}

#[laravel::input]
pub struct VerifyTokenPayload {
    pub voter_token: String,
}

#[laravel::query]
struct BoothQuery {
    booth: Option<String>,
}

/// Hapus token yang sudah kedaluwarsa agar tabel tidak menumpuk. Dipanggil saat bilik aktif.
async fn purge_expired_tokens() -> laravel::Result<()> {
    db::query!("DELETE FROM voter_tokens WHERE expires_at < datetime('now')")
        .delete()
        .await?;
    Ok(())
}

/// Deteksi apakah akses berasal dari jalur publik Cloudflare Tunnel
fn is_remote_request(req: &Request) -> bool {
    req.header("CF-Connecting-IP").is_some()
        || req
            .header("X-Forwarded-Host")
            .map(|h| !h.contains("192.168.") && !h.contains("pemira.local"))
            .unwrap_or(false)
}

/// Helper: Ambil sesi yang berstatus OPEN dan berada di rentang waktu aktif
async fn get_valid_open_session() -> laravel::Result<Option<ActiveSessionDto>> {
    let row = db::query!(
        "SELECT id, session_code, name, location, status
         FROM election_sessions
         WHERE status = 'OPEN'
           AND (time_override = 1 OR (datetime('now', 'localtime') BETWEEN start_time AND end_time))
         LIMIT 1"
    )
    .select_one()
    .await?;

    row.map(|r| {
        Ok(ActiveSessionDto {
            id: r.try_get("id")?,
            session_code: r.try_get("session_code")?,
            name: r.try_get("name")?,
            location: r.try_get("location")?,
            status: r.try_get("status")?,
        })
    })
    .transpose()
}

/// Render halaman utama Bilik Suara (Inertia React)
pub async fn index(req: Request) -> laravel::Result<Page> {
    let active_session = get_valid_open_session().await?;
    let candidates_rows = db::query!(
        "SELECT id, candidate_number, president_name, vice_president_name, vision, mission, photo_path
         FROM candidates ORDER BY candidate_number ASC"
    )
    .select()
    .await?;

    let candidates: Vec<CandidateDto> = candidates_rows
        .into_iter()
        .map(|r| {
            Ok(CandidateDto {
                id: r.try_get("id")?,
                candidate_number: r.try_get("candidate_number")?,
                president_name: r.try_get("president_name")?,
                vice_president_name: r.try_get("vice_president_name")?,
                vision: r.try_get("vision")?,
                mission: r.try_get("mission")?,
                photo_path: r.try_get("photo_path")?,
            })
        })
        .collect::<laravel::Result<_>>()?;

    let query = req.query::<BoothQuery>().await.ok();
    let booth_label = query.and_then(|q| q.booth).unwrap_or_else(|| "BILIK-01".to_string());
    let blank_option_allowed = candidates.len() == 1;

    Ok(inertia::render(
        "Booth/Index",
        props! {
            "activeSession" => active_session,
            "candidates" => candidates,
            "boothIdentifier" => booth_label,
            "blankOptionAllowed" => blank_option_allowed,
        },
    ))
}

/// API Validasi QR KTM & Pembuatan Token Sesi 5 Menit
pub async fn verify_qr(req: Request) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let payload: ScanQrPayload = req.json()?;
    let Some(session) = get_valid_open_session().await? else {
        return Ok((
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "ok": false,
                "message": "Tidak ada sesi pemilihan yang sedang dibuka atau waktu pemilihan di luar jadwal."
            })),
        ));
    };

    // Ekstrak NIM (9 digit angka) dari teks QR KTM
    let re = Regex::new(r"\b(\d{9})\b").unwrap();
    let nim = match re.captures(&payload.qr_raw) {
        Some(caps) => caps[1].to_string(),
        None => payload.qr_raw.trim().to_string(),
    };

    // Deteksi apakah akses berasal dari jalur publik Cloudflare Tunnel
    let is_remote_request = is_remote_request(&req);

    purge_expired_tokens().await?;

    let voter_opt = db::query!(
        "SELECT v.nim, v.name, v.major, v.class_group, v.is_remote_allowed, v.has_voted
         FROM voters v
         WHERE v.nim = {nim}
         LIMIT 1"
    )
    .select_one()
    .await?;

    // Jawaban seragam untuk NIM tak terdaftar maupun yang sudah memilih, agar status DPT
    // tidak bisa ditebak lewat percobaan berulang.
    let Some(voter) = voter_opt else {
        return Ok((
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({
                "ok": false,
                "message": "NIM tidak dikenali atau hak suaranya sudah digunakan. Hubungi Panitia KPR di bilik."
            })),
        ));
    };

    if voter.try_get::<bool>("has_voted")? {
        return Ok((
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({
                "ok": false,
                "message": "NIM tidak dikenali atau hak suaranya sudah digunakan. Hubungi Panitia KPR di bilik."
            })),
        ));
    }

    let is_remote_allowed: bool = voter.try_get("is_remote_allowed")?;
    if is_remote_request && !is_remote_allowed {
        return Ok((
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "ok": false,
                "message": "Akses jalur jarak jauh (Tunnel) hanya diizinkan bagi mahasiswa magang/khusus yang terverifikasi KPR."
            })),
        ));
    }

    // Generate token sesi sementara berlaku 5 menit
    let token: String = rand::thread_rng()
        .sample_iter(&Alphanumeric)
        .take(48)
        .map(char::from)
        .collect();

    let booth_id = if is_remote_request {
        "REMOTE".to_string()
    } else {
        payload.booth_identifier.unwrap_or_else(|| "BILIK-01".to_string())
    };
    let voted_via = if is_remote_request { "REMOTE_TUNNEL" } else { "BOOTH" };

    // Bersihkan token lama milik NIM ini agar hanya 1 token aktif
    db::query!("DELETE FROM voter_tokens WHERE nim = {nim}")
        .delete()
        .await?;

    db::query!(
        "INSERT INTO voter_tokens (token, nim, election_session_id, booth_identifier, voted_via, expires_at)
         VALUES ({token}, {nim}, {session.id}, {booth_id}, {voted_via}, datetime('now', '+5 minutes'))"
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
            "session_name": session.name
        })),
    ))
}

/// API Verifikasi Token Darurat (terbitan Panitia KPR untuk QR KTM rusak)
pub async fn verify_token(req: Request) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let payload: VerifyTokenPayload = req.json()?;
    let Some(session) = get_valid_open_session().await? else {
        return Ok((
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "ok": false,
                "message": "Tidak ada sesi pemilihan yang sedang dibuka atau waktu pemilihan di luar jadwal."
            })),
        ));
    };

    purge_expired_tokens().await?;

    let token_row = db::query!(
        "SELECT t.nim, t.booth_identifier, t.voted_via, t.expires_at,
                v.name, v.major, v.class_group, v.has_voted, v.is_remote_allowed,
                s.name AS session_name
         FROM voter_tokens t
         JOIN voters v ON v.nim = t.nim
         JOIN election_sessions s ON s.id = t.election_session_id
         WHERE t.token = {payload.voter_token}
           AND t.expires_at > datetime('now')
           AND t.election_session_id = {session.id}
           AND t.voted_via = 'MANUAL_OVERRIDE'
         LIMIT 1"
    )
    .select_one()
    .await?;

    let Some(row) = token_row else {
        return Ok((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "ok": false,
                "message": "Token darurat tidak valid atau sudah kedaluwarsa (berlaku 5 menit). Minta Panitia KPR menerbitkan token baru."
            })),
        ));
    };

    if row.try_get::<bool>("has_voted")? {
        return Ok((
            StatusCode::CONFLICT,
            Json(serde_json::json!({
                "ok": false,
                "message": "Hak suara untuk NIM ini sudah tercatat digunakan."
            })),
        ));
    }

    let is_remote_request = is_remote_request(&req);
    let is_remote_allowed: bool = row.try_get("is_remote_allowed")?;
    if is_remote_request && !is_remote_allowed {
        return Ok((
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "ok": false,
                "message": "Akses jalur jarak jauh (Tunnel) hanya diizinkan bagi mahasiswa magang/khusus yang terverifikasi KPR."
            })),
        ));
    }

    Ok((
        StatusCode::OK,
        Json(serde_json::json!({
            "ok": true,
            "voter_token": payload.voter_token,
            "voter": {
                "nim": row.try_get::<String>("nim")?,
                "name": row.try_get::<String>("name")?,
                "major": row.try_get::<String>("major")?,
                "class_group": row.try_get::<String>("class_group")?,
            },
            "session_name": row.try_get::<String>("session_name")?,
        })),
    ))
}

/// API Eksekusi Suara Atomik (Zero-Trace Anonimitas Mutlak)
pub async fn submit_vote(req: Request) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let payload: SubmitVotePayload = req.json()?;
    let Some(session) = get_valid_open_session().await? else {
        return Ok((
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "ok": false,
                "message": "Sesi pemilihan telah ditutup sebelum suara dikirim."
            })),
        ));
    };

    // Jalankan dalam transaksi database atomik
    let tx_result: Result<(), String> = db::transaction(async |tx| {
        let token_row = db::query!(
            tx,
            "SELECT nim, election_session_id, booth_identifier, voted_via
             FROM voter_tokens
             WHERE token = {payload.voter_token}
               AND expires_at > datetime('now')
               AND election_session_id = {session.id}
             LIMIT 1"
        )
        .select_one()
        .await?;

        let Some(t_row) = token_row else {
            return Ok(Err(
                "Sesi bilik Anda telah kedaluwarsa (melebihi 5 menit) atau sudah digunakan. Silakan scan ulang KTM."
                    .to_string(),
            ));
        };

        let nim: String = t_row.try_get("nim")?;
        let booth_identifier: String = t_row.try_get("booth_identifier")?;
        let voted_via: String = t_row.try_get("voted_via")?;

        let is_blank = payload.is_blank.unwrap_or(false);
        let candidate_id = payload.candidate_id;

        if is_blank {
            // Kotak kosong hanya sah bila paslon yang tersedia tepat 1 (calon tunggal).
            let candidate_count: i64 = db::query!(tx, "SELECT COUNT(*) AS cnt FROM candidates")
                .scalar::<i64>()
                .await?
                .ok_or_else(|| laravel::Error::msg("Candidate count query returned no result"))?;

            if candidate_count != 1 {
                return Ok(Err(
                    "Kotak kosong hanya tersedia bila hanya ada 1 pasangan calon.".to_string()
                ));
            }
        } else {
            let Some(candidate_id) = candidate_id else {
                return Ok(Err("Pilihan tidak valid: pasangan calon tidak ditemukan.".to_string()));
            };

            // 0. Pastikan paslon yang dipilih benar-benar terdaftar sebelum menandai hak suara
            let candidate_exists: Option<i64> =
                db::query!(tx, "SELECT id FROM candidates WHERE id = {candidate_id} LIMIT 1")
                    .scalar::<i64>()
                    .await?;

            if candidate_exists.is_none() {
                return Ok(Err("Pilihan tidak valid: pasangan calon tidak ditemukan.".to_string()));
            }
        }

        // 1. Tandai pemilih sudah memilih (dengan guard has_voted = 0 anti race-condition)
        let updated = db::query!(
            tx,
            "UPDATE voters
             SET has_voted = 1, voted_session_id = {session.id}, voted_via = {voted_via}
             WHERE nim = {nim} AND has_voted = 0"
        )
        .update()
        .await?;

        if updated != 1 {
            return Ok(Err("Suara ditolak: hak suara tercatat sudah digunakan.".to_string()));
        }

        // 2. Masukkan suara ke tabel votes TANPA relasi NIM/voter_id & tanpa stempel detik
        let today = Utc::now().format("%Y-%m-%d").to_string();
        let vote_candidate_id: Option<i64> = if is_blank { None } else { candidate_id };
        db::query!(
            tx,
            "INSERT INTO votes (election_session_id, candidate_id, booth_identifier, cast_date, is_blank)
             VALUES ({session.id}, {vote_candidate_id}, {booth_identifier}, {today}, {is_blank})"
        )
        .insert()
        .await?;

        // 3. Hancurkan token sesi pemilih segera
        db::query!(tx, "DELETE FROM voter_tokens WHERE token = {payload.voter_token}")
            .delete()
            .await?;

        Ok(Ok(()))
    })
    .await?;

    if let Err(err_msg) = tx_result {
        return Ok((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "ok": false, "message": err_msg })),
        ));
    }

    // Hitung total partisipasi terbaru & siarkan ke Dashboard Admin via Reverb
    let total_votes: i64 = db::query!("SELECT COUNT(*) AS cnt FROM votes")
        .scalar::<i64>()
        .await?
        .ok_or_else(|| laravel::Error::msg("Vote count query returned no result"))?;
    let total_dpt: i64 = db::query!("SELECT COUNT(*) AS cnt FROM voters")
        .scalar::<i64>()
        .await?
        .ok_or_else(|| laravel::Error::msg("Voter count query returned no result"))?;

    event::dispatch(VoteCastEvent {
        session_id: session.id,
        session_name: session.name,
        total_votes,
        total_dpt,
    })
    .await?;

    Ok((
        StatusCode::OK,
        Json(serde_json::json!({
            "ok": true,
            "message": "Suara Anda telah terekam secara anonim dan sah."
        })),
    ))
}
