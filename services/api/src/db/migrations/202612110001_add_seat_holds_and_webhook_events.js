/**
 * Migration 005: Add hold_token + nullable guest contact columns on bookings,
 * and create processed_webhook_events for idempotent webhook processing.
 * @param {import('knex').Knex} knex
 */
export async function up(knex) {
  await knex.schema.alterTable('bookings', (table) => {
    table.string('hold_token', 64).nullable().unique();
    table.string('customer_name', 150).nullable().alter();
    table.string('customer_email', 255).nullable().alter();
    table.string('customer_phone', 20).nullable().alter();
  });

  await knex.schema.createTable('processed_webhook_events', (table) => {
    table.uuid('event_id').primary();
    table.string('event_type', 40).notNullable();
    table.uuid('booking_id').notNullable();
    table.uuid('transaction_code').notNullable();
    table.timestamp('processed_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.index(['booking_id'], 'idx_processed_webhook_booking');
  });
}

/**
 * @param {import('knex').Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists('processed_webhook_events');
  await knex.schema.alterTable('bookings', (table) => {
    table.dropUnique(['hold_token']);
    table.dropColumn('hold_token');
    table.string('customer_name', 150).notNullable().alter();
    table.string('customer_email', 255).notNullable().alter();
    table.string('customer_phone', 20).notNullable().alter();
  });
}
