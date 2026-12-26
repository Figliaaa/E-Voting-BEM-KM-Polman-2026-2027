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
