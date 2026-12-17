import { useState } from 'react';
import {
  CalendarClock,
  Check,
  Copy,
  CreditCard,
  Film,
  MapPin,
  Popcorn,
  Ticket,
  User,
} from 'lucide-react';
import { Badge } from '../../../components/ui/badge.jsx';
import { Button } from '../../../components/ui/button.jsx';
import { Card } from '../../../components/ui/card.jsx';
import { formatCurrencyVND, formatDateTimeVN } from '../../../lib/utils.js';
import '../ticket-print.css';
import { QRCodeDisplay } from './QRCodeDisplay.jsx';
import {
  PAYMENT_METHOD_LABELS,
  TICKET_STATUS_LABELS,
  TICKET_STATUS_VARIANTS,
} from './ticketQrUtils.js';

export function TicketCard({ ticket }) {
  const [copied, setCopied] = useState(false);

  const statusLabel = TICKET_STATUS_LABELS[ticket.status] || ticket.status || 'Đã xác nhận';
  const statusVariant = TICKET_STATUS_VARIANTS[ticket.status] || 'default';
  const paymentMethodLabel =
    PAYMENT_METHOD_LABELS[ticket.paymentMethod] || ticket.paymentMethod || null;
  const seatSummary =
    ticket.seats.length > 0 ? ticket.seats.map((seat) => seat.label).join(', ') : 'Đang cập nhật';

  async function handleCopyCode() {
    if (!ticket.bookingCode || typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      return;
    }

    try {
      await navigator.clipboard.writeText(ticket.bookingCode);
      setCopied(true);
      globalThis.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard write can be blocked in non-HTTPS or restricted browser tabs; fail silently
    }
  }

  return (
    <Card
      data-ticket-printable="true"
      className="relative overflow-hidden border-slate-200 bg-white shadow-sm print:break-inside-avoid print:border-slate-300 print:shadow-none"
    >
      <div className="flex flex-col md:flex-row">
        {/* Left pane: Movie & booking details */}
        <div className="flex-1 space-y-5 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                {ticket.format ? <Badge variant="secondary">{ticket.format}</Badge> : null}
                <Badge variant={statusVariant}>{statusLabel}</Badge>
              </div>
              {ticket.movieTitle ? (
                <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
                  <Film className="h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
                  <span>{ticket.movieTitle}</span>
                </h2>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div>
                <p className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                  Mã đặt chỗ
                </p>
                <strong className="mt-0.5 block font-mono text-lg font-bold tracking-wider text-slate-900">
                  {ticket.bookingCode}
                </strong>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopyCode}
                aria-label={copied ? 'Đã sao chép mã đặt chỗ' : 'Sao chép mã đặt chỗ'}
                className="h-8 shrink-0 bg-white px-2.5 text-xs text-slate-700 hover:bg-slate-100 hover:text-slate-900 print:hidden"
              >
                {copied ? (
                  <>
                    <Check className="mr-1 h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    Đã sao chép
                  </>
                ) : (
                  <>
                    <Copy className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    Sao chép
                  </>
                )}
              </Button>
            </div>
          </div>

          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {ticket.cinemaName ? (
              <div className="space-y-0.5">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  Rạp & Phòng chiếu
                </dt>
                <dd className="font-semibold text-slate-900">
                  {ticket.cinemaName}
                  {ticket.roomName ? ` — ${ticket.roomName}` : ''}
                </dd>
                {ticket.cinemaAddress ? (
                  <p className="text-xs text-slate-600">{ticket.cinemaAddress}</p>
                ) : null}
              </div>
            ) : null}

            {ticket.startsAt ? (
              <div className="space-y-0.5">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  Suất chiếu
                </dt>
                <dd className="font-semibold text-slate-900">
                  {formatDateTimeVN(ticket.startsAt)}
                </dd>
              </div>
            ) : null}

            <div className="space-y-1 sm:col-span-2">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                Ghế đã đặt
              </dt>
              <dd className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900">
                {ticket.seats.length > 0 ? (
                  ticket.seats.map((seat) => (
                    <Badge
                      key={seat.key}
                      variant="outline"
                      className="border-slate-300 bg-slate-50 font-mono text-slate-900"
                    >
                      {seat.label}
                    </Badge>
                  ))
                ) : (
                  <span>{seatSummary}</span>
                )}
              </dd>
            </div>
          </dl>

          {ticket.combos.length > 0 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-sm">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                <Popcorn className="h-3.5 w-3.5" aria-hidden="true" />
                Bắp nước đi kèm
              </p>
              <ul className="space-y-1">
                {ticket.combos.map((combo) => (
                  <li key={combo.key} className="flex items-center justify-between text-slate-800">
                    <span>
                      {combo.name} × {combo.quantity}
                    </span>
                    {combo.subtotalVnd !== null ? (
                      <span className="font-medium">{formatCurrencyVND(combo.subtotalVnd)}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {ticket.customerInfo ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700">
              <p className="mb-1.5 flex items-center gap-1.5 font-semibold tracking-wide text-slate-600 uppercase">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                Thông tin người nhận vé
              </p>
              <div className="grid gap-1 sm:grid-cols-3">
                {ticket.customerInfo.fullName ? (
                  <p>
                    <span className="text-slate-500">Họ tên: </span>
                    <span className="font-medium text-slate-900">{ticket.customerInfo.fullName}</span>
                  </p>
                ) : null}
                {ticket.customerInfo.email ? (
                  <p className="truncate">
                    <span className="text-slate-500">Email: </span>
                    <span className="font-medium text-slate-900">{ticket.customerInfo.email}</span>
                  </p>
                ) : null}
                {ticket.customerInfo.phoneNumber ? (
                  <p>
                    <span className="text-slate-500">SĐT: </span>
                    <span className="font-medium text-slate-900">
                      {ticket.customerInfo.phoneNumber}
                    </span>
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm">
            <div className="space-y-0.5 text-xs text-slate-600">
              {paymentMethodLabel || ticket.transactionCode ? (
                <p className="flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>
                    {paymentMethodLabel || 'Thanh toán'}
                    {ticket.transactionCode ? ` • GD: ${ticket.transactionCode}` : ''}
                  </span>
                </p>
              ) : null}
              {ticket.paidAt ? <p>Thanh toán lúc: {formatDateTimeVN(ticket.paidAt)}</p> : null}
            </div>

            <div className="text-right">
              <span className="block text-xs text-slate-500">Tổng thanh toán</span>
              <span className="text-lg font-bold text-rose-700">
                {formatCurrencyVND(ticket.grandTotal)}
              </span>
            </div>
          </div>
        </div>

        {/* Right pane: Perforated QR code stub */}
        <div className="relative flex w-full shrink-0 flex-col justify-center border-t border-dashed border-slate-300 bg-slate-50/70 p-6 md:w-72 md:border-t-0 md:border-l">
          <div
            aria-hidden="true"
            className="absolute -top-3 -left-3 hidden h-6 w-6 rounded-full border border-slate-200 bg-slate-50 md:block print:hidden"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-3 -left-3 hidden h-6 w-6 rounded-full border border-slate-200 bg-slate-50 md:block print:hidden"
          />
          <QRCodeDisplay ticket={ticket} />
        </div>
      </div>
    </Card>
  );
}
