import { staffCheckInSchema } from './checkInSchemas';

/**
 * Read what a scanner saw on a ticket. E-ticket QR codes hold
 * {"version":1,"bookingCode","verificationToken"}; a bare booking code
 * (from a printed label or another scanner app) is accepted too.
 * Returns the check-in request, or null when the text is not a ticket.
 */
export function parseTicketQr(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return null;

  let candidate = { bookingCode: raw };
  if (raw.startsWith('{')) {
    try {
      const data = JSON.parse(raw);
      if (data?.version !== 1) return null;
      candidate = { bookingCode: data.bookingCode, verificationToken: data.verificationToken };
    } catch {
      return null;
    }
  }

  const parsed = staffCheckInSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}
