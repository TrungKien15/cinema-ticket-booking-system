export async function up(knex) {
  await knex.schema.alterTable('payment_transactions', (table) => {
    table.uuid('attempt_id');
    table.string('method', 20).checkIn(['card', 'bank_transfer', 'e_wallet']);
    table.unique(['payment_id', 'attempt_id'], 'payment_transactions_attempt_id_unique');
  });

  await knex.raw(`
    CREATE UNIQUE INDEX payment_transactions_successful_charge_unique
    ON payment_transactions (payment_id)
    WHERE kind = 'charge' AND status = 'succeeded'
  `);
}

export async function down(knex) {
  await knex.raw('DROP INDEX payment_transactions_successful_charge_unique');
  await knex.schema.alterTable('payment_transactions', (table) => {
    table.dropUnique(['payment_id', 'attempt_id'], 'payment_transactions_attempt_id_unique');
    table.dropColumns('attempt_id', 'method');
  });
}
