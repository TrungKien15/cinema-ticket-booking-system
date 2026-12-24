import nodemailer from 'nodemailer';
import { env } from './env.js';

function createMailtrapSandboxTransport({ apiToken, sandboxId }) {
  const endpoint = `https://sandbox.api.mailtrap.io/api/send/${encodeURIComponent(sandboxId)}`;

  return {
    async sendMail(message) {
      const recipients = (Array.isArray(message.to) ? message.to : [message.to])
        .filter(Boolean)
        .map((email) => ({ email: String(email).trim() }));

      const attachments = Array.isArray(message.attachments) && message.attachments.length > 0
        ? message.attachments.map((att) => ({
            content: Buffer.isBuffer(att.content)
              ? att.content.toString('base64')
              : Buffer.from(att.content).toString('base64'),
            filename: att.filename,
            type: att.contentType || 'application/octet-stream',
            ...(att.cid
              ? { disposition: 'inline', content_id: att.cid }
              : { disposition: 'attachment' }),
          }))
        : undefined;

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: { email: message.from, name: 'Cinema Booking' },
          to: recipients,
          subject: message.subject,
          text: message.text,
          html: message.html,
          ...(attachments ? { attachments } : {}),
        }),
        signal: AbortSignal.timeout(10_000),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.success === false) {
        const detail = Array.isArray(payload?.errors) ? payload.errors.join(', ') : `HTTP ${response.status}`;
        const err = new Error(`Mailtrap Sandbox API failed: ${detail}`);
        err.statusCode = response.status;
        throw err;
      }

      const firstId = Array.isArray(payload?.message_ids) ? payload.message_ids[0] : null;
      return {
        messageId: firstId ? `<${firstId}@sandbox.mailtrap.io>` : `<mailtrap-${Date.now()}>`,
        accepted: recipients.map((r) => r.email),
        rejected: [],
      };
    },
  };
}

export const mailer =
  env.MAILTRAP_API_TOKEN && env.MAILTRAP_SANDBOX_ID
    ? createMailtrapSandboxTransport({
        apiToken: env.MAILTRAP_API_TOKEN,
        sandboxId: env.MAILTRAP_SANDBOX_ID,
      })
    : nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        ...(env.SMTP_USER && {
          auth: {
            user: env.SMTP_USER,
            pass: env.SMTP_PASS,
          },
        }),
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 30_000,
      });
