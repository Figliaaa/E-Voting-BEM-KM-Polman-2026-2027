use laravel::db;
use laravel::http::{Json, Request, Response, StatusCode, UploadedFile};
use laravel::inertia::{self, props};
use laravel::prelude::{Params, Redirect};
use laravel::validation::ValidRequest;
use serde_json::json;

#[laravel::input]
pub struct StoreCandidatePayload {
    pub president_name: String,
    pub vice_president_name: String,
    pub vision: Option<String>,
    pub mission: Option<String>,
}

#[laravel::input]
pub struct UpdateCandidatePayload {
    pub president_name: String,
    pub vice_president_name: String,
    pub vision: String,
    pub mission: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct UpdateCandidatePhotoPayload {
    #[validate(image, max_kilobytes(4096))]
    pub photo: UploadedFile,
}

/// Halaman manajemen pasangan calon untuk Panitia KPR
pub async fn index(req: Request) -> laravel::Result<Response> {
    if req.session()?.get::<i64>("kpr_admin_id").is_none() {
        return Ok(Response::new(Redirect::to("/kpr/login")));
    }

    let rows = db::query!(
        "SELECT id, candidate_number, president_name, vice_president_name, vision, mission, photo_path
         FROM candidates ORDER BY candidate_number ASC"
    )
    .select()
    .await?;

    let candidates: Vec<serde_json::Value> = rows
        .into_iter()
        .map(|r| {
            Ok(json!({
                "id": r.try_get::<i64>("id")?,
                "candidate_number": r.try_get::<i64>("candidate_number")?,
                "president_name": r.try_get::<String>("president_name")?,
                "vice_president_name": r.try_get::<String>("vice_president_name")?,
                "vision": r.try_get::<String>("vision")?,
                "mission": r.try_get::<String>("mission")?,
                "photo_path": r.try_get::<String>("photo_path")?,
            }))
        })
        .collect::<laravel::Result<_>>()?;

    Ok(Response::new(inertia::render(
        "Admin/Candidates",
        props! { "candidates" => candidates },
    )))
}

/// Tambah pasangan calon baru (nomor urut otomatis = tertinggi + 1)
pub async fn store(req: Request) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let Some(admin_id) = req.session()?.get::<i64>("kpr_admin_id") else {
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "ok": false, "message": "Sesi admin tidak valid." })),
        ));
    };

    let payload: StoreCandidatePayload = req.json()?;
    let president_name = payload.president_name.trim().to_string();
    let vice_president_name = payload.vice_president_name.trim().to_string();

    if president_name.is_empty() || vice_president_name.is_empty() {
        return Ok((
            StatusCode::BAD_REQUEST,
            Json(json!({ "ok": false, "message": "Nama calon presiden dan wakil wajib diisi." })),
        ));
    }

    let next_number: i64 = db::query!("SELECT COALESCE(MAX(candidate_number), 0) + 1 AS next FROM candidates")
        .scalar::<i64>()
        .await?
        .ok_or_else(|| laravel::Error::msg("Candidate number query returned no result"))?;

    let vision = payload.vision.unwrap_or_default();
    let mission = payload.mission.unwrap_or_default();
    let photo_path = format!("/images/candidates/paslon-{next_number}.jpg");

    db::query!(
        "INSERT INTO candidates (candidate_number, president_name, vice_president_name, vision, mission, photo_path)
         VALUES ({next_number}, {president_name}, {vice_president_name}, {vision}, {mission}, {photo_path})"
    )
    .insert()
    .await?;

    let description = format!("Tambah paslon nomor {next_number}: {president_name} & {vice_president_name}");
    db::query!(
        "INSERT INTO audit_logs (admin_id, action, description)
         VALUES ({admin_id}, 'CANDIDATE_ADDED', {description})"
    )
    .insert()
    .await?;

    Ok((
        StatusCode::OK,
        Json(json!({ "ok": true, "candidate_number": next_number })),
    ))
}

