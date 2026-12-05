export async function up(knex) {
  await knex.schema.createTable('templates', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('code', 80).notNullable().unique();
    table.string('subject', 255).notNullable();
    table.text('body_html').notNullable();
    table.timestamps(true, true);
  });

  await knex.schema.createTable('notifications', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('template_id').notNullable().references('id').inTable('templates');
    table.string('recipient_email', 254).notNullable();
    table.string('status', 20).notNullable().defaultTo('pending')
      .checkIn(['pending', 'sent', 'failed']);
    table.timestamps(true, true);

    table.index(['status', 'created_at']);
    table.index('template_id');
  });

  await knex.schema.createTable('email_logs', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('notification_id').notNullable().references('id').inTable('notifications');
    table.string('status', 20).notNullable().checkIn(['sent', 'failed']);
    table.text('message_id');
    table.text('error_message');
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.index(['notification_id', 'created_at']);
  });
}

export async function down(knex) {
  await knex.schema.dropTable('email_logs');
  await knex.schema.dropTable('notifications');
  await knex.schema.dropTable('templates');
}
