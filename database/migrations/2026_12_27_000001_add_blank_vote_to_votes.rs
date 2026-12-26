use laravel::db::AnyTransaction;

/// "Kotak kosong": a valid blank ballot. `votes.candidate_id` becomes nullable and
/// `is_blank` marks such a vote, so a single-candidate election can still be opposed.
pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("votes", |table| {
            table.integer("candidate_id").nullable().change();
            table.boolean("is_blank").default(false);
        })
        .await?;

    Ok(())
}
