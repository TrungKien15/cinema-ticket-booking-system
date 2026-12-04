/**
 * Migration 001: Create cinemas, users, refresh_tokens, and email_verification_tokens
 * @param {import('knex').Knex} knex
 */
export async function up(knex) {
  await knex.schema.createTable('cinemas', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name', 150).notNullable();
    table.string('slug', 160).notNullable().unique();
    table.string('address', 255).notNullable();
    table.string('city', 100).notNullable();
    table.string('phone', 20);
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamps(true, true);

    table.index(['city'], 'idx_cinemas_city');
    table.index(['is_active'], 'idx_cinemas_is_active');
  });

  await knex.schema.createTable('users', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('email', 255).notNullable().unique();
    table.string('password_hash', 255).notNullable();
    table.string('full_name', 150).notNullable();
    table.string('phone', 20);
    table
      .string('role', 20)
      .notNullable()
      .defaultTo('customer')
      .checkIn(['customer', 'staff', 'manager', 'admin']);
    table
      .uuid('cinema_id')
      .nullable()
      .references('id')
      .inTable('cinemas')
      .onDelete('SET NULL');
    table
      .string('status', 20)
      .notNullable()
      .defaultTo('active')
      .checkIn(['active', 'locked']);
    table.timestamp('email_verified_at', { useTz: true }).nullable();
    table.timestamps(true, true);

    table.index(['role'], 'idx_users_role');
    table.index(['cinema_id'], 'idx_users_cinema_id');
    table.index(['status'], 'idx_users_status');
  });

  await knex.schema.createTable('refresh_tokens', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('user_id')
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');
    table.uuid('family_id').notNullable();
    table.string('token_hash', 128).notNullable().unique();
    table.timestamp('expires_at', { useTz: true }).notNullable();
    table.timestamp('revoked_at', { useTz: true }).nullable();
    table
      .uuid('replaced_by_id')
      .nullable()
      .references('id')
      .inTable('refresh_tokens')
      .onDelete('SET NULL');
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.index(['user_id'], 'idx_refresh_tokens_user_id');
    table.index(['family_id'], 'idx_refresh_tokens_family_id');
    table.index(['expires_at'], 'idx_refresh_tokens_expires_at');
  });

  await knex.schema.createTable('email_verification_tokens', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('user_id')
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');
    table.string('token_hash', 128).notNullable().unique();
    table
      .string('purpose', 32)
      .notNullable()
      .defaultTo('verify_email')
      .checkIn(['verify_email', 'reset_password']);
    table.timestamp('expires_at', { useTz: true }).notNullable();
    table.timestamp('used_at', { useTz: true }).nullable();
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.index(['user_id', 'purpose'], 'idx_email_tokens_user_purpose');
  });
}

/**
 * @param {import('knex').Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists('email_verification_tokens');
  await knex.schema.dropTableIfExists('refresh_tokens');
  await knex.schema.dropTableIfExists('users');
  await knex.schema.dropTableIfExists('cinemas');
}
