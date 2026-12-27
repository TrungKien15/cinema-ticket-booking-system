import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useOutletContext, useSearchParams } from 'react-router';
import { QrCode, XCircle } from 'lucide-react';
import { cancelMyBooking, previewCancellation } from '@/api/bookingCancelApi';
import { readMyBookings } from '@/api/myBookingsApi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { BOOKING_STATUSES } from '@/features/booking/bookingStatus';
import { CancelBookingDialog, CancellationNotice } from '@/features/booking/CancelBookingDialog';
import { formatCurrencyVND, formatDateTimeVN } from '@/lib/utils';

function BookingItem({ booking, onCancelRequest }) {
  const status = BOOKING_STATUSES[booking.status];
  const showTicket = booking.status === 'confirmed' && !booking.showtimeCancelled;
  const cancellable = previewCancellation(booking)?.eligible;

  return (
    <li>
      <Card className="flex gap-4 p-4 sm:gap-5 sm:p-5">
        {booking.posterUrl && (
          <img src={booking.posterUrl} alt={`Poster phim ${booking.movieTitle}`} loading="lazy"
            className="h-28 w-[4.75rem] shrink-0 rounded-lg object-cover sm:h-36 sm:w-24" />
        )}
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="min-w-0 break-words text-lg font-semibold">
              <Link to={`/movies/${booking.movieId}`} className="hover:underline">{booking.movieTitle}</Link>
            </h2>
            <Badge variant={status.variant}>{status.label}</Badge>
          </div>
          <dl className="grid gap-x-6 gap-y-1.5 text-sm text-slate-300 sm:grid-cols-2">
            <div><dt className="inline text-slate-400">Mã đặt chỗ: </dt><dd className="inline font-mono font-semibold text-rose-400">{booking.bookingCode}</dd></div>
            <div><dt className="inline text-slate-400">Suất chiếu: </dt><dd className="inline">{formatDateTimeVN(booking.startsAt)} · {booking.format}</dd></div>
            <div><dt className="inline text-slate-400">Rạp: </dt><dd className="inline">{booking.cinemaName} · {booking.roomName}</dd></div>
            <div><dt className="inline text-slate-400">Ghế: </dt><dd className="inline">{booking.seats.join(', ') || 'Chưa có ghế'}</dd></div>
            <div><dt className="inline text-slate-400">Tổng tiền: </dt><dd className="inline">{formatCurrencyVND(booking.totalAmountVnd)}</dd></div>
            <div><dt className="inline text-slate-400">Ngày đặt: </dt><dd className="inline">{formatDateTimeVN(booking.createdAt)}</dd></div>
          </dl>
          {booking.showtimeCancelled && <p className="text-sm font-medium text-rose-300">Suất chiếu đã hủy.</p>}
          {(showTicket || cancellable) && (
            <div className="flex flex-wrap gap-2">
              {showTicket && (
                <Link to={`/booking/confirmation/${encodeURIComponent(booking.bookingCode)}`} aria-label={`Xem vé ${booking.bookingCode}`}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-rose-600 px-4 text-sm font-medium text-white transition-colors hover:bg-rose-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500">
                  <QrCode className="size-4" aria-hidden="true" />Xem vé
                </Link>
              )}
              {cancellable && (
                <Button variant="outline" className="text-rose-300" aria-label={`Hủy vé ${booking.bookingCode}`} onClick={onCancelRequest}>
                  <XCircle className="size-4" aria-hidden="true" />Hủy vé
                </Button>
              )}
            </div>
          )}
        </div>
      </Card>
    </li>
  );
}

export function BookingHistoryPage() {
  const { accessToken, userId } = useOutletContext();
  const client = useQueryClient();
  const [search, setSearch] = useSearchParams();
  const [cancelling, setCancelling] = useState(null);
  const [cancellation, setCancellation] = useState(null);
  const status = Object.hasOwn(BOOKING_STATUSES, search.get('status') ?? '') ? search.get('status') : 'all';
  const requestedPage = Number(search.get('page'));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const history = useQuery({
    queryKey: ['my-bookings', userId, { page, status }],
    queryFn: ({ signal }) => readMyBookings({ page, status }, accessToken, signal),
    gcTime: 0, staleTime: 0, retry: false,
  });
  const { items = [], meta } = history.data ?? {};
  const totalPages = Math.max(1, meta?.totalPages ?? 1);

  useEffect(() => {
    // Cancelling the last booking of a filtered page can leave the URL past the end.
    if (meta && page > totalPages) setSearch({ status, page: String(totalPages) }, { replace: true });
  }, [meta, page, totalPages, status, setSearch]);

  async function cancelBooking({ reason }) {
    const result = await cancelMyBooking(cancelling.id, { reason }, accessToken);
    setCancellation(result);
    setCancelling(null);
    // The seats are on sale again, so drop any seat map cached for the booking page.
    client.removeQueries({ queryKey: ['showtime-seats'] });
    await client.invalidateQueries({ queryKey: ['my-bookings'] });
  }

  return (
    <section aria-label="Lịch sử đặt vé" className="space-y-5">
      <div className="w-full sm:w-56">
        <label htmlFor="booking-status" className="mb-1 block text-sm font-medium">Trạng thái</label>
        <Select id="booking-status" value={status}
          onChange={(event) => { setCancellation(null); setSearch({ status: event.target.value, page: '1' }); }}>
          <option value="all">Tất cả</option>
          {Object.entries(BOOKING_STATUSES).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
        </Select>
      </div>

      {cancellation && <CancellationNotice result={cancellation} />}

      {history.isPending && <p role="status" className="py-8 text-center text-slate-400">Đang tải lịch sử đặt vé…</p>}
      {history.isError && (
        <div className="space-y-3 py-8 text-center">
          <p role="alert" className="text-rose-300">Chưa thể tải lịch sử đặt vé.</p>
          <Button variant="outline" onClick={() => history.refetch()}>Thử lại</Button>
        </div>
      )}
      {history.isSuccess && items.length === 0 && (
        <Card className="space-y-3 p-8 text-center">
          <p className="text-slate-300">{status === 'all' ? 'Bạn chưa đặt vé nào.' : 'Không có vé nào ở trạng thái này.'}</p>
          {status === 'all' && <Link to="/movies" className="text-sm font-semibold text-rose-400 underline-offset-4 hover:underline">Xem phim đang chiếu</Link>}
        </Card>
      )}
      {history.isSuccess && items.length > 0 && (
        <>
          <ul className="space-y-4">
            {items.map((booking) => (
              <BookingItem key={booking.id} booking={booking}
                onCancelRequest={() => { setCancellation(null); setCancelling(booking); }} />
            ))}
          </ul>
          <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400">
            <p aria-live="polite">{meta.total} đơn · Trang {meta.page}/{totalPages}</p>
            <div className="flex gap-2">
              <Button variant="outline" disabled={page <= 1} onClick={() => setSearch({ status, page: String(page - 1) })}>Trang trước</Button>
              <Button variant="outline" disabled={page >= totalPages} onClick={() => setSearch({ status, page: String(page + 1) })}>Trang sau</Button>
            </div>
          </nav>
        </>
      )}

      {cancelling && <CancelBookingDialog ticket={cancelling} onCancel={cancelBooking} onClose={() => setCancelling(null)} />}
    </section>
  );
}
