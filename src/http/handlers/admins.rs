use argon2::{
    Argon2,
    password_hash::{PasswordHasher, SaltString, rand_core::OsRng},
};
use laravel::db;
use laravel::http::{Json, Request, Response, StatusCode};
use laravel::inertia::{self, props};
use laravel::prelude::{Params, Redirect};
use serde_json::json;

#[laravel::input]
pub struct StoreAdminPayload {
    pub username: String,
    pub password: String,
    pub role: Option<String>,
}

#[laravel::input]
pub struct UpdateAdminPayload {
    pub username: String,
    pub role: Option<String>,
    pub password: Option<String>,
}

fn hash_password(password: &str) -> laravel::Result<String> {
    let salt = SaltString::generate(&mut OsRng);
    Ok(Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map_err(|_| laravel::Error::msg("Gagal hash password admin"))?
        .to_string())
}

fn normalize_role(role: Option<String>) -> String {
    match role.as_deref().map(str::trim).unwrap_or("") {
        "SUPER_ADMIN" => "SUPER_ADMIN".to_string(),
        _ => "OPERATOR".to_string(),
    }
}

/// Halaman manajemen akun panitia KPR
pub async fn index(req: Request) -> laravel::Result<Response> {
    if req.session()?.get::<i64>("kpr_admin_id").is_none() {
        return Ok(Response::new(Redirect::to("/kpr/login")));
    }

    let rows = db::query!("SELECT id, username, role FROM admin_users ORDER BY id ASC")
        .select()
        .await?;

    let admins: Vec<serde_json::Value> = rows
        .into_iter()
        .map(|r| {
            Ok(json!({
                "id": r.try_get::<i64>("id")?,
                "username": r.try_get::<String>("username")?,
                "role": r.try_get::<String>("role")?,
            }))
        })
        .collect::<laravel::Result<_>>()?;

    Ok(Response::new(inertia::render(
        "Admin/Admins",
        props! { "admins" => admins },
    )))
}

/// Tambah akun panitia KPR
pub async fn store(req: Request) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let Some(admin_id) = req.session()?.get::<i64>("kpr_admin_id") else {
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "ok": false, "message": "Sesi admin tidak valid." })),
        ));
    };

    let payload: StoreAdminPayload = req.json()?;
    let username = payload.username.trim().to_string();

    if username.is_empty() || username.len() > 64 {
        return Ok((
            StatusCode::BAD_REQUEST,
            Json(json!({ "ok": false, "message": "Username wajib diisi (maks 64 karakter)." })),
        ));
    }
    if payload.password.len() < 8 {
        return Ok((
            StatusCode::BAD_REQUEST,
            Json(json!({ "ok": false, "message": "Password minimal 8 karakter." })),
        ));
    }

    let exists: Option<i64> = db::query!("SELECT id FROM admin_users WHERE username = {username} LIMIT 1")
        .scalar::<i64>()
        .await?;
    if exists.is_some() {
        return Ok((
            StatusCode::CONFLICT,
            Json(json!({ "ok": false, "message": format!("Username {username} sudah digunakan.") })),
        ));
    }

    let password_hash = hash_password(&payload.password)?;
    let role = normalize_role(payload.role);

    db::query!(
        "INSERT INTO admin_users (username, password_hash, role)
         VALUES ({username}, {password_hash}, {role})"
    )
    .insert()
    .await?;

    let description = format!("Tambah akun panitia {username} ({role})");
    db::query!(
        "INSERT INTO audit_logs (admin_id, action, description)
         VALUES ({admin_id}, 'ADMIN_USER_ADDED', {description})"
    )
    .insert()
    .await?;

    Ok((StatusCode::OK, Json(json!({ "ok": true }))))
}

