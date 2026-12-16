import { escapeHtml } from '../templates/escape-html.js';

export function buildVerificationEmail({ fullName, verifyUrl }) {
  const greeting = `Chào ${fullName},`;
  const instruction = 'Xác thực địa chỉ email để kích hoạt tài khoản Cinema Booking.';
  const expiry = 'Liên kết có hiệu lực trong 24 giờ.';
  const ignore = 'Nếu bạn không đăng ký tài khoản, hãy bỏ qua email này.';
  const safeUrl = escapeHtml(verifyUrl);

  return {
    subject: 'Xác thực tài khoản Cinema Booking',
    text: [greeting, instruction, verifyUrl, expiry, ignore].join('\n\n'),
    html: `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Xác thực tài khoản Cinema Booking</title>
</head>
<body style="margin:0;background:#eef2ff;color:#0f172a;font:16px/1.5 Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef2ff;">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <!--[if mso]><table role="presentation" width="520" align="center"><tr><td><![endif]-->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0"
          style="max-width:520px;background:#ffffff;border:1px solid #dbe3fa;border-radius:16px;">
          <tr>
            <td bgcolor="#1e1b4b" style="padding:18px 22px;color:#ffffff;font-size:17px;font-weight:700;
              border-radius:15px 15px 0 0;">Cinema Booking</td>
          </tr>
          <tr>
            <td style="padding:24px 22px;overflow-wrap:anywhere;">
              <h1 style="margin:0 0 16px;font-size:27px;line-height:1.2;">Xác thực tài khoản</h1>
              <p style="margin:0 0 8px;">${escapeHtml(greeting)}</p>
              <p style="margin:0 0 20px;">${instruction}</p>
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td bgcolor="#4338ca" style="border-radius:8px;">
                    <a href="${safeUrl}" style="display:inline-block;border:12px solid #4338ca;color:#ffffff;
                      font-weight:700;text-decoration:none;">Xác thực email</a>
                  </td>
                </tr>
              </table>
              <p style="margin:20px 0 8px;color:#475569;font-size:14px;">${expiry}</p>
              <p style="margin:0;color:#475569;font-size:14px;">${ignore}</p>
            </td>
          </tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`,
  };
}
