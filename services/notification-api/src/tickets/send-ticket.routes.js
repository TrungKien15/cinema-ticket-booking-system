import { Router } from 'express';
import { sendTicketSchema } from '@cinema/shared';
import { env } from '../config/env.js';
import { mailer } from '../config/mailer.js';
import { requireInternalApiKey } from '../middleware/internal-auth.js';
import { buildTicketEmail } from './email.js';

export const ticketRoutes = Router();

ticketRoutes.post('/send-ticket', requireInternalApiKey, async (req, res) => {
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
