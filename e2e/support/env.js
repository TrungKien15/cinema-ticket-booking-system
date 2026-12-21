/** URLs of the stack under test. Defaults match `docker compose up -d`. */
export const API_URL = (process.env.E2E_API_URL ?? 'http://localhost:4001/api/v1').replace(/\/+$/, '');
export const MAILPIT_URL = (process.env.E2E_MAILPIT_URL ?? 'http://localhost:8025').replace(/\/+$/, '');

/** Demo accounts created by `npm run seed:run --workspace=@cinema/api` (see README). */
export const SEED_PASSWORD = process.env.E2E_SEED_PASSWORD ?? 'Cinema@2026';
export const ACCOUNTS = {
  admin: 'admin@cinema.vn',
  manager: 'manager.hcm@cinema.vn',
  staff: 'staff.hcm@cinema.vn',
  customer: 'customer@cinema.vn',
};

/** A short suffix that keeps names and emails unique across runs on the same database. */
export function runId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
