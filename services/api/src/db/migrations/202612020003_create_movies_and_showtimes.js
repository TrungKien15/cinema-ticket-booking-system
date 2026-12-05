/**
 * Migration 003: Create genres, movies, movie_genres, pricing_rules, and showtimes
 * @param {import('knex').Knex} knex
 */
export async function up(knex) {
  await knex.schema.createTable('genres', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name', 100).notNullable().unique();
    table.string('slug', 120).notNullable().unique();
  });

  await knex.schema.createTable('movies', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('title', 255).notNullable();
    table.string('slug', 260).notNullable().unique();
    table.text('description');
    table.integer('duration_minutes').notNullable().checkPositive();
    table.date('release_date').notNullable();
    table
      .string('age_rating', 10)
      .notNullable()
      .defaultTo('P')
      .checkIn(['P', 'K', 'T13', 'T16', 'T18']);
    table.string('poster_url', 500);
    table.string('trailer_url', 500);
    table.string('director', 150);
    table.text('cast');
    table
      .string('status', 20)
      .notNullable()
      .defaultTo('now_showing')
      .checkIn(['coming_soon', 'now_showing', 'ended']);
    table.timestamps(true, true);

    table.index(['status', 'release_date'], 'idx_movies_status_release');
    table.index(['title'], 'idx_movies_title');
  });

  await knex.schema.createTable('movie_genres', (table) => {
    table
      .uuid('movie_id')
      .notNullable()
      .references('id')
      .inTable('movies')
      .onDelete('CASCADE');
    table
      .uuid('genre_id')
      .notNullable()
      .references('id')
      .inTable('genres')
      .onDelete('CASCADE');
    table.primary(['movie_id', 'genre_id']);
  });

  await knex.schema.createTable('pricing_rules', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name', 120).notNullable();
    table
      .string('format', 20)
      .notNullable()
      .checkIn(['2D', '3D', 'IMAX']);
    table
      .string('seat_type', 20)
      .notNullable()
      .checkIn(['standard', 'vip', 'couple']);
    table
      .string('day_type', 20)
      .notNullable()
      .defaultTo('weekday')
      .checkIn(['weekday', 'weekend', 'holiday']);
    table.integer('price_vnd').notNullable().checkPositive();
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamps(true, true);

    table.unique(['format', 'seat_type', 'day_type'], 'uq_pricing_format_seat_day');
    table.index(['is_active'], 'idx_pricing_active');
  });

  await knex.schema.createTable('showtimes', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('movie_id')
      .notNullable()
      .references('id')
      .inTable('movies')
      .onDelete('RESTRICT');
    table
      .uuid('room_id')
      .notNullable()
      .references('id')
      .inTable('rooms')
      .onDelete('RESTRICT');
    table
      .uuid('cinema_id')
      .notNullable()
      .references('id')
      .inTable('cinemas')
      .onDelete('RESTRICT');
    table
      .string('format', 20)
      .notNullable()
      .checkIn(['2D', '3D', 'IMAX']);
    table.timestamp('starts_at', { useTz: true }).notNullable();
    table.timestamp('ends_at', { useTz: true }).notNullable();
    table.integer('base_price_vnd').notNullable().checkPositive();
    table
      .string('status', 20)
      .notNullable()
      .defaultTo('on_sale')
      .checkIn(['on_sale', 'started', 'completed', 'cancelled']);
    table.timestamps(true, true);

    table.check('?? > ??', ['ends_at', 'starts_at'], 'chk_showtimes_end_after_start');
    table.index(['movie_id', 'starts_at'], 'idx_showtimes_movie_starts');
    table.index(['cinema_id', 'starts_at'], 'idx_showtimes_cinema_starts');
    table.index(['room_id', 'starts_at'], 'idx_showtimes_room_starts');
    table.index(['status', 'format', 'starts_at'], 'idx_showtimes_status_format_starts');
  });
}

/**
 * @param {import('knex').Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists('showtimes');
  await knex.schema.dropTableIfExists('pricing_rules');
  await knex.schema.dropTableIfExists('movie_genres');
  await knex.schema.dropTableIfExists('movies');
  await knex.schema.dropTableIfExists('genres');
}
