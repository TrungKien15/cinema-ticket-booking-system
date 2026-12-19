import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildBatchTicketFixtures,
  decodeTicketQrPng,
  runMailpitBatchCheck,
  summarizeLatencies,
} from '../scripts/mailpit-batch-utils.js';
import { buildTicketEmail } from '../src/tickets/email.js';
import { generateTicketQr } from '../src/tickets/qr.js';

const mailpitHttpPort = process.env.MAILPIT_TEST_HTTP_PORT;
const mailpitSmtpPort = process.env.MAILPIT_TEST_SMTP_PORT ?? 1025;

async function loadMailer(port) {
  vi.resetModules();
  vi.stubEnv('SMTP_HOST', '127.0.0.1');
  vi.stubEnv('SMTP_PORT', String(port));
  const { mailer } = await import('../src/config/mailer.js');
  return mailer;
}

describe('QR scan integrity & batch latency metrics (Kh3.3)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('decodes 20 distinct ticket QR PNGs back to their exact JSON payloads', async () => {
    const fixtures = buildBatchTicketFixtures(20, 'QRSCAN');

    await Promise.all(fixtures.map(async (fixture) => {
      const png = await generateTicketQr({
        bookingCode: fixture.bookingCode,
        verificationToken: fixture.verificationToken,
      });
      const decoded = decodeTicketQrPng(png);

      expect(decoded.payload).toEqual({
        version: 1,
        bookingCode: fixture.bookingCode,
        verificationToken: fixture.verificationToken,
      });
      expect(decoded.width).toBeGreaterThan(100);
      expect(decoded.height).toBe(decoded.width);
    }));
  }, 15_000);

  it('keeps the inline ticket-qr.png attachment scannable inside buildTicketEmail', async () => {
    const [fixture] = buildBatchTicketFixtures(1, 'INLINE');
    const { recipientEmail, ...ticket } = fixture;
    const email = await buildTicketEmail({ ...ticket, customerEmail: recipientEmail });
    const qrAttachment = email.attachments.find(({ filename }) => filename === 'ticket-qr.png');

    expect(qrAttachment).toBeDefined();
    const decoded = decodeTicketQrPng(qrAttachment.content);
    expect(decoded.payload).toEqual({
      version: 1,
      bookingCode: fixture.bookingCode,
      verificationToken: fixture.verificationToken,
    });
  });

  it('decodes QR codes with max-length booking codes and URL-safe special characters', async () => {
    const edgeTicket = {
      bookingCode: 'CINEMA-2026-MAX-9999',
      verificationToken: 'aZ09._~-token_with-ALL.safe~chars_1234567890',
    };
    const png = await generateTicketQr(edgeTicket);
    const decoded = decodeTicketQrPng(png);

    expect(decoded.payload).toEqual({ version: 1, ...edgeTicket });
  });

  it('throws when given an empty or corrupted PNG buffer', () => {
    expect(() => decodeTicketQrPng(Buffer.alloc(0))).toThrow('empty or invalid');
    expect(() => decodeTicketQrPng(Buffer.from('not-a-png'))).toThrow();
  });

  it('computes accurate latency percentiles (min, avg, p50, p95, p99, max)', () => {
    const samples = Array.from({ length: 100 }, (_, i) => i + 1);
    const stats = summarizeLatencies(samples);

    expect(stats).toEqual({
      count: 100,
      minMs: 1,
      avgMs: 50.5,
      p50Ms: 50,
      p95Ms: 95,
      p99Ms: 99,
      maxMs: 100,
    });
  });

  it('rejects empty latency sample arrays', () => {
    expect(() => summarizeLatencies([])).toThrow('must not be empty');
  });

  it('generates unique booking codes, tokens, and recipients for batch fixtures', () => {
    const fixtures = buildBatchTicketFixtures(25, 'UNIQ');

    expect(fixtures).toHaveLength(25);
    expect(new Set(fixtures.map((f) => f.bookingCode)).size).toBe(25);
    expect(new Set(fixtures.map((f) => f.verificationToken)).size).toBe(25);
    expect(new Set(fixtures.map((f) => f.recipientEmail)).size).toBe(25);
  });

  it.skipIf(!mailpitHttpPort)(
    'delivers a batch of 20 tickets concurrently to Mailpit with intact scannable QRs and bounded latency',
    async () => {
      const mailer = await loadMailer(mailpitSmtpPort);
      const runTag = randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase();

      const summary = await runMailpitBatchCheck({
        mailer,
        mailpitHttpBase: `http://127.0.0.1:${mailpitHttpPort}`,
        sender: 'notifications@cinema.test',
        count: 20,
        concurrency: 5,
        runTag,
      });

      expect(summary.count).toBe(20);
      expect(summary.totalDuplicates).toBe(0);
      expect(summary.allBytesIntact).toBe(true);
      expect(summary.allQrScansValid).toBe(true);
      expect(summary.smtpLatency.p95Ms).toBeLessThan(5000);
      expect(summary.endToEndLatency.p95Ms).toBeLessThan(5000);
    },
    30_000,
  );
});
