import { pathToFileURL } from 'node:url';

/**
 * Seeds the core database only when both cinemas and users tables are empty so
 * `docker compose up` bootstraps demo data on first boot without wiping later edits.
 *
 * @param {import('knex').Knex} knexInstance
 * @returns {Promise<{ seeded: boolean }>}
 */
export async function seedIfEmpty(knexInstance) {
  const [existingCinema, existingUser] = await Promise.all([
    knexInstance('cinemas').first('id'),
    knexInstance('users').first('id'),
  ]);

  if (existingCinema || existingUser) {
    return { seeded: false };
  }

  await knexInstance.seed.run();
  return { seeded: true };
}

const entryHref = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;
if (entryHref && import.meta.url === entryHref) {
  const { db } = await import('../src/config/db.js');
  try {
    const { seeded } = await seedIfEmpty(db);
    console.log(
      seeded
        ? 'Seeded initial cinema core demo data.'
        : 'Skipped core seed because database already contains data.'
    );
  } finally {
    await db.destroy();
  }
}