/// Hapus satu pasangan calon. Minimal harus tersisa 1 paslon, dan paslon yang sudah
/// memiliki suara tidak boleh dihapus agar rekapitulasi tetap utuh.
pub async fn destroy(Params(id): Params<i64>, req: Request) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let Some(admin_id) = req.session()?.get::<i64>("kpr_admin_id") else {
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "ok": false, "message": "Sesi admin tidak valid." })),
        ));
    };

    let existing = db::query!(
        "SELECT candidate_number, president_name, vice_president_name FROM candidates WHERE id = {id} LIMIT 1"
    )
    .select_one()
    .await?;
    let Some(existing) = existing else {
        return Ok((
            StatusCode::NOT_FOUND,
            Json(json!({ "ok": false, "message": "Pasangan calon tidak ditemukan." })),
        ));
    };

    let total: i64 = db::query!("SELECT COUNT(*) AS cnt FROM candidates")
        .scalar::<i64>()
        .await?
        .ok_or_else(|| laravel::Error::msg("Candidate count query returned no result"))?;
    if total <= 1 {
        return Ok((
            StatusCode::CONFLICT,
            Json(json!({
                "ok": false,
                "message": "Minimal harus ada 1 pasangan calon. Bila hanya 1 paslon, pemilih akan melawan KOTAK KOSONG."
            })),
        ));
    }

    let votes: i64 = db::query!("SELECT COUNT(*) AS cnt FROM votes WHERE candidate_id = {id}")
        .scalar::<i64>()
        .await?
        .ok_or_else(|| laravel::Error::msg("Vote count query returned no result"))?;
    if votes > 0 {
        return Ok((
            StatusCode::CONFLICT,
            Json(json!({
                "ok": false,
                "message": "Paslon ini sudah memiliki suara; data tidak boleh dihapus agar rekapitulasi tetap utuh."
            })),
        ));
    }

    db::query!("DELETE FROM candidates WHERE id = {id}").delete().await?;

    let description = format!(
        "Hapus paslon nomor {}: {} & {}",
        existing.try_get::<i64>("candidate_number")?,
        existing.try_get::<String>("president_name")?,
        existing.try_get::<String>("vice_president_name")?
    );
    db::query!(
        "INSERT INTO audit_logs (admin_id, action, description)
         VALUES ({admin_id}, 'CANDIDATE_DELETED', {description})"
    )
    .insert()
    .await?;

    Ok((StatusCode::OK, Json(json!({ "ok": true }))))
}

/// Ubah nama, visi, dan misi satu pasangan calon
pub async fn update(Params(id): Params<i64>, req: Request) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let Some(admin_id) = req.session()?.get::<i64>("kpr_admin_id") else {
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "ok": false, "message": "Sesi admin tidak valid." })),
        ));
    };

    let payload: UpdateCandidatePayload = req.json()?;

    let exists: Option<i64> = db::query!("SELECT id FROM candidates WHERE id = {id} LIMIT 1")
        .scalar::<i64>()
        .await?;
    let Some(_) = exists else {
        return Ok((
            StatusCode::NOT_FOUND,
            Json(json!({ "ok": false, "message": "Pasangan calon tidak ditemukan." })),
        ));
    };

    if payload.president_name.trim().is_empty() || payload.vice_president_name.trim().is_empty() {
        return Ok((
            StatusCode::BAD_REQUEST,
            Json(json!({ "ok": false, "message": "Nama calon presiden dan wakil wajib diisi." })),
        ));
    }

    db::query!(
        "UPDATE candidates
         SET president_name = {payload.president_name}, vice_president_name = {payload.vice_president_name},
             vision = {payload.vision}, mission = {payload.mission}
         WHERE id = {id}"
    )
    .update()
    .await?;

    let description = format!("Ubah data paslon nomor {id}");
    db::query!(
        "INSERT INTO audit_logs (admin_id, action, description)
         VALUES ({admin_id}, 'CANDIDATE_UPDATED', {description})"
    )
    .insert()
    .await?;

    Ok((StatusCode::OK, Json(json!({ "ok": true }))))
}

/// Unggah foto pasangan calon (disimpan di disk `public`, `candidates/`)
pub async fn update_photo(
    Params(id): Params<i64>,
    input: ValidRequest<UpdateCandidatePhotoPayload>,
) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let (form, request) = input.into_parts();

    let Some(admin_id) = request.session()?.get::<i64>("kpr_admin_id") else {
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "ok": false, "message": "Sesi admin tidak valid." })),
        ));
    };

    let exists: Option<i64> = db::query!("SELECT id FROM candidates WHERE id = {id} LIMIT 1")
        .scalar::<i64>()
        .await?;
    let Some(_) = exists else {
        return Ok((
            StatusCode::NOT_FOUND,
            Json(json!({ "ok": false, "message": "Pasangan calon tidak ditemukan." })),
        ));
    };

    let stored = form.photo.store("candidates").disk("public").await?;
    let photo_path = format!("/storage/{stored}");

    db::query!("UPDATE candidates SET photo_path = {photo_path} WHERE id = {id}")
        .update()
        .await?;

    let description = format!("Unggah foto paslon nomor {id}: {photo_path}");
    db::query!(
        "INSERT INTO audit_logs (admin_id, action, description)
         VALUES ({admin_id}, 'CANDIDATE_PHOTO_UPDATED', {description})"
    )
    .insert()
    .await?;

    Ok((StatusCode::OK, Json(json!({ "ok": true, "photo_path": photo_path }))))
}
