use laravel::db;
use laravel::testing::prelude::*;

/// Buka sesi yang sudah di-seed migrasi awal (sesi 1, berstatus UPCOMING).
async fn open_session(id: i64) -> laravel::Result<()> {
    db::query!("UPDATE election_sessions SET status = 'OPEN', time_override = 1 WHERE id = {id}")
        .update()
        .await?;
    Ok(())
}

#[laravel::test]
async fn verify_qr_rejects_unknown_and_voted_nim_with_the_same_response(app: Application) -> laravel::Result<()> {
    open_session(1).await?;

    let unknown = app
        .post("/api/booth/verify-qr")
        .json(json!({ "qr_raw": "999999999", "booth_identifier": "BILIK-01" }))
        .await;
    unknown.assert_status(404);

    db::query!("UPDATE voters SET has_voted = 1 WHERE nim = '225443001'")
        .update()
        .await?;

    let voted = app
        .post("/api/booth/verify-qr")
        .json(json!({ "qr_raw": "225443001", "booth_identifier": "BILIK-01" }))
        .await;
    voted.assert_status(404);

    assert_eq!(unknown.json(), voted.json());
    Ok(())
}

#[laravel::test]
async fn verify_qr_issues_a_token_and_blocks_remote_non_allowed_voters(app: Application) -> laravel::Result<()> {
    open_session(1).await?;

    app.post("/api/booth/verify-qr")
        .json(json!({ "qr_raw": "225443002", "booth_identifier": "BILIK-01" }))
        .await
        .assert_ok()
        .assert_json(json!({ "ok": true, "voter": { "nim": "225443002" } }));

    // 225443002 is not remote-allowed; the remote path must be refused.
    app.post("/api/booth/verify-qr")
        .header("CF-Connecting-IP", "203.0.113.7")
        .json(json!({ "qr_raw": "225443002", "booth_identifier": "BILIK-01" }))
        .await
        .assert_status(403);

    Ok(())
}

#[laravel::test]
async fn emergency_token_requires_login_and_a_reason(app: Application) -> laravel::Result<()> {
    open_session(1).await?;

    app.post("/api/kpr/override-qr")
        .json(json!({ "nim": "225443001", "booth_identifier": "BILIK-01", "reason": "QR KTM tergores" }))
        .await
        .assert_status(401);

    app.post("/api/kpr/override-qr")
        .with_session(json!({ "kpr_admin_id": 1 }))
        .json(json!({ "nim": "225443001", "booth_identifier": "BILIK-01", "reason": "pendek" }))
        .await
        .assert_status(400);

    let issued = app
        .post("/api/kpr/override-qr")
        .with_session(json!({ "kpr_admin_id": 1 }))
        .json(json!({ "nim": "225443001", "booth_identifier": "BILIK-01", "reason": "QR KTM tergores parah" }))
        .await;
    issued.assert_ok().assert_json(json!({ "ok": true }));

    let token = issued.json()["voter_token"].as_str().expect("token issued").to_owned();

    app.post("/api/booth/verify-token")
        .json(json!({ "voter_token": token }))
        .await
        .assert_ok()
        .assert_json(json!({ "ok": true, "voter": { "nim": "225443001" } }));

    Ok(())
}

#[laravel::test]
async fn export_csv_and_dashboard_require_admin_login(app: Application) -> laravel::Result<()> {
    app.get("/kpr/export-csv").await.assert_redirect_to("/kpr/login");
    app.get("/kpr/dashboard").await.assert_redirect_to("/kpr/login");

    app.get("/kpr/export-csv")
        .with_session(json!({ "kpr_admin_id": 1 }))
        .await
        .assert_ok();

    app.get("/kpr/dashboard")
        .with_session(json!({ "kpr_admin_id": 1 }))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Admin/Dashboard");

    Ok(())
}

