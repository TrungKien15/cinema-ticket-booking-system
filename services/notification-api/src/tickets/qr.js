import QRCode from 'qrcode';
import { z } from 'zod';

const ticketQrSchema = z.object({
  bookingCode: z.string().trim().min(1).max(20),
  verificationToken: z.string().min(1).refine((token) => token.trim() === token, {
    message: 'Ticket verification token must not have surrounding whitespace',
  }),
});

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
