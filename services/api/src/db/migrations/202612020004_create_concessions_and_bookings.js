/**
 * Migration 004: Create concessions, bookings, booking_seats, and booking_concessions
 * @param {import('knex').Knex} knex
 */
export async function up(knex) {
  await knex.schema.createTable('concessions', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name', 150).notNullable();
    table.text('description');
    table.integer('price_vnd').notNullable().checkBetween([0, 10000000]);
    table.string('image_url', 500);
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamps(true, true);

    table.index(['is_active'], 'idx_concessions_active');
  });

  await knex.schema.createTable('bookings', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('booking_code', 20).notNullable().unique();
    table
      .uuid('showtime_id')
      .notNullable()
      .references('id')
      .inTable('showtimes')
      .onDelete('RESTRICT');
    table
      .uuid('cinema_id')
      .notNullable()
      .references('id')
      .inTable('cinemas')
      .onDelete('RESTRICT');
    table
      .uuid('user_id')
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('SET NULL');
    table.string('customer_name', 150).notNullable();
    table.string('customer_email', 255).notNullable();
    table.string('customer_phone', 20).notNullable();
    table.integer('total_amount_vnd').notNullable().checkBetween([0, 100000000]);
    table
      .string('status', 20)
      .notNullable()
      .defaultTo('pending')
      .checkIn(['pending', 'confirmed', 'cancelled', 'checked_in', 'expired']);
    table.timestamp('hold_expires_at', { useTz: true }).nullable();
    table.string('payment_intent_id', 100).nullable();
    table.timestamp('paid_at', { useTz: true }).nullable();
    table.timestamp('cancelled_at', { useTz: true }).nullable();
    table.timestamp('checked_in_at', { useTz: true }).nullable();
    table
      .uuid('checked_in_by')
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('SET NULL');
    table.timestamps(true, true);

    table.index(['user_id', 'created_at'], 'idx_bookings_user_created');
    table.index(['showtime_id', 'status'], 'idx_bookings_showtime_status');
    table.index(['cinema_id', 'status'], 'idx_bookings_cinema_status');
    table.index(['hold_expires_at'], 'idx_bookings_hold_expires');
  });

  await knex.schema.createTable('booking_seats', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('booking_id')
      .notNullable()
      .references('id')
      .inTable('bookings')
      .onDelete('CASCADE');
    table
      .uuid('showtime_id')
      .notNullable()
      .references('id')
      .inTable('showtimes')
      .onDelete('CASCADE');
    table
      .uuid('seat_id')
      .notNullable()
      .references('id')
      .inTable('seats')
      .onDelete('RESTRICT');
    table.string('seat_code', 10).notNullable();
    table
      .string('seat_type', 20)
      .notNullable()
      .checkIn(['standard', 'vip', 'couple']);
    table.integer('price_vnd').notNullable().checkPositive();
    table
      .string('status', 20)
      .notNullable()
      .defaultTo('held')
      .checkIn(['held', 'booked', 'released']);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.index(['booking_id'], 'idx_booking_seats_booking');
    table.index(['showtime_id', 'status'], 'idx_booking_seats_showtime_status');
  });

  // Guarantee zero double-booking at PostgreSQL level when seat is held or booked
  await knex.raw(`
    CREATE UNIQUE INDEX idx_booking_seats_active_unique
    ON booking_seats (showtime_id, seat_id)
    WHERE status IN ('held', 'booked');
  `);

  await knex.schema.createTable('booking_concessions', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('booking_id')
      .notNullable()
      .references('id')
      .inTable('bookings')
      .onDelete('CASCADE');
    table
      .uuid('concession_id')
      .notNullable()
      .references('id')
      .inTable('concessions')
      .onDelete('RESTRICT');
    table.integer('quantity').notNullable().checkPositive();
    table.integer('unit_price_vnd').notNullable().checkBetween([0, 10000000]);
    table.integer('subtotal_vnd').notNullable().checkBetween([0, 100000000]);

    table.index(['booking_id'], 'idx_booking_concessions_booking');
  });
}

/**
 * @param {import('knex').Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists('booking_concessions');
  await knex.raw('DROP INDEX IF EXISTS idx_booking_seats_active_unique;');
  await knex.schema.dropTableIfExists('booking_seats');
  await knex.schema.dropTableIfExists('bookings');
  await knex.schema.dropTableIfExists('concessions');
}
