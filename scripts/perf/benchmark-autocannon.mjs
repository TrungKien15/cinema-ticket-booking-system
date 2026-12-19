import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import autocannon from 'autocannon';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const envPath = path.join(rootDir, '.env');

if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

// Run under production mode to avoid pino-pretty worker threads during high-throughput benchmarks.
process.env.NODE_ENV = 'production';
process.env.JWT_ACCESS_SECRET ||= 'cinema_jwt_access_secret_32_bytes_super_secure!';
process.env.JWT_REFRESH_SECRET ||= 'cinema_jwt_refresh_secret_32_bytes_super_secure!';
process.env.INTERNAL_API_KEY ||= 'cinema_internal_service_api_key_2026';
process.env.WEBHOOK_HMAC_SECRET ||= 'cinema_webhook_hmac_secret_key_2026';

const coreDbUrl =
  process.env.API_DB_URL ||
  process.env.CORE_DB_URL ||
  'postgresql://cinema_user:cinema_pass_change_me@localhost:5432/cinema_core';
const paymentDbUrl =
  process.env.PAYMENT_DB_URL ||
  'postgresql://cinema_user:cinema_pass_change_me@localhost:5432/cinema_payment';

// Import services sequentially so each service binds its own Knex DATABASE_URL.
process.env.DATABASE_URL = coreDbUrl;
const [
  { createApp: createCoreApp },
  { db: coreDb },
  { logger: coreLogger },
] = await Promise.all([
  import('../../services/api/src/app.js'),
  import('../../services/api/src/config/db.js'),
  import('../../services/api/src/config/logger.js'),
]);
coreLogger.level = 'silent';

process.env.DATABASE_URL = paymentDbUrl;
const [
  { createApp: createPaymentApp },
  { db: paymentDb },
  { env: paymentEnv },
  { logger: paymentLogger },
  { signServiceToken },
  { PAYMENT_SERVICE_TOKEN },
] = await Promise.all([
  import('../../services/payment-api/src/app.js'),
  import('../../services/payment-api/src/config/db.js'),
  import('../../services/payment-api/src/config/env.js'),
  import('../../services/payment-api/src/config/logger.js'),
  import('../../services/api/src/middlewares/internal-auth.js'),
  import('@cinema/shared'),
]);
paymentLogger.level = 'silent';

/**
 * Start an Express app on an ephemeral localhost port.
 */
function listenOnEphemeralPort(app) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        server,
        url: `http://127.0.0.1:${address.port}`,
      });
    });
    server.on('error', reject);
  });
}

/**
 * Gracefully close an HTTP server.
 */
