use laravel::db;
use laravel::http::{Json, Request, Response, StatusCode};
use laravel::inertia::{self, props};
use laravel::prelude::{Params, Redirect};
use serde_json::json;

#[laravel::input]
pub struct StoreVoterPayload {
    pub nim: String,
    pub name: String,
    pub major: String,
    pub class_group: String,
    pub is_remote_allowed: Option<bool>,
}

#[laravel::input]
pub struct UpdateVoterPayload {
    pub name: String,
    pub major: String,
    pub class_group: String,
    pub is_remote_allowed: bool,
}

/// Halaman Daftar Pemilih Tetap (DPT) untuk Panitia KPR
pub async fn index(req: Request) -> laravel::Result<Response> {
    if req.session()?.get::<i64>("kpr_admin_id").is_none() {
        return Ok(Response::new(Redirect::to("/kpr/login")));
    }

    let rows = db::query!(
        "SELECT nim, name, major, class_group, is_remote_allowed, has_voted, voted_via
         FROM voters ORDER BY major ASC, class_group ASC, nim ASC"
    )
    .select()
    .await?;

    let voters: Vec<serde_json::Value> = rows
        .into_iter()
        .map(|r| {
            Ok(json!({
                "nim": r.try_get::<String>("nim")?,
                "name": r.try_get::<String>("name")?,
                "major": r.try_get::<String>("major")?,
                "class_group": r.try_get::<String>("class_group")?,
                "is_remote_allowed": r.try_get::<bool>("is_remote_allowed")?,
                "has_voted": r.try_get::<bool>("has_voted")?,
                "voted_via": r.try_get::<Option<String>>("voted_via")?,
            }))
        })
        .collect::<laravel::Result<_>>()?;

    Ok(Response::new(inertia::render(
        "Admin/Voters",
        props! { "voters" => voters },
    )))
}

/// Tambah satu pemilih ke DPT
pub async fn store(req: Request) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let Some(admin_id) = req.session()?.get::<i64>("kpr_admin_id") else {
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "ok": false, "message": "Sesi admin tidak valid." })),
        ));
    };

    let payload: StoreVoterPayload = req.json()?;
    let nim = payload.nim.trim().to_string();
    let name = payload.name.trim().to_string();
    let major = payload.major.trim().to_string();
    let class_group = payload.class_group.trim().to_string();

    if !nim.chars().all(|c| c.is_ascii_digit()) || nim.len() != 9 {
        return Ok((
            StatusCode::BAD_REQUEST,
            Json(json!({ "ok": false, "message": "NIM harus berupa 9 digit angka." })),
        ));
    }
    if name.is_empty() || major.is_empty() || class_group.is_empty() {
        return Ok((
            StatusCode::BAD_REQUEST,
            Json(json!({ "ok": false, "message": "Nama, jurusan, dan kelas wajib diisi." })),
        ));
    }

    let exists: Option<i64> = db::query!("SELECT rowid FROM voters WHERE nim = {nim} LIMIT 1")
        .scalar::<i64>()
        .await?;
    if exists.is_some() {
        return Ok((
            StatusCode::CONFLICT,
            Json(json!({ "ok": false, "message": format!("NIM {nim} sudah terdaftar di DPT.") })),
        ));
    }

    let is_remote_allowed = payload.is_remote_allowed.unwrap_or(false);
    db::query!(
        "INSERT INTO voters (nim, name, major, class_group, is_remote_allowed)
         VALUES ({nim}, {name}, {major}, {class_group}, {is_remote_allowed})"
    )
    .insert()
    .await?;

    let description = format!("Tambah DPT {nim} ({name}, {major} {class_group})");
    db::query!(
        "INSERT INTO audit_logs (admin_id, action, description)
         VALUES ({admin_id}, 'DPT_VOTER_ADDED', {description})"
    )
    .insert()
    .await?;

    Ok((StatusCode::OK, Json(json!({ "ok": true }))))
}

/// Ubah data satu pemilih di DPT
pub async fn update(
    Params(nim): Params<String>,
    req: Request,
) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let Some(admin_id) = req.session()?.get::<i64>("kpr_admin_id") else {
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "ok": false, "message": "Sesi admin tidak valid." })),
        ));
    };

    let payload: UpdateVoterPayload = req.json()?;

    let exists: Option<i64> = db::query!("SELECT rowid FROM voters WHERE nim = {nim} LIMIT 1")
        .scalar::<i64>()
        .await?;
    let Some(_) = exists else {
        return Ok((
            StatusCode::NOT_FOUND,
            Json(json!({ "ok": false, "message": "NIM tidak terdaftar di DPT." })),
        ));
    };

    db::query!(
        "UPDATE voters
         SET name = {payload.name}, major = {payload.major},
             class_group = {payload.class_group}, is_remote_allowed = {payload.is_remote_allowed}
         WHERE nim = {nim}"
    )
    .update()
    .await?;

    let description = format!(
        "Ubah DPT {nim}: {} ({}, remote_allowed={})",
        payload.name, payload.major, payload.is_remote_allowed
    );
    db::query!(
        "INSERT INTO audit_logs (admin_id, action, description)
         VALUES ({admin_id}, 'DPT_VOTER_UPDATED', {description})"
    )
    .insert()
    .await?;

    Ok((StatusCode::OK, Json(json!({ "ok": true }))))
}

/// Hapus satu pemilih dari DPT (hanya bila belum pernah memilih)
pub async fn destroy(
    Params(nim): Params<String>,
    req: Request,
) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let Some(admin_id) = req.session()?.get::<i64>("kpr_admin_id") else {
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "ok": false, "message": "Sesi admin tidak valid." })),
        ));
    };

    let row = db::query!("SELECT has_voted FROM voters WHERE nim = {nim} LIMIT 1")
        .select_one()
        .await?;
    let Some(row) = row else {
        return Ok((
            StatusCode::NOT_FOUND,
            Json(json!({ "ok": false, "message": "NIM tidak terdaftar di DPT." })),
        ));
    };

    if row.try_get::<bool>("has_voted")? {
        return Ok((
            StatusCode::CONFLICT,
            Json(json!({
                "ok": false,
                "message": "Pemilih ini sudah memberikan suara; data DPT tidak boleh dihapus agar jejak pemilihan tetap utuh."
            })),
        ));
    }

    db::query!("DELETE FROM voters WHERE nim = {nim}").delete().await?;

    let description = format!("Hapus DPT {nim}");
    db::query!(
        "INSERT INTO audit_logs (admin_id, action, description)
         VALUES ({admin_id}, 'DPT_VOTER_DELETED', {description})"
    )
    .insert()
    .await?;

    Ok((StatusCode::OK, Json(json!({ "ok": true }))))
}
