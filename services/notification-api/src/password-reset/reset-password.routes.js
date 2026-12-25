import { Router } from 'express';
import { buildPasswordResetUrl, sendPasswordResetEmailSchema } from '@cinema/shared';
import { env } from '../config/env.js';
import { mailer } from '../config/mailer.js';
import { requireInternalApiKey } from '../middleware/internal-auth.js';
import { buildPasswordResetEmail } from './email.js';

export const passwordResetRoutes = Router();

function isResetLinkAllowed(resetUrl) {
  const url = new URL(resetUrl);
  const token = url.searchParams.get('token');
  return token?.length === 64 && /^[a-f0-9]+$/.test(token)
    && url.href === buildPasswordResetUrl(env.CLIENT_URL, token);
}

passwordResetRoutes.post('/reset-password', requireInternalApiKey, async (req, res) => {
  const parsed = sendPasswordResetEmailSchema.safeParse(req.body);
  if (!parsed.success || !isResetLinkAllowed(parsed.data.resetUrl)) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_PASSWORD_RESET_EMAIL',
        message: 'Dữ liệu email đặt lại mật khẩu không hợp lệ',
      },
    });
  }

  const { email, fullName, resetUrl } = parsed.data;
  const message = buildPasswordResetEmail({ fullName, resetUrl });
  try {
    const { messageId } = await mailer.sendMail({ ...message, from: env.SMTP_FROM, to: email });
    return res.json({ success: true, data: { messageId } });
  } catch (err) {
    req.log.warn({ error: err?.message, code: err?.code }, 'Mail delivery failed for password reset email');
    return res.status(502).json({
      success: false,
      error: {
        code: 'PASSWORD_RESET_EMAIL_SEND_FAILED',
        message: 'Không gửi được email đặt lại mật khẩu',
      },
    });
  }
});
