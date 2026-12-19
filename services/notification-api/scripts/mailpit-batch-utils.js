import { createHash, randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { buildTicketEmail } from '../src/tickets/email.js';

const MOVIES = [
  'Mưa Đỏ',
  'Địa Đạo: Mặt Trời Trong Bóng Tối',
  'Lật Mặt 8: Vòng Tay Nắng',
  'Thám Tử Kiên: Kỳ Án Không Đầu',
];

const CINEMAS = [
  'CinemaHub Nguyễn Văn Cừ',
  'CinemaHub Vincom Đồng Khởi',
  'CinemaHub Landmark 81',
];

const ROOMS = ['Phòng 01', 'Phòng 02', 'Phòng 03', 'Phòng IMAX'];

const COMBOS = [
  [{ name: 'Combo bắp nước lớn', quantity: 1 }],
  [{ name: 'Combo đôi bắp phô mai', quantity: 2 }],
  [],
];

/**
 * Decodes a QR code PNG buffer back into its raw text and parsed JSON payload.
 * Simulates scanning the QR image received in an email attachment.
 * @param {Buffer} pngBuffer
 */
export function decodeTicketQrPng(pngBuffer) {
  if (!Buffer.isBuffer(pngBuffer) || pngBuffer.length === 0) {
    throw new Error('QR PNG buffer is empty or invalid');
  }
  const png = PNG.sync.read(pngBuffer);
  const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  if (!decoded?.data) {
    throw new Error('Unable to decode QR code from PNG image');
  }
  return {
    raw: decoded.data,
    payload: JSON.parse(decoded.data),
    width: png.width,
    height: png.height,
  };
}

/**
 * Computes min, average, p50, p95, p99 and max latency (ms) from a sample array.
 * @param {number[]} samplesMs
 */
export function summarizeLatencies(samplesMs) {
  if (!Array.isArray(samplesMs) || samplesMs.length === 0) {
    throw new Error('Latency sample array must not be empty');
  }
  const sorted = [...samplesMs].sort((a, b) => a - b);
  const round = (n) => Math.round(n * 100) / 100;
  const percentile = (p) => {
    const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
    return round(sorted[index]);
  };
  const sum = sorted.reduce((acc, value) => acc + value, 0);

  return {
    count: sorted.length,
    minMs: round(sorted[0]),
    avgMs: round(sum / sorted.length),
    p50Ms: percentile(50),
    p95Ms: percentile(95),
    p99Ms: percentile(99),
    maxMs: round(sorted[sorted.length - 1]),
  };
}

/**
 * Generates realistic batch ticket fixtures with unique booking codes & tokens.
 * @param {number} count
 * @param {string} [runTag]
 */
export function buildBatchTicketFixtures(count, runTag = randomBytes(3).toString('hex').toUpperCase()) {
  return Array.from({ length: count }, (_, idx) => {
    const seq = String(idx + 1).padStart(3, '0');
    const rowLetter = String.fromCharCode(65 + (idx % 10));
    const seatNumber = String((idx % 12) + 1).padStart(2, '0');
    return {
      bookingCode: `MP-${runTag}-${seq}`,
      verificationToken: `tok_${runTag.toLowerCase()}_${seq}_${randomBytes(8).toString('hex')}`,
      recipientEmail: `batch-${runTag.toLowerCase()}-${seq}@cinema.test`,
      cinemaName: CINEMAS[idx % CINEMAS.length],
      movieTitle: MOVIES[idx % MOVIES.length],
      roomName: ROOMS[idx % ROOMS.length],
      showtimeStartsAt: '2026-12-20T12:30:00Z',
      seatCodes: [`${rowLetter}${seatNumber}`],
      combos: COMBOS[idx % COMBOS.length],
      customerName: `Khách hàng thử #${seq}`,
      notes: idx % 3 === 0 ? 'Ít đá, nhận vé tại quầy' : null,
    };
  });
}

function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

async function fetchMailpitJson(baseUrl, path) {
  const response = await fetch(`${baseUrl}/api/v1/${path}`, {
    signal: AbortSignal.timeout(5000),
  });
  if (response.status !== 200) {
    throw new Error(`Mailpit API ${path} returned HTTP ${response.status}`);
  }
  return response.json();
}

async function waitForMailpitMessage(baseUrl, recipientEmail, timeoutMs = 5000) {
  const deadline = performance.now() + timeoutMs;
  const query = new URLSearchParams({ query: `to:${recipientEmail}` });
  while (performance.now() < deadline) {
    const { messages } = await fetchMailpitJson(baseUrl, `search?${query}`);
    if (Array.isArray(messages) && messages.length > 0) {
      return messages;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error(`Timed out waiting for Mailpit message to ${recipientEmail}`);
}

/**
 * Runs a concurrent batch ticket delivery against Mailpit, measuring SMTP and
 * inbox arrival latency while verifying every QR attachment byte-for-byte and via scan decoding.
 */
export async function runMailpitBatchCheck({
  mailer,
  mailpitHttpBase,
  sender = 'notifications@cinema.test',
  count = 20,
  concurrency = 5,
  runTag,
  pollTimeoutMs = 5000,
}) {
  const fixtures = buildBatchTicketFixtures(count, runTag);
  const results = new Array(fixtures.length);
  const batchStart = performance.now();
  let cursor = 0;

  async function worker() {
    while (cursor < fixtures.length) {
      const index = cursor;
      cursor += 1;
      const fixture = fixtures[index];
      const { recipientEmail, ...ticketInput } = fixture;

      const renderStart = performance.now();
      const email = await buildTicketEmail({ ...ticketInput, customerEmail: recipientEmail });
      const renderMs = performance.now() - renderStart;

      const sendStart = performance.now();
      const delivery = await mailer.sendMail({ ...email, from: sender, to: recipientEmail });
      const smtpMs = performance.now() - sendStart;

      const storedMessages = await waitForMailpitMessage(mailpitHttpBase, recipientEmail, pollTimeoutMs);
      const endToEndMs = performance.now() - sendStart;

      const messageId = storedMessages[0].ID;
      const fullMessage = await fetchMailpitJson(mailpitHttpBase, `message/${messageId}`);
      const qrAttachment = email.attachments.find(({ filename }) => filename === 'ticket-qr.png');
      const qrPart = fullMessage.Inline?.find(({ ContentID }) => ContentID === qrAttachment.cid);

      if (!qrPart) {
        throw new Error(`Missing inline QR attachment in Mailpit message ${messageId}`);
      }

      const partResponse = await fetch(`${mailpitHttpBase}/api/v1/message/${messageId}/part/${qrPart.PartID}`, {
        signal: AbortSignal.timeout(5000),
      });
      if (partResponse.status !== 200) {
        throw new Error(`Failed to fetch QR attachment part ${qrPart.PartID}`);
      }

      const receivedQrBuffer = Buffer.from(await partResponse.arrayBuffer());
      const bytesMatch = sha256Hex(receivedQrBuffer) === sha256Hex(qrAttachment.content);
      const decoded = decodeTicketQrPng(receivedQrBuffer);
      const qrPayloadValid =
        decoded.payload.version === 1
        && decoded.payload.bookingCode === fixture.bookingCode
        && decoded.payload.verificationToken === fixture.verificationToken;

      results[index] = {
        bookingCode: fixture.bookingCode,
        recipientEmail,
        mailpitId: messageId,
        smtpMessageId: delivery.messageId,
        duplicateCount: storedMessages.length - 1,
        renderMs,
        smtpMs,
        endToEndMs,
        bytesMatch,
        qrPayloadValid,
        qrDimensions: `${decoded.width}x${decoded.height}`,
      };
    }
  }

  const workerCount = Math.max(1, Math.min(concurrency, fixtures.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  const totalDurationMs = Math.round((performance.now() - batchStart) * 100) / 100;

  return {
    count: fixtures.length,
    concurrency: workerCount,
    totalDurationMs,
    throughputPerSec: Math.round((fixtures.length / (totalDurationMs / 1000)) * 100) / 100,
    allBytesIntact: results.every((r) => r.bytesMatch),
    allQrScansValid: results.every((r) => r.qrPayloadValid),
    totalDuplicates: results.reduce((sum, r) => sum + r.duplicateCount, 0),
    renderLatency: summarizeLatencies(results.map((r) => r.renderMs)),
    smtpLatency: summarizeLatencies(results.map((r) => r.smtpMs)),
    endToEndLatency: summarizeLatencies(results.map((r) => r.endToEndMs)),
    results,
  };
}