#[laravel::test]
async fn submit_vote_rejects_unknown_candidate_without_consuming_the_voter(app: Application) -> laravel::Result<()> {
    open_session(1).await?;

    let scanned = app
        .post("/api/booth/verify-qr")
        .json(json!({ "qr_raw": "225443001", "booth_identifier": "BILIK-01" }))
        .await;
    let token = scanned.json()["voter_token"].as_str().expect("token issued").to_owned();

    app.post("/api/booth/submit-vote")
        .json(json!({ "voter_token": token, "candidate_id": 999 }))
        .await
        .assert_status(400);

    app.assert_database_has("voters", json!({ "nim": "225443001", "has_voted": false }))
        .await;

    app.post("/api/booth/submit-vote")
        .json(json!({ "voter_token": token, "candidate_id": 1 }))
        .await
        .assert_ok()
        .assert_json(json!({ "ok": true }));

    app.assert_database_has("voters", json!({ "nim": "225443001", "has_voted": true }))
        .await;
    app.assert_database_count("votes", 1).await;

    Ok(())
}

#[laravel::test]
async fn voters_csv_import_adds_valid_rows_and_reports_invalid_ones(app: Application) -> laravel::Result<()> {
    let csv = "nim,nama,jurusan,kelas,remote\n\
               225443101,Mahasiswa Satu,TOM,2AEB-1,0\n\
               225443102,Mahasiswa Dua,TM,2MEB-1,1\n\
               12345,Salah NIM,TOM,2AEB-1,0\n";

    app.post("/api/kpr/voters/import")
        .with_session(json!({ "kpr_admin_id": 1 }))
        .json(json!({ "csv": csv }))
        .await
        .assert_ok()
        .assert_json(json!({ "ok": true, "imported": 2, "skipped": 1 }));

    app.assert_database_has("voters", json!({ "nim": "225443102", "is_remote_allowed": true }))
        .await;
    app.assert_database_missing("voters", json!({ "nim": "12345" })).await;

    Ok(())
}

#[laravel::test]
async fn candidates_can_be_added_and_deleted_but_at_least_one_remains(app: Application) -> laravel::Result<()> {
    // Seeder: 2 paslon (id 1, 2), tanpa suara.
    app.post("/api/kpr/candidates")
        .with_session(json!({ "kpr_admin_id": 1 }))
        .json(json!({ "president_name": "Calon Tiga", "vice_president_name": "Wakil Tiga" }))
        .await
        .assert_ok()
        .assert_json(json!({ "ok": true, "candidate_number": 3 }));

    app.assert_database_has(
        "candidates",
        json!({ "candidate_number": 3, "president_name": "Calon Tiga" }),
    )
    .await;

    app.delete("/api/kpr/candidates/3")
        .with_session(json!({ "kpr_admin_id": 1 }))
        .await
        .assert_ok();

    // Hapus paslon 1 -> tersisa 1 (paslon 2). Paslon terakhir tidak boleh dihapus.
    app.delete("/api/kpr/candidates/1")
        .with_session(json!({ "kpr_admin_id": 1 }))
        .await
        .assert_ok();
    app.assert_database_count("candidates", 1).await;

    app.delete("/api/kpr/candidates/2")
        .with_session(json!({ "kpr_admin_id": 1 }))
        .await
        .assert_status(409);

    Ok(())
}

#[laravel::test]
async fn blank_vote_is_valid_only_when_there_is_exactly_one_candidate(app: Application) -> laravel::Result<()> {
    open_session(1).await?;

    // Seeder: 2 paslon -> kotak kosong ditolak.
    let scanned = app
        .post("/api/booth/verify-qr")
        .json(json!({ "qr_raw": "225443001", "booth_identifier": "BILIK-01" }))
        .await;
    let token = scanned.json()["voter_token"].as_str().expect("token issued").to_owned();

    app.post("/api/booth/submit-vote")
        .json(json!({ "voter_token": token, "is_blank": true }))
        .await
        .assert_status(400);

    // Sisakan 1 paslon (hapus id 2).
    db::query!("DELETE FROM candidates WHERE id = 2").delete().await?;

    // Halaman bilik mengirim flag blankOptionAllowed=true.
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .equals("blankOptionAllowed", true);

    app.post("/api/booth/submit-vote")
        .json(json!({ "voter_token": token, "is_blank": true }))
        .await
        .assert_ok()
        .assert_json(json!({ "ok": true }));

    app.assert_database_has("votes", json!({ "is_blank": true, "candidate_id": null }))
        .await;
    app.assert_database_has("voters", json!({ "nim": "225443001", "has_voted": true }))
        .await;

    Ok(())
}
