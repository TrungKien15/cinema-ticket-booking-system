import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { sendTicketSchema } from '@cinema/shared';
import { env } from '../config/env.js';
import { mailer } from '../config/mailer.js';
import { buildTicketEmail } from './email.js';

const hash = (value) => createHash('sha256').update(value).digest();
const expectedKey = hash(env.INTERNAL_API_KEY);

export const ticketRoutes = Router();

ticketRoutes.post('/send-ticket', async (req, res) => {
  const key = req.get('x-internal-api-key');
  if (!key || !timingSafeEqual(hash(key), expectedKey)) {
    return res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Khóa API nội bộ không hợp lệ' },
    });
  }

  const parsed = sendTicketSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_TICKET', message: 'Dữ liệu vé không hợp lệ' },
    });
  }

  const { recipientEmail, bookingId, ...ticket } = parsed.data;
  const message = await buildTicketEmail({ ...ticket, customerEmail: recipientEmail });
  try {
    const { messageId } = await mailer.sendMail({ ...message, from: env.SMTP_FROM, to: recipientEmail });
    return res.json({ success: true, data: { messageId } });
  } catch {
    req.log.warn({ bookingId }, 'SMTP delivery failed for ticket email');
    return res.status(502).json({
      success: false,
      error: { code: 'TICKET_SEND_FAILED', message: 'Không gửi được email vé' },
    });
  }
});
