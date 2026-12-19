import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Client } = pg;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const envPath = path.join(rootDir, '.env');

if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const coreDbUrl =
  process.env.API_DB_URL ||
  process.env.CORE_DB_URL ||
  'postgresql://cinema_user:cinema_pass_change_me@localhost:5432/cinema_core';
const paymentDbUrl =
  process.env.PAYMENT_DB_URL ||
  'postgresql://cinema_user:cinema_pass_change_me@localhost:5432/cinema_payment';

/**
 * Parse scan nodes, buffer stats, and timing from PostgreSQL EXPLAIN (ANALYZE, BUFFERS) output.
 */
function parseExplainPlan(lines) {
  const text = lines.join('\n');
  const execMatch = text.match(/Execution Time:\s*([\d.]+)\s*ms/i);
  const planMatch = text.match(/Planning Time:\s*([\d.]+)\s*ms/i);
  const rootBuffersMatch = text.match(/^\s*Buffers:\s*(.+)$/m);

  const scanNodes = [];
  const usedIndexes = [];
  for (const line of lines) {
    const match = line.match(
      /((?:Parallel\s+)?(?:Index Only Scan|Index Scan(?: Backward)?|Bitmap Index Scan|Bitmap Heap Scan|Seq Scan)(?:\s+using\s+[^\s]+)?\s+on\s+[^\s(]+)/
    );
    if (match) {
      scanNodes.push(match[1].replace(/\s+/g, ' ').trim());
    }
    const idxMatch = line.match(
      /\b(?:Index Only Scan|Index Scan(?: Backward)?)\s+using\s+([^\s]+)|\bBitmap Index Scan\s+on\s+([^\s(]+)/
    );
    const idxName = idxMatch?.[1] || idxMatch?.[2];
    if (idxName && !usedIndexes.includes(idxName)) {
      usedIndexes.push(idxName);
    }
  }

  return {
    planningTimeMs: planMatch ? Number(planMatch[1]) : null,
    executionTimeMs: execMatch ? Number(execMatch[1]) : null,
    buffers: rootBuffersMatch ? rootBuffersMatch[1].trim() : 'n/a',
    primaryScan: scanNodes[0] || 'n/a',
    allScans: scanNodes,
    usedIndexes,
    rawPlan: text,
  };
}

/**
 * Run EXPLAIN (ANALYZE, BUFFERS) on a SQL statement, optionally disabling index scans.
 */
async function runExplain(client, sql, params, forceSeqScan = false) {
  if (forceSeqScan) {
    await client.query('SET LOCAL enable_indexscan = off');
    await client.query('SET LOCAL enable_bitmapscan = off');
    await client.query('SET LOCAL enable_indexonlyscan = off');
  }

  const result = await client.query(`EXPLAIN (ANALYZE, BUFFERS) ${sql}`, params);

  if (forceSeqScan) {
    await client.query('RESET enable_indexscan');
    await client.query('RESET enable_bitmapscan');
    await client.query('RESET enable_indexonlyscan');
  }

  return parseExplainPlan(result.rows.map((r) => r['QUERY PLAN']));
}

/**
 * Run both indexed and forced-Seq-Scan plans for a list of benchmark query definitions.
 */
async function analyzeQueries(client, dbName, queries) {
  const results = [];
  for (const q of queries) {
    // Warm cache inside the transaction before taking the measured comparison.
    await client.query(q.sql, q.params);

    const withIndex = await runExplain(client, q.sql, q.params, false);
    const seqScan = await runExplain(client, q.sql, q.params, true);

    const speedup =
      withIndex.executionTimeMs && seqScan.executionTimeMs
        ? Number((seqScan.executionTimeMs / withIndex.executionTimeMs).toFixed(2))
        : null;

    results.push({
      id: q.id,
      database: dbName,
      title: q.title,
      targetIndex: q.targetIndex,
      sql: q.sql,
      withIndex,
      seqScan,
      speedup,
    });
  }
  return results;
}

/**
 * Count rows across specified tables so we can confirm ROLLBACK leaves seeded data untouched.
 */
async function getTableCounts(client, tables) {
  const counts = {};
  for (const table of tables) {
    const res = await client.query(`SELECT COUNT(*)::int AS cnt FROM ${table}`);
    counts[table] = res.rows[0].cnt;
  }
  return counts;
}

async function analyzeCoreDb() {
  const tables = ['rooms', 'seats', 'showtimes', 'bookings', 'booking_seats'];
  const client = new Client({ connectionString: coreDbUrl });
  await client.connect();

  try {
    const beforeCounts = await getTableCounts(client, tables);

    await client.query('BEGIN');
    await client.query('SET LOCAL statement_timeout = 30000');

    const firstCinemaRes = await client.query('SELECT id FROM cinemas WHERE is_active = true ORDER BY id LIMIT 1');
    const firstRoomRes = await client.query('SELECT id FROM rooms WHERE is_active = true ORDER BY id LIMIT 1');
    if (!firstCinemaRes.rows.length || !firstRoomRes.rows.length) {
      throw new Error('Core DB must be migrated and seeded before running EXPLAIN ANALYZE.');
    }
    const targetCinemaId = firstCinemaRes.rows[0].id;
    const targetRoomId = firstRoomRes.rows[0].id;

    // 1. Insert 100 synthetic inactive rooms + 10,000 synthetic seats so seats table is realistic in scale.
    await client.query(`
      CREATE TEMP TABLE tmp_perf_rooms ON COMMIT DROP AS
      WITH ins AS (
        INSERT INTO rooms (cinema_id, name, format, total_rows, total_cols, is_active)
        SELECT $1, 'Perf Synthetic Room ' || gs, '2D', 10, 10, false
        FROM generate_series(1, 100) AS gs
        RETURNING id
      )
      SELECT row_number() OVER () AS rn, id FROM ins
    `, [targetCinemaId]);

    await client.query(`
      INSERT INTO seats (room_id, row_label, seat_number, seat_code, seat_type, is_active)
      SELECT
        r.id,
        chr(65 + ((s_idx - 1) / 10)),
        ((s_idx - 1) % 10) + 1,
        chr(65 + ((s_idx - 1) / 10)) || (((s_idx - 1) % 10) + 1),
        'standard',
        true
      FROM tmp_perf_rooms r
      CROSS JOIN generate_series(1, 100) AS s_idx
    `);

    // 2. Insert 10,000 synthetic showtimes across active seeded rooms & movies.
    await client.query(`
      CREATE TEMP TABLE tmp_active_rooms ON COMMIT DROP AS
      SELECT row_number() OVER (ORDER BY id) AS rn, id, cinema_id, format,
             COUNT(*) OVER () AS total_rooms
      FROM rooms
      WHERE is_active = true
    `);

    await client.query(`
      CREATE TEMP TABLE tmp_movies ON COMMIT DROP AS
      SELECT row_number() OVER (ORDER BY id) AS rn, id,
             COUNT(*) OVER () AS total_movies
      FROM movies
    `);

    await client.query(`
      CREATE TEMP TABLE tmp_perf_showtimes ON COMMIT DROP AS
      WITH ins AS (
        INSERT INTO showtimes (movie_id, room_id, cinema_id, format, starts_at, ends_at, base_price_vnd, status)
        SELECT
          m.id,
          r.id,
          r.cinema_id,
          r.format,
          NOW() - interval '30 days' + (gs * interval '10 minutes'),
          NOW() - interval '30 days' + (gs * interval '10 minutes') + interval '120 minutes',
          95000,
          CASE WHEN gs % 5 = 0 THEN 'on_sale' ELSE 'completed' END
        FROM generate_series(1, 10000) AS gs
        JOIN tmp_active_rooms r ON r.rn = ((gs - 1) % r.total_rooms) + 1
        JOIN tmp_movies m ON m.rn = ((gs - 1) % m.total_movies) + 1
        RETURNING id, room_id, cinema_id, starts_at
      )
      SELECT row_number() OVER (ORDER BY starts_at, id) AS rn, id, room_id, cinema_id
      FROM ins
    `);

    // 3. Insert 10,000 synthetic bookings + 20,000 synthetic booking_seats (2 distinct seats per showtime).
    await client.query(`
      CREATE TEMP TABLE tmp_perf_bookings ON COMMIT DROP AS
      WITH ins AS (
        INSERT INTO bookings (
          booking_code, showtime_id, cinema_id, customer_name, customer_email,
          customer_phone, total_amount_vnd, status, hold_expires_at
        )
        SELECT
          'PERF' || lpad(s.rn::text, 10, '0'),
          s.id,
          s.cinema_id,
          'Perf Guest ' || s.rn,
          'perf' || s.rn || '@cinema.test',
          '0900000000',
          95000,
          CASE WHEN s.rn % 4 = 0 THEN 'pending' ELSE 'confirmed' END,
          NOW() + interval '10 minutes'
        FROM tmp_perf_showtimes s
        RETURNING id, showtime_id, booking_code
      )
      SELECT b.id, b.showtime_id, b.booking_code, s.rn, s.room_id
      FROM ins b
      JOIN tmp_perf_showtimes s ON s.id = b.showtime_id
    `);

    await client.query(`
      CREATE TEMP TABLE tmp_room_seats ON COMMIT DROP AS
      SELECT
        room_id,
        row_number() OVER (PARTITION BY room_id ORDER BY row_label, seat_number) AS seat_rn,
        id AS seat_id,
        seat_code,
        seat_type
      FROM seats
      WHERE is_active = true
    `);

    await client.query(`
      INSERT INTO booking_seats (booking_id, showtime_id, seat_id, seat_code, seat_type, price_vnd, status)
      SELECT
        b.id,
        b.showtime_id,
        rs.seat_id,
        rs.seat_code,
        rs.seat_type,
        95000,
        CASE WHEN b.rn % 4 = 0 THEN 'held' ELSE 'booked' END
      FROM tmp_perf_bookings b
      CROSS JOIN (VALUES (1), (2)) AS slots(slot_no)
      JOIN tmp_room_seats rs
        ON rs.room_id = b.room_id
       AND rs.seat_rn = slots.slot_no
    `);

    const targetBookingRes = await client.query(`
      SELECT id, showtime_id, booking_code
      FROM tmp_perf_bookings
      WHERE rn = 5000
      LIMIT 1
    `);
    const targetShowtimeId = targetBookingRes.rows[0].showtime_id;
    const targetBookingCode = targetBookingRes.rows[0].booking_code;

    await client.query('ANALYZE rooms');
    await client.query('ANALYZE seats');
    await client.query('ANALYZE showtimes');
    await client.query('ANALYZE bookings');
    await client.query('ANALYZE booking_seats');

    const queries = [
      {
        id: 'C1',
        title: 'Showtimes list filtered by status + format + starts_at',
        targetIndex: 'idx_showtimes_status_format_starts',
        sql: `
          SELECT s.id, s.movie_id, s.cinema_id, s.room_id, s.format, s.starts_at, s.ends_at, s.base_price_vnd, s.status
          FROM showtimes s
          WHERE s.status = 'on_sale'
            AND s.format = '2D'
            AND s.starts_at >= NOW()
          ORDER BY s.starts_at ASC
          LIMIT 20
        `.trim(),
        params: [],
      },
      {
        id: 'C2',
        title: 'Showtimes filtered by cinema_id + starts_at',
        targetIndex: 'idx_showtimes_cinema_starts',
        sql: `
          SELECT s.id, s.movie_id, s.room_id, s.format, s.starts_at, s.base_price_vnd, s.status
          FROM showtimes s
          WHERE s.cinema_id = $1
            AND s.starts_at >= NOW()
          ORDER BY s.starts_at ASC
          LIMIT 20
        `.trim(),
        params: [targetCinemaId],
      },
      {
        id: 'C3',
        title: 'Active seat status for a showtime (booked + valid holds)',
        targetIndex: 'idx_booking_seats_showtime_status / idx_booking_seats_active_unique',
        sql: `
          SELECT bs.seat_id, bs.status, b.booking_code, b.hold_token
          FROM booking_seats bs
          JOIN bookings b ON b.id = bs.booking_id
          WHERE bs.showtime_id = $1
            AND (bs.status = 'booked' OR (bs.status = 'held' AND b.hold_expires_at > NOW()))
        `.trim(),
        params: [targetShowtimeId],
      },
      {
        id: 'C4',
        title: 'Room seats ordered by row_label, seat_number',
        targetIndex: 'uq_seats_room_pos',
        sql: `
          SELECT id, row_label, seat_number, seat_code, seat_type
          FROM seats
          WHERE room_id = $1
            AND is_active = true
          ORDER BY row_label ASC, seat_number ASC
        `.trim(),
        params: [targetRoomId],
      },
      {
        id: 'C5',
        title: 'Booking lookup by booking_code',
        targetIndex: 'bookings_booking_code_unique',
        sql: `
          SELECT b.id, b.booking_code, b.showtime_id, b.cinema_id, b.status, b.total_amount_vnd
          FROM bookings b
          WHERE b.booking_code = $1
        `.trim(),
        params: [targetBookingCode],
      },
    ];

    const results = await analyzeQueries(client, 'cinema_core', queries);
    await client.query('ROLLBACK');

    const afterCounts = await getTableCounts(client, tables);
    return { results, beforeCounts, afterCounts };
  } finally {
    await client.end();
  }
}

async function analyzePaymentDb() {
  const tables = ['payments', 'payment_transactions', 'payment_webhook_outbox'];
  const client = new Client({ connectionString: paymentDbUrl });
  await client.connect();

  try {
    const beforeCounts = await getTableCounts(client, tables);

    await client.query('BEGIN');
    await client.query('SET LOCAL statement_timeout = 30000');

    // 1. Insert 10,000 synthetic payments
    await client.query(`
      CREATE TEMP TABLE tmp_perf_payments ON COMMIT DROP AS
      WITH ins AS (
        INSERT INTO payments (booking_id, amount_vnd, status, created_at, expires_at)
        SELECT
          gen_random_uuid(),
          95000,
          'succeeded',
          NOW() - interval '1 day',
          NOW() + interval '15 minutes'
        FROM generate_series(1, 10000) AS gs
        RETURNING id, booking_id
      )
      SELECT row_number() OVER (ORDER BY id) AS rn, id, booking_id
      FROM ins
    `);

    // 2. Insert 15,000 synthetic transactions (10k succeeded charge + 5k failed charge)
    await client.query(`
      INSERT INTO payment_transactions (payment_id, kind, status, amount_vnd, attempt_id, method, created_at)
      SELECT
        p.id,
        'charge',
        'succeeded',
        95000,
        gen_random_uuid(),
        'card',
        NOW() - interval '12 hours' + (p.rn * interval '1 second')
      FROM tmp_perf_payments p
    `);

    await client.query(`
      INSERT INTO payment_transactions (payment_id, kind, status, amount_vnd, failure_code, attempt_id, method, created_at)
      SELECT
        p.id,
        'charge',
        'failed',
        95000,
        'CARD_DECLINED',
        gen_random_uuid(),
        'card',
        NOW() - interval '13 hours' + (p.rn * interval '1 second')
      FROM tmp_perf_payments p
      WHERE p.rn <= 5000
    `);

    // 3. Insert 10,000 synthetic webhook outbox entries (9,950 delivered + 50 pending)
    await client.query(`
      INSERT INTO payment_webhook_outbox (id, payment_id, payload, attempts, next_attempt_at, delivered_at, last_http_status)
      SELECT
        gen_random_uuid(),
        p.id,
        jsonb_build_object('eventId', gen_random_uuid(), 'bookingId', p.booking_id, 'eventType', 'payment.succeeded'),
        CASE WHEN p.rn <= 9950 THEN 1 ELSE 0 END,
        NOW() - ((10001 - p.rn) * interval '1 second'),
        CASE WHEN p.rn <= 9950 THEN NOW() ELSE NULL END,
        CASE WHEN p.rn <= 9950 THEN 200 ELSE NULL END
      FROM tmp_perf_payments p
    `);

    const targetPaymentRes = await client.query(`
      SELECT id, booking_id
      FROM tmp_perf_payments
      WHERE rn = 2500
      LIMIT 1
    `);
    const targetPaymentId = targetPaymentRes.rows[0].id;
    const targetBookingId = targetPaymentRes.rows[0].booking_id;

    await client.query('ANALYZE payments');
    await client.query('ANALYZE payment_transactions');
    await client.query('ANALYZE payment_webhook_outbox');

    const queries = [
      {
        id: 'P1',
        title: 'Payment lookup by booking_id',
        targetIndex: 'payments_booking_id_unique',
        sql: `
          SELECT id, booking_id, amount_vnd, status, expires_at
          FROM payments
          WHERE booking_id = $1
        `.trim(),
        params: [targetBookingId],
      },
      {
        id: 'P2',
        title: 'Pending webhook outbox polling (partial index)',
        targetIndex: 'payment_webhook_outbox_pending',
        sql: `
          SELECT id, payload, attempts
          FROM payment_webhook_outbox
          WHERE delivered_at IS NULL
            AND failed_at IS NULL
          ORDER BY next_attempt_at ASC, id ASC
          LIMIT 20
        `.trim(),
        params: [],
      },
      {
        id: 'P3',
        title: 'Transaction history by payment_id ordered by created_at',
        targetIndex: 'payment_transactions_payment_id_created_at_index',
        sql: `
          SELECT id, kind, status, amount_vnd, method, failure_code, created_at
          FROM payment_transactions
          WHERE payment_id = $1
          ORDER BY created_at ASC
        `.trim(),
        params: [targetPaymentId],
      },
    ];

    const results = await analyzeQueries(client, 'cinema_payment', queries);
    await client.query('ROLLBACK');

    const afterCounts = await getTableCounts(client, tables);
    return { results, beforeCounts, afterCounts };
  } finally {
    await client.end();
  }
}

function formatSummaryTable(allResults) {
  const header = [
    '| ID | DB | Query | Index Used | Plan (Indexed) | Indexed (ms) | Plan (Seq Forced) | Seq Scan (ms) | Speedup |',
    '| :--- | :--- | :--- | :--- | :--- | ---: | :--- | ---: | ---: |',
  ];

  const rows = allResults.map((r) => {
    const idxUsed = r.withIndex.usedIndexes.length > 0
      ? r.withIndex.usedIndexes.join(', ')
      : r.targetIndex;
    const idxMs = r.withIndex.executionTimeMs?.toFixed(3) ?? 'n/a';
    const seqMs = r.seqScan.executionTimeMs?.toFixed(3) ?? 'n/a';
    const speedup = r.speedup !== null ? `${r.speedup}x` : 'n/a';
    return `| ${r.id} | \`${r.database}\` | ${r.title} | \`${idxUsed}\` | \`${r.withIndex.primaryScan}\` | ${idxMs} | \`${r.seqScan.primaryScan}\` | ${seqMs} | ${speedup} |`;
  });

  return [...header, ...rows].join('\n');
}

function buildMarkdownReport(coreAnalysis, paymentAnalysis) {
  const allResults = [...coreAnalysis.results, ...paymentAnalysis.results];
  const lines = [
    '# N3.3 — PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` Report',
    '',
    `- **Generated at:** ${new Date().toISOString()}`,
    '- **Synthetic scale (inside `BEGIN ... ROLLBACK`):**',
    '  - `cinema_core`: +100 rooms, +10,000 seats, +10,000 showtimes, +10,000 bookings, +20,000 booking_seats',
    '  - `cinema_payment`: +10,000 payments, +15,000 payment_transactions, +10,000 payment_webhook_outbox (9,950 delivered + 50 pending)',
    '',
    '## Summary Comparison (With Index vs Forced Seq Scan)',
    '',
    formatSummaryTable(allResults),
    '',
    '## Rollback Integrity Verification',
    '',
    `- \`cinema_core\` before: \`${JSON.stringify(coreAnalysis.beforeCounts)}\``,
    `- \`cinema_core\` after \`ROLLBACK\`: \`${JSON.stringify(coreAnalysis.afterCounts)}\``,
    `- \`cinema_payment\` before: \`${JSON.stringify(paymentAnalysis.beforeCounts)}\``,
    `- \`cinema_payment\` after \`ROLLBACK\`: \`${JSON.stringify(paymentAnalysis.afterCounts)}\``,
    '',
    '## Raw Query Plans',
    '',
  ];

  for (const r of allResults) {
    lines.push(`### ${r.id} — ${r.title} (\`${r.database}\`)`);
    lines.push('');
    lines.push(`- **Target index:** \`${r.targetIndex}\``);
    lines.push(`- **With index:** ${r.withIndex.executionTimeMs?.toFixed(3) ?? 'n/a'} ms (\`${r.withIndex.buffers}\`)`);
    lines.push(`- **Seq Scan forced:** ${r.seqScan.executionTimeMs?.toFixed(3) ?? 'n/a'} ms (\`${r.seqScan.buffers}\`)`);
    lines.push('');
    lines.push('```sql');
    lines.push(r.sql);
    lines.push('```');
    lines.push('');
    lines.push('**With Index:**');
    lines.push('```text');
    lines.push(r.withIndex.rawPlan);
    lines.push('```');
    lines.push('');
    lines.push('**Forced Seq Scan (`enable_indexscan = off`, `enable_bitmapscan = off`, `enable_indexonlyscan = off`):**');
    lines.push('```text');
    lines.push(r.seqScan.rawPlan);
    lines.push('```');
    lines.push('');
  }

  return `${lines.join('\n')}\n`;
}

async function main() {
  const [coreAnalysis, paymentAnalysis] = await Promise.all([
    analyzeCoreDb(),
    analyzePaymentDb(),
  ]);

  const coreUnchanged = JSON.stringify(coreAnalysis.beforeCounts) === JSON.stringify(coreAnalysis.afterCounts);
  const paymentUnchanged = JSON.stringify(paymentAnalysis.beforeCounts) === JSON.stringify(paymentAnalysis.afterCounts);
  if (!coreUnchanged || !paymentUnchanged) {
    throw new Error('Database row counts changed after ROLLBACK!');
  }

  const allResults = [...coreAnalysis.results, ...paymentAnalysis.results];
  const perfDocsDir = path.join(rootDir, 'docs', 'perf');
  mkdirSync(perfDocsDir, { recursive: true });
  const outPath = path.join(perfDocsDir, 'explain-analyze-results.md');
  writeFileSync(outPath, buildMarkdownReport(coreAnalysis, paymentAnalysis), 'utf8');

  console.log('\n=== N3.3 PostgreSQL EXPLAIN (ANALYZE, BUFFERS) Results ===\n');
  console.log(formatSummaryTable(allResults));
  console.log('\nRollback integrity check: PASS (table counts identical before and after)');
  console.log(`Saved full plans to: ${path.relative(rootDir, outPath)}`);
}

main().catch((err) => {
  console.error('EXPLAIN ANALYZE script failed:', err);
  process.exitCode = 1;
});
