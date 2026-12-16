export async function up(knex) {
  await knex.schema.alterTable('refund_requests', (table) => {
    table.uuid('refund_request_id');
    table.string('reason', 255);
    table.unique(['payment_id', 'refund_request_id'], 'refund_requests_request_id_unique');
  });

  await knex.raw(`
    CREATE UNIQUE INDEX payment_transactions_successful_refund_unique
    ON payment_transactions (payment_id)
    WHERE kind = 'refund' AND status = 'succeeded'
  `);
}

export async function down(knex) {
  await knex.raw('DROP INDEX IF EXISTS payment_transactions_successful_refund_unique');
  await knex.schema.alterTable('refund_requests', (table) => {
    table.dropUnique(['payment_id', 'refund_request_id'], 'refund_requests_request_id_unique');
    table.dropColumns('refund_request_id', 'reason');
  });
}
