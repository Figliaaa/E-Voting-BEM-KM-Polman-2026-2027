use laravel::db::{self, AnyTransaction};

/// Indexes for the queries the PEMIRA dashboard and booth run on every request.
pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    // Dashboard counts votes per session and per candidate.
    db::query!(
        tx,
        "CREATE INDEX IF NOT EXISTS votes_session_index ON votes (election_session_id)"
    )
    .unprepared()
    .await?;

    db::query!(tx, "CREATE INDEX IF NOT EXISTS votes_candidate_index ON votes (candidate_id)")
        .unprepared()
        .await?;

    // A voter's token is looked up by NIM (scan) and by token (submit).
    db::query!(tx, "CREATE INDEX IF NOT EXISTS voter_tokens_nim_index ON voter_tokens (nim)")
        .unprepared()
        .await?;

    db::query!(
        tx,
        "CREATE INDEX IF NOT EXISTS voters_has_voted_index ON voters (has_voted)"
    )
    .unprepared()
    .await?;

    Ok(())
}
