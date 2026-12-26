import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useOutletContext, useSearchParams } from 'react-router';
import { DataTable } from '@/components/ui/DataTable';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SHOWTIME_STATUSES } from '@/lib/showtimeStatus';
import { formatTimeVN, getDateKeyVN } from '@/lib/utils';
import { readCinemas, readStaffShowtimes, staffShowtimesFilterSchema } from './staffApi';

function columnsFor(showCinema) {
  return [
    { key: 'startsAt', label: 'Giờ chiếu', render: (row) => <span className="text-base font-semibold tabular-nums">{formatTimeVN(row.startsAt)}</span> },
    // The link sits in the second column so that it stays on screen on a phone.
    { key: 'movie', label: 'Phim / Phòng', render: (row) => (
      <>
        <Link to={`/staff/showtimes/${row.id}`} aria-label={`Xem khán giả ${row.movieTitle} ${formatTimeVN(row.startsAt)} ${row.roomName}`}
          className="font-medium text-rose-400 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-rose-500">
          {row.movieTitle}
        </Link>
        <p className="text-slate-400">{[showCinema && row.cinemaName, row.roomName, row.format].filter(Boolean).join(' · ')}</p>
      </>
    ) },
    { key: 'status', label: 'Ghế trống', render: (row) => (
      <><p className="tabular-nums">{row.availableSeats}/{row.totalSeats}</p><p className="text-slate-400">{SHOWTIME_STATUSES[row.status]}</p></>
    ) },
  ];
}

export function StaffShowtimesPage() {
  const { user, accessToken } = useOutletContext();
  const [search, setSearch] = useSearchParams();
  const admin = user.role === 'admin';
  const [today] = useState(() => getDateKeyVN(new Date()));
  const filters = staffShowtimesFilterSchema.parse(Object.fromEntries(search));
  const params = { ...filters, date: filters.date ?? today, cinemaId: admin ? filters.cinemaId : undefined };
  const { page, date, cinemaId } = params;

  const showtimes = useQuery({
    queryKey: ['staff-showtimes', accessToken, params], retry: false, gcTime: 0, staleTime: 0,
    queryFn: ({ signal }) => readStaffShowtimes(params, accessToken, signal),
  });
  const cinemas = useQuery({
    queryKey: ['staff-cinemas'], queryFn: ({ signal }) => readCinemas(signal), retry: false, enabled: admin,
  });

  function filter(changes) {
    const next = new URLSearchParams(search);
    for (const [name, value] of Object.entries({ page: 1, ...changes })) {
      if (value) next.set(name, String(value));
      else next.delete(name);
    }
    setSearch(next);
  }

  const totalPages = showtimes.data?.meta.totalPages;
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
        <h1 className="text-2xl font-bold sm:text-3xl">Khán giả theo suất chiếu</h1>
        <p className="mt-1 text-sm text-slate-400">Chọn phim của suất chiếu để xem danh sách khán giả.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-48">
          <label htmlFor="staff-date" className="mb-1 block text-sm font-medium">Ngày chiếu</label>
          <Input id="staff-date" type="date" value={date} onChange={(event) => filter({ date: event.target.value })} />
        </div>
        {admin && (
          <div className="w-full sm:w-60">
            <label htmlFor="staff-cinema" className="mb-1 block text-sm font-medium">Rạp</label>
            <Select id="staff-cinema" value={cinemaId ?? ''} onChange={(event) => filter({ cinemaId: event.target.value })}>
              <option value="">Tất cả rạp</option>
              {cinemas.data?.map((cinema) => <option key={cinema.id} value={cinema.id}>{cinema.name}</option>)}
            </Select>
          </div>
        )}
      </div>
      <DataTable caption="Suất chiếu" columns={columnsFor(admin)} rows={showtimes.data?.items ?? []}
        meta={showtimes.data?.meta ?? { page, pageSize: 20, total: 0, totalPages: 0 }}
        isLoading={showtimes.isFetching || showtimes.isPending} error={showtimes.isError}
        onRetry={() => showtimes.refetch()} onPageChange={(next) => filter({ page: next })} />
    </>
  );
}
