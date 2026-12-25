import { Printer, XCircle } from 'lucide-react';
import { previewCancellation } from '@/api/bookingCancelApi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn, formatCurrencyVND, formatDateTimeVN } from '@/lib/utils';
import { BOOKING_STATUSES } from './bookingStatus';

function TicketField({ label, children }) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-sm text-slate-400">{label}</dt>
      <dd className="break-words text-base font-medium text-[#EEF0F5]">{children}</dd>
    </div>
  );
}

export function TicketDetails({ ticket, onCancelRequest }) {
  const status = BOOKING_STATUSES[ticket.status];
  const cancellation = onCancelRequest ? previewCancellation(ticket) : null;
  const canPrint = Boolean(ticket.paidAt && ticket.seats.length && !ticket.showtimeCancelled &&
    (ticket.status === 'confirmed' || ticket.status === 'checked_in'));

  return (
    <section
      aria-labelledby="ticket-movie-title"
      data-ticket-printable={canPrint || undefined}
      className={cn(!canPrint && 'print:hidden')}
    >
      <Card className="overflow-hidden print:break-inside-avoid print:border-slate-400 print:shadow-none print:**:border-slate-300 print:**:text-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-5 sm:px-7">
          <div className="space-y-1">
            <p className="hidden text-sm text-slate-400 print:block">Vé điện tử Cinema Booking</p>
            <h2 id="ticket-movie-title" className="break-words text-xl font-bold tracking-tight text-[#EEF0F5] sm:text-2xl">
              {ticket.movieTitle}
            </h2>
          </div>
          <Badge variant={status.variant} className="print:border-slate-400 print:bg-white print:text-black">
            {status.label}
          </Badge>
        </div>

        <dl className="grid gap-x-6 gap-y-5 p-5 sm:grid-cols-2 sm:p-7 print:grid-cols-2">
          <TicketField label="Mã đặt chỗ">
            <span className="font-mono text-lg font-bold text-rose-400 print:text-black">{ticket.bookingCode}</span>
          </TicketField>
          <TicketField label="Suất chiếu">
            {formatDateTimeVN(ticket.startsAt)} · {ticket.format}
          </TicketField>
          <TicketField label="Rạp">
            {ticket.cinemaName}
            <span className="block text-sm font-normal text-slate-400">{ticket.cinemaAddress}</span>
          </TicketField>
          <TicketField label="Phòng chiếu">{ticket.roomName}</TicketField>
          <TicketField label="Ghế">{ticket.seats.join(', ') || 'Chưa có ghế'}</TicketField>
          <TicketField label="Tổng tiền">{formatCurrencyVND(ticket.totalAmountVnd)}</TicketField>
          <TicketField label="Thanh toán">
            {ticket.paidAt ? 'Đã thanh toán' : 'Chưa ghi nhận thanh toán'}
          </TicketField>
        </dl>

        {(ticket.showtimeCancelled || canPrint || cancellation) && (
          <div className="flex flex-wrap items-center gap-3 border-t border-white/[0.08] px-5 py-4 sm:px-7 print:hidden">
            {ticket.showtimeCancelled && (
              <p className="w-full text-sm font-medium text-rose-300">Suất chiếu đã hủy.</p>
            )}
            {canPrint && (
              <Button variant="outline" className="h-11 w-full sm:w-auto" onClick={() => window.print()}>
                <Printer className="size-4" aria-hidden="true" />
                In vé
              </Button>
            )}
            {cancellation?.eligible && (
              <Button variant="outline" className="h-11 w-full text-rose-300 sm:w-auto" onClick={onCancelRequest}>
                <XCircle className="size-4" aria-hidden="true" />
                Hủy vé
              </Button>
            )}
            {cancellation && !cancellation.eligible && (
              <p className="text-sm text-slate-400">Đã quá hạn hủy vé (tối thiểu 2 giờ trước giờ chiếu).</p>
            )}
          </div>
        )}
      </Card>
    </section>
  );
}
