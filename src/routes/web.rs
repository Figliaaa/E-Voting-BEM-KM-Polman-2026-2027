use crate::http::handlers::{admin, admins, booth, candidates, voters};
use laravel::http::middleware::Throttle;
use laravel::routing::Router;

pub fn routes(route: &mut Router) {
    // Jalur Pemilih / Bilik Suara
    route.get("/", booth::index);
    route
        .post("/api/booth/verify-qr", booth::verify_qr)
        .middleware(Throttle::per_minute(30).bucket("booth-verify"));
    route
        .post("/api/booth/verify-token", booth::verify_token)
        .middleware(Throttle::per_minute(30).bucket("booth-verify"));
    route.post("/api/booth/submit-vote", booth::submit_vote);

    // Jalur Panitia KPR (Admin)
    route.get("/kpr/login", admin::login_page);
    route.post("/api/kpr/login", admin::login);
    route.post("/api/kpr/logout", admin::logout);
    route.get("/kpr/dashboard", admin::dashboard);
    route.post("/api/kpr/session/toggle", admin::toggle_session);
    route.post("/api/kpr/override-qr", admin::manual_qr_override);
    route.post("/api/kpr/backup", admin::backup_database);
    route.get("/kpr/export-csv", admin::export_csv);

    // Manajemen DPT (Daftar Pemilih Tetap)
    route.get("/kpr/voters", voters::index);
    route.post("/api/kpr/voters", voters::store);
    route.post("/api/kpr/voters/import", voters::import_csv);
    route.patch("/api/kpr/voters/{nim}", voters::update);
    route.delete("/api/kpr/voters/{nim}", voters::destroy);

    // Manajemen pasangan calon & foto
    route.get("/kpr/candidates", candidates::index);
    route.post("/api/kpr/candidates", candidates::store);
    route.patch("/api/kpr/candidates/{id}", candidates::update);
    route.delete("/api/kpr/candidates/{id}", candidates::destroy);
    route.post("/api/kpr/candidates/{id}/photo", candidates::update_photo);

    // Manajemen akun panitia KPR
    route.get("/kpr/admins", admins::index);
    route.post("/api/kpr/admins", admins::store);
    route.patch("/api/kpr/admins/{id}", admins::update);
    route.delete("/api/kpr/admins/{id}", admins::destroy);
}
