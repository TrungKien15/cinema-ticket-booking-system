import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { generateTicketQr } from './qr.js';

const cinemaLogo = readFileSync(new URL('./cinema-logo.png', import.meta.url));
const timeZone = 'Asia/Ho_Chi_Minh';
const showDate = new Intl.DateTimeFormat('vi-VN', {
  timeZone, day: '2-digit', month: '2-digit', year: 'numeric',
});
const showTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

const label = z.string().trim().min(1);
const ticketDetails = z.object({
  cinemaName: label,
  movieTitle: label,
  showtimeStartsAt: z.iso.datetime({ offset: true }),
  roomName: label,
  seatCodes: z.array(label).min(1),
  combos: z.array(z.object({
    name: label,
    quantity: z.number().int().positive(),
  })).default([]),
  customerName: z.string().trim().nullish(),
  customerEmail: z.string().trim().pipe(z.union([z.literal(''), z.email()])).nullish(),
  notes: z.string().trim().nullish(),
});

const htmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (character) => htmlEntities[character]);
}

/**
 * Builds the HTML, text and inline attachments for Nodemailer.
 * The caller provides the recipient, sender and issued verification token.
 */
export async function buildTicketEmail(ticket) {
  const {
    cinemaName, movieTitle, showtimeStartsAt, roomName, seatCodes, combos,
    customerName, customerEmail, notes,
  } = ticketDetails.parse(ticket);
  const qrImage = await generateTicketQr(ticket);
  const showtime = new Date(showtimeStartsAt);
  const screening = `${showTime.format(showtime)} · ${showDate.format(showtime)}`;
  const bookingCode = ticket.bookingCode.trim();
  const comboSummary = combos.length
    ? combos.map(({ name, quantity }) => `${quantity} × ${name}`).join(', ')
    : 'Không đặt combo';
  const details = [
    ['Suất chiếu', screening],
    ['Phòng chiếu', roomName],
    ['Ghế', seatCodes.join(', ')],
    ['Bắp nước', comboSummary],
    ['Khách hàng', customerName],
    ['Email', customerEmail],
    ['Ghi chú', notes],
  ].filter(([, value]) => value);
  const id = randomUUID();
  const logoCid = `logo.${id}@cinema.ticket`;
  const qrCid = `qr.${id}@cinema.ticket`;
  const instruction = 'Đưa mã QR này cho nhân viên tại cửa soát vé.';

  const detailRows = details.map(([name, value]) => `
    <tr>
      <td valign="top" style="padding:7px 12px 7px 0;color:#475569;font-size:14px;">${name}</td>
      <td valign="top" style="padding:7px 0;color:#0f172a;font-size:15px;font-weight:600;overflow-wrap:anywhere;">
        ${escapeHtml(value).replace(/\r\n?|\n/g, '<br>')}
      </td>
    </tr>`).join('');

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Vé điện tử</title>
  <style>
    @media screen and (max-width: 480px) {
      .outer { padding: 12px 8px !important; }
      .inset { padding-left: 18px !important; padding-right: 18px !important; }
      .movie-title { font-size: 25px !important; }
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
                    <p style="margin:0;color:#c7d2fe;font-size:12px;font-weight:700;letter-spacing:1px;">VÉ ĐIỆN TỬ</p>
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
              <h1 class="movie-title"
                style="margin:0 0 13px;color:#0f172a;font-size:30px;line-height:1.2;overflow-wrap:anywhere;">
                ${escapeHtml(movieTitle)}
              </h1>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${detailRows}</table>
            </td>
          </tr>
          <tr>
            <td align="center" class="inset"
              style="padding:20px 28px 24px;border-top:2px dashed #c7d2fe;background:#f8faff;border-radius:0 0 15px 15px;">
              <img src="cid:${qrCid}" width="208" height="208" alt="Mã QR soát vé"
                style="display:block;width:208px;max-width:100%;height:auto;margin:0 auto;background:#ffffff;">
              <p style="margin:12px 0 2px;color:#475569;font-size:13px;">Mã đặt vé</p>
              <p style="margin:0;color:#312e81;font:700 18px/1.4 Consolas,monospace;overflow-wrap:anywhere;">
                ${escapeHtml(bookingCode)}
              </p>
              <p style="margin:10px 0 0;color:#475569;font-size:14px;">${instruction}</p>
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
    subject: 'Vé điện tử Cinema Booking',
    text: [
      cinemaName,
      movieTitle,
      ...details.map(([name, value]) => `${name}: ${value}`),
      `Mã đặt vé: ${bookingCode}`,
      'Mã QR soát vé có trong tệp ticket-qr.png.',
    ].join('\n'),
    html,
    attachments: [
      { filename: 'cinema-logo.png', content: cinemaLogo, cid: logoCid, contentType: 'image/png' },
      { filename: 'ticket-qr.png', content: qrImage, cid: qrCid, contentType: 'image/png' },
    ],
  };
}