/// Ubah username, role, dan/atau password akun panitia KPR
pub async fn update(Params(id): Params<i64>, req: Request) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let Some(actor_id) = req.session()?.get::<i64>("kpr_admin_id") else {
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "ok": false, "message": "Sesi admin tidak valid." })),
        ));
    };

    let payload: UpdateAdminPayload = req.json()?;
    let username = payload.username.trim().to_string();
    if username.is_empty() || username.len() > 64 {
        return Ok((
            StatusCode::BAD_REQUEST,
            Json(json!({ "ok": false, "message": "Username wajib diisi (maks 64 karakter)." })),
        ));
    }

    let existing = db::query!("SELECT username, role FROM admin_users WHERE id = {id} LIMIT 1")
        .select_one()
        .await?;
    let Some(existing) = existing else {
        return Ok((
            StatusCode::NOT_FOUND,
            Json(json!({ "ok": false, "message": "Akun panitia tidak ditemukan." })),
        ));
    };

    let old_username: String = existing.try_get("username")?;
    let old_role: String = existing.try_get("role")?;
    let role = normalize_role(payload.role.or(Some(old_role.clone())));

    if id == actor_id && role != old_role {
        return Ok((
            StatusCode::BAD_REQUEST,
            Json(json!({ "ok": false, "message": "Role akun yang sedang dipakai tidak bisa diubah sendiri." })),
        ));
    }

    let duplicate: Option<i64> =
        db::query!("SELECT id FROM admin_users WHERE username = {username} AND id != {id} LIMIT 1")
            .scalar::<i64>()
            .await?;
    if duplicate.is_some() {
        return Ok((
            StatusCode::CONFLICT,
            Json(json!({ "ok": false, "message": format!("Username {username} sudah digunakan.") })),
        ));
    }

    if let Some(password) = payload.password.as_deref().filter(|p| !p.is_empty()) {
        if password.len() < 8 {
            return Ok((
                StatusCode::BAD_REQUEST,
                Json(json!({ "ok": false, "message": "Password minimal 8 karakter." })),
            ));
        }
        let password_hash = hash_password(password)?;
        db::query!(
            "UPDATE admin_users SET username = {username}, role = {role}, password_hash = {password_hash}
             WHERE id = {id}"
        )
        .update()
        .await?;
    } else {
        db::query!("UPDATE admin_users SET username = {username}, role = {role} WHERE id = {id}")
            .update()
            .await?;
    }

    let description = format!("Ubah akun panitia {old_username} -> {username} ({role})");
    db::query!(
        "INSERT INTO audit_logs (admin_id, action, description)
         VALUES ({actor_id}, 'ADMIN_USER_UPDATED', {description})"
    )
    .insert()
    .await?;

    Ok((StatusCode::OK, Json(json!({ "ok": true }))))
}

/// Hapus akun panitia KPR (tidak boleh menghapus diri sendiri atau admin terakhir)
pub async fn destroy(Params(id): Params<i64>, req: Request) -> laravel::Result<(StatusCode, Json<serde_json::Value>)> {
    let Some(actor_id) = req.session()?.get::<i64>("kpr_admin_id") else {
        return Ok((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "ok": false, "message": "Sesi admin tidak valid." })),
        ));
    };

    if id == actor_id {
        return Ok((
            StatusCode::BAD_REQUEST,
            Json(json!({ "ok": false, "message": "Tidak bisa menghapus akun yang sedang dipakai." })),
        ));
    }

    let existing = db::query!("SELECT username FROM admin_users WHERE id = {id} LIMIT 1")
        .select_one()
        .await?;
    let Some(existing) = existing else {
        return Ok((
            StatusCode::NOT_FOUND,
            Json(json!({ "ok": false, "message": "Akun panitia tidak ditemukan." })),
        ));
    };

    let total: i64 = db::query!("SELECT COUNT(*) AS cnt FROM admin_users")
        .scalar::<i64>()
        .await?
        .ok_or_else(|| laravel::Error::msg("Admin count query returned no result"))?;
    if total <= 1 {
        return Ok((
            StatusCode::CONFLICT,
            Json(json!({ "ok": false, "message": "Minimal harus ada satu akun panitia." })),
        ));
    }

    let username: String = existing.try_get("username")?;
    db::query!("DELETE FROM admin_users WHERE id = {id}").delete().await?;

    let description = format!("Hapus akun panitia {username}");
    db::query!(
        "INSERT INTO audit_logs (admin_id, action, description)
         VALUES ({actor_id}, 'ADMIN_USER_DELETED', {description})"
    )
    .insert()
    .await?;

    Ok((StatusCode::OK, Json(json!({ "ok": true }))))
}
