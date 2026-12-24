import { Router } from 'express';
import { buildEmailVerificationUrl, sendVerificationEmailSchema } from '@cinema/shared';
import { env } from '../config/env.js';
import { mailer } from '../config/mailer.js';
import { requireInternalApiKey } from '../middleware/internal-auth.js';
import { buildVerificationEmail } from './email.js';

export const verificationRoutes = Router();

function isVerificationLinkAllowed(verifyUrl) {
  const url = new URL(verifyUrl);
  const token = url.searchParams.get('token');
  return token?.length === 64 && /^[a-f0-9]+$/.test(token)
    && url.href === buildEmailVerificationUrl(env.CLIENT_URL, token);
}

verificationRoutes.post('/verify-email', requireInternalApiKey, async (req, res) => {
  const parsed = sendVerificationEmailSchema.safeParse(req.body);
  if (!parsed.success || !isVerificationLinkAllowed(parsed.data.verifyUrl)) {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_VERIFICATION_EMAIL', message: 'Dữ liệu email xác thực không hợp lệ' },
    });
  }

  const { email, fullName, verifyUrl } = parsed.data;
  const message = buildVerificationEmail({ fullName, verifyUrl });
  try {
    const { messageId } = await mailer.sendMail({ ...message, from: env.SMTP_FROM, to: email });
    return res.json({ success: true, data: { messageId } });
  } catch (err) {
    req.log.warn({ error: err?.message, code: err?.code }, 'Mail delivery failed for account verification email');
    return res.status(502).json({
      success: false,
      error: { code: 'VERIFICATION_EMAIL_SEND_FAILED', message: 'Không gửi được email xác thực' },
    });
  }
});
