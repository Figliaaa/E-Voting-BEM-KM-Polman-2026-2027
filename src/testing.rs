use laravel::Application;
use laravel::foundation::ApplicationBuilder;

/// Create a fresh application for tests, reading `.env.testing` or `.env` with the overrides below.
pub fn create() -> Application {
    configure().create()
}

/// Absolute forward-slash SQLite URL for tests.
///
/// `refresh_database` turns `.env`'s relative path into an absolute Windows path, which
/// `sqlx-sqlite`'s URL round-trip can't parse (`InvalidPort`). An absolute URL built from the
/// manifest dir works on Windows and Unix alike.
fn test_database_url() -> String {
    let root = env!("CARGO_MANIFEST_DIR").replace('\\', "/");
    format!("sqlite://{root}/database/pemira.sqlite?mode=rwc")
}

pub fn configure() -> ApplicationBuilder {
    crate::configure()
        .for_testing(env!("CARGO_MANIFEST_DIR"))
        .with_env("DATABASE_URL", test_database_url())
        .with_envs([
            ("APP_ENV", "testing"),
            ("APP_DEBUG", "true"),
            ("BCRYPT_ROUNDS", "4"),
            ("BROADCAST_CONNECTION", "discard"),
            ("CACHE_STORE", "memory"),
            ("FEATURE_STORE", "memory"),
            ("INERTIA_SSR", "false"),
            ("MAIL_MAILER", "log"),
            ("OTEL_SDK_DISABLED", "true"),
            ("QUEUE_CONNECTION", "sync"),
            ("SEARCH_ENGINE", "database"),
            ("SESSION_DRIVER", "memory"),
            ("SMS_SENDER", "log"),
            ("WORKFLOW_STORE", "memory"),
        ])
        .refresh_database()
}
