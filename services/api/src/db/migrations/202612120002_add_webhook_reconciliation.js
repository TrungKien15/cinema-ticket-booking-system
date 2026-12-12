export async function up(knex) {
  await knex.schema.alterTable('processed_webhook_events', (table) => {
    table.string('reconciliation_reason', 40);
    table.integer('reconciliation_amount_vnd').checkPositive();
  });
}

export async function down(knex) {
  await knex.schema.alterTable('processed_webhook_events', (table) => {
    table.dropColumns('reconciliation_reason', 'reconciliation_amount_vnd');
  });
}
