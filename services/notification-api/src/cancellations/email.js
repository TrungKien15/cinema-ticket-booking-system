import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { escapeHtml } from '../templates/escape-html.js';

const cinemaLogo = readFileSync(new URL('../tickets/cinema-logo.png', import.meta.url));
const timeZone = 'Asia/Ho_Chi_Minh';
const vnDate = new Intl.DateTimeFormat('vi-VN', {
  timeZone, day: '2-digit', month: '2-digit', year: 'numeric',
});
const vnTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const vnCurrency = new Intl.NumberFormat('vi-VN', {
  style: 'currency', currency: 'VND',
});

function formatVnDateTime(isoString) {
  const date = new Date(isoString);
  return `${vnTime.format(date)} · ${vnDate.format(date)}`;
}

/**
 * Builds the HTML, plain-text, and inline logo attachment for a ticket cancellation
 * and refund confirmation email.
 */
export function buildCancellationEmail({
  bookingCode,
  cinemaName,
  movieTitle,
  roomName,
  showtimeStartsAt,
  seatCodes,
  totalAmountVnd,
  refundAmountVnd,
  refundPercentage,
  cancelledAt,
  customerName,
  customerEmail,
  reason,
}) {
  const screening = formatVnDateTime(showtimeStartsAt);
  const cancelledTime = formatVnDateTime(cancelledAt);
  const formattedTotal = vnCurrency.format(totalAmountVnd);
  const formattedRefund = vnCurrency.format(refundAmountVnd);
  const safeBookingCode = bookingCode.trim();

  const ticketDetails = [
    ['Mã đặt vé', safeBookingCode],
    ['Suất chiếu', screening],
    ['Phòng chiếu', roomName],
    ['Ghế đã hủy', seatCodes.join(', ')],
    ['Thời gian hủy', cancelledTime],
    ['Khách hàng', customerName],
    ['Email', customerEmail],
    ['Lý do hủy', reason],
  ].filter(([, value]) => value);

  const refundDetails = [
    ['Tổng tiền đơn hàng', formattedTotal],
    ['Tỉ lệ hoàn tiền', `${refundPercentage}%`],
    ['Trạng thái', refundAmountVnd > 0 ? 'Đã xác nhận hoàn tiền' : 'Đã hủy vé (không hoàn tiền)'],
  ];

  const id = randomUUID();
  const logoCid = `logo.${id}@cinema.ticket`;
  const refundNote = refundAmountVnd > 0
    ? 'Khoản tiền hoàn đã được xác nhận và sẽ được chuyển về phương thức thanh toán ban đầu của bạn.'
    : 'Đơn đặt vé đã được hủy theo chính sách hiện hành.';

  const renderRows = (rows) => rows.map(([name, value]) => `
    <tr>
      <td valign="top" style="padding:7px 12px 7px 0;color:#475569;font-size:14px;white-space:nowrap;">${name}</td>
      <td valign="top" style="padding:7px 0;color:#0f172a;font-size:15px;font-weight:600;overflow-wrap:anywhere;">
        ${escapeHtml(value).replace(/\r\n?|\n/g, '<br>')}
      </td>
    </tr>`).join('');

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Xác nhận hủy vé &amp; hoàn tiền</title>
  <style>
    @media screen and (max-width: 480px) {
      .outer { padding: 12px 8px !important; }
      .inset { padding-left: 18px !important; padding-right: 18px !important; }
      .movie-title { font-size: 24px !important; }
      .refund-amount { font-size: 24px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:#eef2ff;color:#0f172a;font:16px/1.5 Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2ff;">
    <tr>
      <td align="center" class="outer" style="padding:28px 12px;">
        <!--[if mso]><table role="presentation" width="560" align="center"><tr><td><![endif]-->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
          style="max-width:560px;background:#ffffff;border:1px solid #dbe3fa;border-radius:16px;">
          <tr>
            <td class="inset" bgcolor="#1e1b4b"
              style="padding:20px 28px;background:#1e1b4b;color:#ffffff;border-radius:15px 15px 0 0;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td valign="middle" style="padding-right:12px;">
                    <img src="cid:${logoCid}" width="44" height="44" alt="Logo Cinema Booking"
                      style="display:block;border:0;">
                  </td>
                  <td valign="middle">
                    <p style="margin:0;color:#fca5a5;font-size:12px;font-weight:700;letter-spacing:1px;">
                      XÁC NHẬN HỦY VÉ &amp; HOÀN TIỀN
                    </p>
                    <p style="margin:1px 0 0;font-size:17px;font-weight:700;overflow-wrap:anywhere;">
                      ${escapeHtml(cinemaName)}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="inset" style="padding:24px 28px 20px;">
              <p style="margin:0 0 8px;color:#475569;font-size:14px;">
                Yêu cầu hủy vé của bạn đã được xử lý thành công. Vé điện tử và mã QR cũ không còn hiệu lực.
              </p>
              <h1 class="movie-title"
                style="margin:0 0 14px;color:#0f172a;font-size:28px;line-height:1.2;overflow-wrap:anywhere;">
                ${escapeHtml(movieTitle)}
              </h1>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${renderRows(ticketDetails)}</table>
            </td>
          </tr>
          <tr>
            <td class="inset"
              style="padding:20px 28px 24px;border-top:2px dashed #c7d2fe;background:#f0fdf4;border-radius:0 0 15px 15px;">
              <p style="margin:0 0 4px;color:#166534;font-size:12px;font-weight:700;letter-spacing:0.8px;">
                THÔNG TIN HOÀN TIỀN
              </p>
              <p class="refund-amount" style="margin:0 0 12px;color:#15803d;font-size:28px;font-weight:700;line-height:1.2;">
                ${escapeHtml(formattedRefund)}
              </p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${renderRows(refundDetails)}</table>
              <p style="margin:12px 0 0;color:#475569;font-size:14px;">${refundNote}</p>
            </td>
          </tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    subject: 'Xác nhận hủy vé & hoàn tiền Cinema Booking',
    text: [
      'XÁC NHẬN HỦY VÉ & HOÀN TIỀN',
      cinemaName,
      movieTitle,
      ...ticketDetails.map(([name, value]) => `${name}: ${value}`),
      `Số tiền hoàn: ${formattedRefund}`,
      ...refundDetails.map(([name, value]) => `${name}: ${value}`),
      refundNote,
    ].join('\n'),
    html,
    attachments: [
      { filename: 'cinema-logo.png', content: cinemaLogo, cid: logoCid, contentType: 'image/png' },
    ],
  };
}
