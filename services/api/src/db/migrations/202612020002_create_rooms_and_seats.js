/**
 * Migration 002: Create rooms and seats
 * @param {import('knex').Knex} knex
 */
export async function up(knex) {
  await knex.schema.createTable('rooms', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('cinema_id')
      .notNullable()
      .references('id')
      .inTable('cinemas')
      .onDelete('CASCADE');
    table.string('name', 100).notNullable();
    table
      .string('format', 20)
      .notNullable()
      .defaultTo('2D')
      .checkIn(['2D', '3D', 'IMAX']);
    table.integer('total_rows').notNullable().checkPositive();
    table.integer('total_cols').notNullable().checkPositive();
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamps(true, true);

    table.unique(['cinema_id', 'name'], 'uq_rooms_cinema_name');
    table.index(['cinema_id', 'is_active'], 'idx_rooms_cinema_active');
    table.index(['format'], 'idx_rooms_format');
  });

  await knex.schema.createTable('seats', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('room_id')
      .notNullable()
      .references('id')
      .inTable('rooms')
      .onDelete('CASCADE');
    table.string('row_label', 5).notNullable();
    table.integer('seat_number').notNullable().checkPositive();
    table.string('seat_code', 10).notNullable();
    table
      .string('seat_type', 20)
      .notNullable()
      .defaultTo('standard')
      .checkIn(['standard', 'vip', 'couple']);
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamps(true, true);

    table.unique(['room_id', 'row_label', 'seat_number'], 'uq_seats_room_pos');
    table.unique(['room_id', 'seat_code'], 'uq_seats_room_code');
    table.index(['room_id', 'seat_type'], 'idx_seats_room_type');
  });
}

/**
 * @param {import('knex').Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists('seats');
  await knex.schema.dropTableIfExists('rooms');
}
