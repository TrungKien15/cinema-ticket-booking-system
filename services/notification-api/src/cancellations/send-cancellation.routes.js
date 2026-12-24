import { Router } from 'express';
import { sendCancellationSchema } from '@cinema/shared';
import { env } from '../config/env.js';
import { mailer } from '../config/mailer.js';
import { requireInternalApiKey } from '../middleware/internal-auth.js';
import { buildCancellationEmail } from './email.js';

export const cancellationRoutes = Router();

cancellationRoutes.post('/send-cancellation', requireInternalApiKey, async (req, res) => {
  const parsed = sendCancellationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_CANCELLATION', message: 'Dữ liệu hủy vé không hợp lệ' },
    });
  }

  const { recipientEmail, bookingId, ...details } = parsed.data;
  const message = buildCancellationEmail({ ...details, customerEmail: recipientEmail });
  try {
    const { messageId } = await mailer.sendMail({ ...message, from: env.SMTP_FROM, to: recipientEmail });
    return res.json({ success: true, data: { messageId } });
  } catch (err) {
    req.log.warn({ bookingId, error: err?.message, code: err?.code }, 'Mail delivery failed for ticket cancellation email');
    return res.status(502).json({
      success: false,
      error: { code: 'CANCELLATION_SEND_FAILED', message: 'Không gửi được email xác nhận hủy vé' },
    });
  }
});
