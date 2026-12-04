export async function up(knex) {
  await knex.schema.createTable('payments', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    // This UUID belongs to Core, which owns its own database.
    table.uuid('booking_id').notNullable().unique();
    table.integer('amount_vnd').notNullable().checkBetween([1, 100000000]);
    table.string('status', 20).notNullable().defaultTo('pending')
      .checkIn(['pending', 'succeeded', 'failed', 'expired', 'refunded']);
    table.timestamp('expires_at', { useTz: true }).notNullable();
    table.timestamps(true, true);
    table.check('expires_at > created_at', [], 'payments_expiry_after_creation');
  });

  await knex.schema.createTable('payment_transactions', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('payment_id').notNullable().references('payments.id').onDelete('RESTRICT');
    table.string('kind', 20).notNullable().checkIn(['charge', 'refund']);
    table.string('status', 20).notNullable().checkIn(['succeeded', 'failed']);
    table.integer('amount_vnd').notNullable().checkBetween([1, 100000000]);
    table.string('failure_code', 50);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.index(['payment_id', 'created_at']);
  });

  await knex.schema.createTable('refund_requests', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('payment_id').notNullable().references('payments.id').onDelete('RESTRICT');
    table.integer('amount_vnd').notNullable().checkBetween([1, 100000000]);
    table.string('status', 20).notNullable().defaultTo('pending')
      .checkIn(['pending', 'succeeded', 'failed']);
    table.timestamps(true, true);
    table.index(['payment_id']);
  });
}

export async function down(knex) {
  await knex.schema.dropTable('refund_requests');
  await knex.schema.dropTable('payment_transactions');
  await knex.schema.dropTable('payments');
}