function closeServer(server) {
  if (!server) return Promise.resolve();
  return new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

/**
 * Run autocannon with consistent promise handling.
 */
function runAutocannon(options) {
  return new Promise((resolve, reject) => {
    autocannon(options, (err, result) => {
      if (err) return reject(err);
      return resolve(result);
    });
  });
}

/**
 * Extract compact latency, throughput, and status-code metrics from an autocannon result.
 */
function summarizeResult(name, endpoint, result, extra = {}) {
  const statusCodes = Object.fromEntries(
    Object.entries(result.statusCodeStats || {}).map(([code, stat]) => [code, stat.count])
  );

  return {
    name,
    endpoint,
    connections: result.connections,
    durationSec: result.duration,
    requestsTotal: result.requests.total,
    rpsAverage: Number(result.requests.average.toFixed(2)),
    latencyMs: {
      min: Number(result.latency.min.toFixed(2)),
      average: Number(result.latency.average.toFixed(2)),
      p50: Number(result.latency.p50.toFixed(2)),
      p90: Number(result.latency.p90.toFixed(2)),
      p95: Number((result.latency.p95 ?? result.latency.p97_5).toFixed(2)),
      p97_5: Number(result.latency.p97_5.toFixed(2)),
      p99: Number(result.latency.p99.toFixed(2)),
      max: Number(result.latency.max.toFixed(2)),
    },
    status2xx: result['2xx'],
    status4xx: result['4xx'],
    status5xx: result['5xx'],
    non2xx: result.non2xx,
    errors: result.errors,
    timeouts: result.timeouts,
    statusCodes,
    ...extra,
  };
}

/**
 * Format benchmark scenario summaries as a Markdown table.
 */
function formatMarkdownTable(scenarios) {
  const header = [
    '| Scenario | Endpoint | Conns | Req total | RPS avg | Avg (ms) | p50 (ms) | p97.5 (ms) | p99 (ms) | 2xx | 429 | Errors | Target |',
    '| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |',
  ];

  const rows = scenarios.map((s) => {
    const count429 = s.statusCodes['429'] ?? 0;
    const statusText = s.passed ? 'PASS' : 'FAIL';
    return `| ${s.name} | \`${s.endpoint}\` | ${s.connections} | ${s.requestsTotal} | ${s.rpsAverage} | ${s.latencyMs.average} | ${s.latencyMs.p50} | ${s.latencyMs.p97_5} | ${s.latencyMs.p99} | ${s.status2xx} | ${count429} | ${s.errors} | ${statusText} (${s.target}) |`;
  });

  return [...header, ...rows].join('\n');
}

async function main() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const serviceTokenPublicKey = publicKey.export({ format: 'der', type: 'spki' }).toString('base64');

  const createdBookingIds = new Set();
  let coreListener;
  let paymentListener;
  let dosPaymentListener;

  try {
    coreListener = await listenOnEphemeralPort(createCoreApp({ enableRateLimit: false }));
    paymentListener = await listenOnEphemeralPort(createPaymentApp({ serviceTokenPublicKey }));

    // Fetch a real seeded showtime ID for the seat-status benchmark.
    const showtimesRes = await fetch(`${coreListener.url}/api/v1/showtimes?page=1&pageSize=20`);
    const showtimesPayload = await showtimesRes.json();
    if (!showtimesRes.ok || !showtimesPayload?.data?.length) {
      throw new Error('No seeded showtimes found. Run Core migrations and seeds first.');
    }
    const showtimeId = showtimesPayload.data[0].id;

    // 1. Showtimes list benchmark (< 200ms target)
    const showtimesRaw = await runAutocannon({
      title: 'Showtimes List',
      url: `${coreListener.url}/api/v1/showtimes?page=1&pageSize=20`,
      connections: 10,
      duration: 10,
    });
    const showtimesSummary = summarizeResult(
      'Showtimes List',
      'GET /api/v1/showtimes?page=1&pageSize=20',
      showtimesRaw,
      {
        target: '< 200ms avg/p97.5',
        passed:
          showtimesRaw.latency.average < 200 &&
          showtimesRaw.latency.p97_5 < 200 &&
          showtimesRaw['2xx'] > 0 &&
          showtimesRaw.non2xx === 0 &&
          showtimesRaw.errors === 0,
      }
    );

    // 2. Showtime seats status benchmark (< 100ms target)
    const seatsRaw = await runAutocannon({
      title: 'Showtime Seats',
      url: `${coreListener.url}/api/v1/showtimes/${showtimeId}/seats`,
      connections: 10,
      duration: 10,
    });
    const seatsSummary = summarizeResult(
      'Showtime Seats',
      `GET /api/v1/showtimes/${showtimeId}/seats`,
      seatsRaw,
      {
        target: '< 100ms avg/p97.5',
        passed:
          seatsRaw.latency.average < 100 &&
          seatsRaw.latency.p97_5 < 100 &&
          seatsRaw['2xx'] > 0 &&
          seatsRaw.non2xx === 0 &&
          seatsRaw.errors === 0,
      }
    );

    // 3. Payment create-intent throughput under route rate limit (25/min < 30 limit)
    const intentToken = await signServiceToken({
      privateKey,
      audience: PAYMENT_SERVICE_TOKEN.AUDIENCE,
      scope: PAYMENT_SERVICE_TOKEN.CREATE_INTENT,
      issuer: PAYMENT_SERVICE_TOKEN.ISSUER,
    });

    const paymentRaw = await runAutocannon({
      title: 'Payment Create Intent',
      url: paymentListener.url,
      connections: 5,
      amount: 25,
      requests: [
        {
          method: 'POST',
          path: '/api/v1/payments/create-intent',
          headers: {
            'Content-Type': 'application/json',
            'X-Internal-Api-Key': paymentEnv.INTERNAL_API_KEY,
            Authorization: `Bearer ${intentToken}`,
          },
          setupRequest(req) {
            const bookingId = randomUUID();
            createdBookingIds.add(bookingId);
            req.body = JSON.stringify({ bookingId, amountVnd: 95000 });
            return req;
          },
        },
      ],
    });
    const paymentSummary = summarizeResult(
      'Payment Create Intent',
      'POST /api/v1/payments/create-intent',
      paymentRaw,
      {
        target: '25x 2xx, 0 non-2xx',
        passed:
          paymentRaw['2xx'] === 25 &&
          paymentRaw.non2xx === 0 &&
          paymentRaw.errors === 0,
      }
    );

    // 4. Payment DoS rate-limit burst verification (fresh app instance, 40 reqs -> 30x 2xx + 10x 429)
    dosPaymentListener = await listenOnEphemeralPort(createPaymentApp({ serviceTokenPublicKey }));
    const dosToken = await signServiceToken({
      privateKey,
      audience: PAYMENT_SERVICE_TOKEN.AUDIENCE,
      scope: PAYMENT_SERVICE_TOKEN.CREATE_INTENT,
      issuer: PAYMENT_SERVICE_TOKEN.ISSUER,
    });

    const dosRaw = await runAutocannon({
      title: 'Payment DoS Rate Limit',
      url: dosPaymentListener.url,
      connections: 5,
      amount: 40,
      requests: [
        {
          method: 'POST',
          path: '/api/v1/payments/create-intent',
          headers: {
            'Content-Type': 'application/json',
            'X-Internal-Api-Key': paymentEnv.INTERNAL_API_KEY,
            Authorization: `Bearer ${dosToken}`,
          },
          setupRequest(req) {
            const bookingId = randomUUID();
            createdBookingIds.add(bookingId);
            req.body = JSON.stringify({ bookingId, amountVnd: 95000 });
            return req;
          },
        },
      ],
    });
    const count429 = dosRaw.statusCodeStats?.['429']?.count ?? 0;
    const dosSummary = summarizeResult(
      'Payment DoS Burst (40 req)',
      'POST /api/v1/payments/create-intent',
      dosRaw,
      {
        target: '30x 2xx + 10x 429',
        passed:
          dosRaw['2xx'] === 30 &&
          count429 === 10 &&
          dosRaw.errors === 0,
      }
    );

    const scenarios = [showtimesSummary, seatsSummary, paymentSummary, dosSummary];
    const allPassed = scenarios.every((s) => s.passed);

    const output = {
      generatedAt: new Date().toISOString(),
      environment: {
        nodeVersion: process.version,
        platform: `${process.platform} ${process.arch}`,
        seededShowtimeId: showtimeId,
      },
      allPassed,
      scenarios,
    };

    const perfDocsDir = path.join(rootDir, 'docs', 'perf');
    mkdirSync(perfDocsDir, { recursive: true });
    const outPath = path.join(perfDocsDir, 'autocannon-results.json');
    writeFileSync(outPath, `${JSON.stringify(output, null, 2)}\n`, 'utf8');

    console.log('\n=== N3.2 Autocannon Benchmark Results ===\n');
    console.log(formatMarkdownTable(scenarios));
    console.log(`\nSaved JSON results to: ${path.relative(rootDir, outPath)}`);

    if (!allPassed) {
      process.exitCode = 1;
    }
  } finally {
    if (createdBookingIds.size > 0) {
      await paymentDb('payments')
        .whereIn('booking_id', [...createdBookingIds])
        .del()
        .catch(() => {});
    }
    await Promise.allSettled([
      closeServer(coreListener?.server),
      closeServer(paymentListener?.server),
      closeServer(dosPaymentListener?.server),
    ]);
    await Promise.allSettled([coreDb.destroy(), paymentDb.destroy()]);
  }
}

main().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exitCode = 1;
});
