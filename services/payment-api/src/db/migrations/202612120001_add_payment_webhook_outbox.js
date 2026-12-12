export async function up(knex) {
  await knex.schema.createTable('payment_webhook_outbox', (table) => {
    table.uuid('id').primary();
    table.uuid('payment_id').notNullable().unique().references('payments.id').onDelete('RESTRICT');
    table.jsonb('payload').notNullable();
    table.integer('attempts').notNullable().defaultTo(0);
    table.timestamp('next_attempt_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('delivered_at', { useTz: true });
    table.timestamp('failed_at', { useTz: true });
    table.integer('last_http_status');
  });

  await knex.raw(`
    CREATE INDEX payment_webhook_outbox_pending
    ON payment_webhook_outbox (next_attempt_at, id)
    WHERE delivered_at IS NULL AND failed_at IS NULL
  `);
}

export async function down(knex) {
  await knex.schema.dropTable('payment_webhook_outbox');
}
