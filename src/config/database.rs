use laravel::config::database::{ConnectionConfig, Database};
use laravel::config::{self, Env};

#[config::section]
fn database(env: &Env) -> Database {
    let mut database = Database::from_env(env);

    database
        .add_connection(
            "postgres",
            ConnectionConfig::new("postgres://postgres@127.0.0.1/laravel"),
        )
        .apply_env(env);

    // SQLite only enforces the REFERENCES clauses in the PEMIRA schema when this pragma is on.
    if database.default == "sqlite"
        && let Some(connection) = database.connections.remove("sqlite")
    {
        database.add_connection("sqlite", connection.initialize("PRAGMA foreign_keys = ON"));
    }

    database
}
