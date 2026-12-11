import { once } from 'node:events';
import { createServer } from 'node:http';
import { describe, expect, it } from 'vitest';
import { postWebhook, signWebhookMessage } from '../src/webhooks/sender.js';

const secret = 'payment-webhook-test-secret';
const body = Buffer.from('{"eventId":"evt-test-1", "note":"Đã thanh toán"}\n');

async function withReceiver(receive, run) {
  const server = createServer(receive);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await run(`http://127.0.0.1:${server.address().port}/webhook`);
  } finally {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  }
}

describe('signWebhookMessage', () => {
  it('computes the HMAC-SHA256 digest for a known test vector', () => {
    const digest = signWebhookMessage(Buffer.from('Hi There'), Buffer.alloc(20, 0x0b));

    expect(digest.toString('hex')).toBe('b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7');
  });

  it('signs the exact bytes, including whitespace and a caller-supplied timestamp', () => {
    const prefix = Buffer.from('1796983200.');
    const signed = signWebhookMessage(Buffer.concat([prefix, body]), secret);

    expect(signed).not.toEqual(signWebhookMessage(Buffer.concat([prefix, body.subarray(0, -1)]), secret));
    expect(signed).not.toEqual(signWebhookMessage(Buffer.concat([Buffer.from('1796983201.'), body]), secret));
  });
});

describe('postWebhook with a local receiver', () => {
  it('preserves the supplied bytes and event ID across two sends', async () => {
    const received = [];
    await withReceiver(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      received.push({ method: req.method, signature: req.headers['x-test-signature'], body: Buffer.concat(chunks) });
      res.writeHead(received.length === 1 ? 503 : 204).end();
    }, async (url) => {
      const signature = signWebhookMessage(body, secret).toString('hex');
      const headers = { 'Content-Type': 'application/json', 'X-Test-Signature': signature };

      expect(await postWebhook(url, { body, headers })).toBe(503);
      expect(await postWebhook(url, { body, headers })).toBe(204);

      expect(received).toEqual([
        { method: 'POST', signature, body },
        { method: 'POST', signature, body },
      ]);
      expect(received.map((delivery) => JSON.parse(delivery.body).eventId)).toEqual(['evt-test-1', 'evt-test-1']);
    });
  });

  it.each([200, 400, 429, 500])('returns HTTP %i to the caller', async (status) => {
    await withReceiver((_req, res) => res.writeHead(status).end('receiver response'), async (url) => {
      expect(await postWebhook(url, { body })).toBe(status);
    });
  });

  it('rejects when the receiver drops the connection', async () => {
    await withReceiver((req) => req.socket.destroy(), async (url) => {
      await expect(postWebhook(url, { body })).rejects.toBeInstanceOf(Error);
    });
  });

  it('aborts a delivery when the receiver does not respond', async () => {
    await withReceiver(() => {}, async (url) => {
      await expect(postWebhook(url, { body, timeoutMs: 100 })).rejects.toHaveProperty('name', 'TimeoutError');
    });
  });

  it('does not forward a delivery to an HTTP redirect', async () => {
    const paths = [];
    await withReceiver((req, res) => {
      paths.push(req.url);
      res.writeHead(307, { Location: '/other-receiver' }).end();
    }, async (url) => {
      await expect(postWebhook(url, { body })).rejects.toBeInstanceOf(Error);
      expect(paths).toEqual(['/webhook']);
    });
  });
});
