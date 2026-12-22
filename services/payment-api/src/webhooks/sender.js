import { createHmac } from 'node:crypto';

// The caller supplies the exact bytes to sign, including any agreed timestamp envelope.
export function signWebhookMessage(message, secret) {
  return createHmac('sha256', secret).update(message).digest();
}

// The URL comes from trusted service configuration. The caller owns the delivery policy.
export async function postWebhook(url, { body, headers, timeoutMs = 15_000 }) {
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
  });

  // Only the status is used. Discard the body without waiting for the receiver to finish sending it.
  await response.body?.cancel().catch(() => {});
  return response.status;
}
