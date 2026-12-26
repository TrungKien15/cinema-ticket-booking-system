import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useOutletContext, useSearchParams } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/DataTable';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { BOOKING_STATUSES } from '@/features/booking/bookingStatus';
import { formatCurrencyVND, formatDateTimeVN } from '@/lib/utils';
import { adminBookingsQuerySchema, readAdminBookings } from './adminBookingsApi';

const columns = [
  { key: 'bookingCode', label: 'Mã đặt chỗ', render: (row) => (
    <><p className="font-mono font-semibold text-rose-400">{row.bookingCode}</p><p className="whitespace-nowrap text-slate-400">{formatDateTimeVN(row.createdAt)}</p></>
  ) },
  { key: 'customer', label: 'Khách hàng', render: (row) => (
    <><p className="font-medium">{row.customerName}</p><p className="break-all text-slate-400">{row.customerEmail}</p><p className="text-slate-400">{row.customerPhone}</p></>
  ) },
  { key: 'showtime', label: 'Suất chiếu / Ghế', render: (row) => (
    <>
      <p className="font-medium">{row.movieTitle}</p>
      <p className="text-slate-400">{formatDateTimeVN(row.startsAt)} · {row.format}</p>
      <p className="text-slate-400">{row.cinemaName} · {row.roomName}</p>
      <p className="text-slate-400">Ghế {row.seats.join(', ') || '—'}</p>
      {row.showtimeCancelled && <p className="text-rose-300">Suất chiếu đã hủy</p>}
    </>
  ) },
  { key: 'status', label: 'Tổng tiền / Trạng thái', render: (row) => (
    <>
      <p className="whitespace-nowrap font-medium">{formatCurrencyVND(row.totalAmountVnd)}</p>
      {!row.paidAt && <p className="whitespace-nowrap text-slate-400">Chưa thanh toán</p>}
      <Badge className="mt-1 whitespace-nowrap" variant={BOOKING_STATUSES[row.status].variant}>{BOOKING_STATUSES[row.status].label}</Badge>
    </>
  ) },
];

function Filter({ id, label, children }) {
  return (
    <div className="w-full sm:w-44">
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
      {children}
    </div>
  );
}

export function AdminBookingsPage() {
  const { user, cinemas, accessToken } = useOutletContext();
  const [search, setSearch] = useSearchParams();
  const params = adminBookingsQuerySchema.parse(Object.fromEntries(search));
  if (user.role === 'manager') params.cinemaId = user.cinemaId;
  const { page, status, q, cinemaId, showtimeId, from, to } = params;
  const invalidRange = Boolean(from && to && from > to);

  const bookings = useQuery({
    queryKey: ['admin-bookings', accessToken, params], retry: false, gcTime: 0, staleTime: 0,
    queryFn: ({ signal }) => readAdminBookings(params, accessToken, signal),
    enabled: !invalidRange,
  });

  function filter(changes) {
    const next = new URLSearchParams(search);
    for (const [name, value] of Object.entries({ page: 1, ...changes })) {
      if (value) next.set(name, String(value));
      else next.delete(name);
    }
    setSearch(next);
  }

  const totalPages = bookings.data?.meta.totalPages;
  useEffect(() => {
    if (totalPages !== undefined && page > Math.max(1, totalPages)) {
      setSearch((previous) => {
        const next = new URLSearchParams(previous);
        next.set('page', String(Math.max(1, totalPages)));
        return next;
      }, { replace: true });
    }
  }, [totalPages, page, setSearch]);

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Đặt chỗ</h1>
        <p className="mt-1 text-sm text-slate-400">
          {user.role === 'manager' ? `Đơn đặt vé tại ${cinemas[0]?.name ?? 'rạp được phân công'}.` : 'Đơn đặt vé của mọi cụm rạp.'}
        </p>
      </div>
      <form role="search" aria-label="Lọc đặt chỗ" className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          filter({ q: new FormData(event.currentTarget).get('q').trim() });
        }}>
        <div className="min-w-0 flex-1 basis-64">
          <label htmlFor="bookings-search" className="mb-1 block text-sm font-medium">Tìm kiếm</label>
          <Input id="bookings-search" name="q" key={q} defaultValue={q} maxLength={150} placeholder="Mã đặt chỗ, tên hoặc email khách" />
        </div>
        <Button type="submit" variant="outline">Tìm</Button>
        <div className="flex w-full flex-wrap gap-3">
          <Filter id="bookings-status" label="Trạng thái">
            <Select id="bookings-status" value={status} onChange={(event) => filter({ status: event.target.value })}>
              <option value="all">Tất cả</option>
              {Object.entries(BOOKING_STATUSES).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </Filter>
          {user.role === 'admin' && (
            <Filter id="bookings-cinema" label="Rạp">
              <Select id="bookings-cinema" value={cinemaId ?? ''} onChange={(event) => filter({ cinemaId: event.target.value })}>
                <option value="">Tất cả rạp</option>
                {cinemas.map((cinema) => <option key={cinema.id} value={cinema.id}>{cinema.name}</option>)}
              </Select>
            </Filter>
          )}
          <Filter id="bookings-from" label="Đặt từ ngày">
            <Input id="bookings-from" type="date" value={from ?? ''} max={to} onChange={(event) => filter({ from: event.target.value })} />
          </Filter>
          <Filter id="bookings-to" label="Đến ngày">
            <Input id="bookings-to" type="date" value={to ?? ''} min={from} aria-invalid={invalidRange}
              aria-describedby={invalidRange ? 'bookings-range-error' : undefined} onChange={(event) => filter({ to: event.target.value })} />
          </Filter>
        </div>
      </form>
      {invalidRange && <p id="bookings-range-error" role="alert" className="text-sm text-rose-300">Ngày bắt đầu phải trước hoặc trùng ngày kết thúc.</p>}
      {showtimeId && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-300">
          <p>Chỉ hiện đơn của một suất chiếu.</p>
          <Button variant="outline" size="sm" onClick={() => filter({ showtimeId: '' })}>Xem mọi suất chiếu</Button>
        </div>
      )}
      {!invalidRange && (
        <DataTable caption="Đặt chỗ" columns={columns} rows={bookings.data?.items ?? []}
          meta={bookings.data?.meta ?? { page, pageSize: 20, total: 0, totalPages: 0 }}
          isLoading={bookings.isFetching || bookings.isPending} error={bookings.isError}
          onRetry={() => bookings.refetch()} onPageChange={(next) => filter({ page: next })} />
      )}
    </>
  );
}
