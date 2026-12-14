import QRCode from 'qrcode';
import { ticketQrSchema } from '@cinema/shared';

/**
 * Renders the booking code and its issued verification token as a PNG.
 * Pass the returned Buffer as the content of an inline email attachment.
 * @param {{ bookingCode: string, verificationToken: string }} ticket
 * @returns {Promise<Buffer>}
 */
export async function generateTicketQr(ticket) {
  const { bookingCode, verificationToken } = ticketQrSchema.parse(ticket);
  const payload = JSON.stringify({ version: 1, bookingCode, verificationToken });

  return QRCode.toBuffer(payload, {
    type: 'png',
    scale: 8,
    errorCorrectionLevel: 'M',
  });
}
