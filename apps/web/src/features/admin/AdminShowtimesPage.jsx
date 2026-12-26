import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useOutletContext, useSearchParams } from 'react-router';
import { schedulingQuerySchema } from '@cinema/shared';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatCurrencyVND, formatDateTimeVN, getDateKeyVN } from '@/lib/utils';
import { SchedulingDialog, ShowtimeForm } from './ShowtimeForm';
import { readScheduledShowtimes, saveScheduledShowtime, schedulingError } from './showtimeSchedulingApi';

const statuses = { on_sale: 'Đang mở bán', started: 'Đang chiếu', completed: 'Đã hoàn tất', cancelled: 'Đã hủy' };

export function AdminShowtimesPage() {
  const { user, cinemas, accessToken } = useOutletContext();
  const [search, setSearch] = useSearchParams();
  const parsed = schedulingQuerySchema.safeParse(Object.fromEntries(search));
  const params = parsed.success ? parsed.data : schedulingQuerySchema.parse({});
  if (user.role === 'manager') params.cinemaId = user.cinemaId;
  const [creating, setCreating] = useState(false);
  const [transition, setTransition] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const client = useQueryClient();
  const key = ['admin-showtimes', accessToken];
  const result = useQuery({
    queryKey: [...key, params], retry: false, gcTime: 0, staleTime: 0,
    queryFn: ({ signal }) => readScheduledShowtimes(params, accessToken, signal),
  });
  const activeCinemas = cinemas.filter((cinema) => cinema.isActive);
  const totalPages = result.data?.meta.totalPages;
  useEffect(() => {
    if (totalPages !== undefined && params.page > Math.max(1, totalPages)) {
      setSearch((previous) => {
        const next = new URLSearchParams(previous);
        next.set('page', String(Math.max(1, totalPages)));
        return next;
      }, { replace: true });
    }
  }, [totalPages, params.page, setSearch]);

  function filter(changes) {
    const next = new URLSearchParams(search);
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, String(value));
      else next.delete(name);
    }
    next.set('page', String(changes.page ?? 1));
    setSearch(next);
  }

  async function save(values, id) {
    const saved = await saveScheduledShowtime(values, accessToken, id);
    await Promise.all(['admin-showtimes', 'showtimes', 'showtime', 'showtime-seats'].map((name) => client.invalidateQueries({ queryKey: [name] })));
    return saved;
  }

  async function confirmTransition(event) {
    event.preventDefault();
    setPending(true); setError('');
    try {
      await save({ status: transition.status }, transition.row.id);
      setNotice(`Đã cập nhật suất chiếu. ${statuses[transition.status]}.`);
      setTransition(null);
    } catch (failure) {
      setError(schedulingError(failure));
      if (failure.status === 409) await result.refetch();
    } finally { setPending(false); }
  }

  const columns = [
    { key: 'movieTitle', label: 'Phim', render: (row) => <span className="font-medium">{row.movieTitle}</span> },
    { key: 'room', label: 'Rạp / Phòng', render: (row) => <><p>{row.cinemaName}</p><p className="text-slate-400">{row.roomName} · {row.format}</p></> },
    { key: 'time', label: 'Lịch chiếu (giờ VN)', render: (row) => <><p>{formatDateTimeVN(row.startsAt)}</p><p className="text-slate-400">Đến {formatDateTimeVN(row.endsAt)}</p></> },
    { key: 'basePriceVnd', label: 'Giá cơ bản', render: (row) => formatCurrencyVND(row.basePriceVnd) },
    { key: 'status', label: 'Trạng thái', render: (row) => <span className="whitespace-nowrap rounded-full bg-white/[0.06] px-2.5 py-1 text-xs font-medium">{statuses[row.status]}</span> },
    { key: 'actions', label: 'Thao tác', render: (row) => (
      <div className="flex flex-wrap items-center gap-2">
        {['on_sale', 'started'].includes(row.status) && (
          <Button size="sm" variant="outline" aria-label={`${row.status === 'on_sale' ? 'Bắt đầu chiếu' : 'Hoàn tất'} ${row.movieTitle}`}
            onClick={() => { setError(''); setNotice(''); setTransition({ row, status: row.status === 'on_sale' ? 'started' : 'completed' }); }}>
            {row.status === 'on_sale' ? 'Bắt đầu chiếu' : 'Hoàn tất'}
          </Button>
        )}
        {row.status === 'on_sale' && <Link className="text-sm font-medium text-rose-400 underline" to={`/booking/${row.id}`}>Xem đặt vé</Link>}
        <Link className="text-sm font-medium text-rose-400 underline" to={`/admin/bookings?showtimeId=${row.id}`} aria-label={`Đơn đặt ${row.movieTitle}`}>Đơn đặt</Link>
        {['completed', 'cancelled'].includes(row.status) && <span className="text-sm text-slate-400">Đã kết thúc</span>}
      </div>
    ) },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-bold sm:text-3xl">Lên lịch suất chiếu</h1><p className="mt-1 text-sm text-slate-400">Tạo lịch, mở bán và theo dõi vòng đời suất chiếu.</p></div>
        <Button disabled={activeCinemas.length === 0} onClick={() => { setNotice(''); setCreating(true); }}>Tạo suất chiếu</Button>
      </div>
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
      {activeCinemas.length === 0 && <p className="text-sm text-slate-400">Cần rạp đang hoạt động để tạo suất chiếu.</p>}
      <div className="flex flex-wrap items-end gap-3">
        {user.role === 'admin' && <div className="w-full sm:w-60">
          <label htmlFor="showtimes-cinema" className="mb-1 block text-sm font-medium">Rạp</label>
          <Select id="showtimes-cinema" value={params.cinemaId ?? ''} onChange={(event) => filter({ cinemaId: event.target.value })}>
            <option value="">Tất cả rạp</option>
            {cinemas.map((cinema) => <option key={cinema.id} value={cinema.id}>{cinema.name}</option>)}
          </Select>
        </div>}
        <div className="w-full sm:w-48">
          <label htmlFor="showtimes-date" className="mb-1 block text-sm font-medium">Ngày chiếu</label>
          <Input id="showtimes-date" type="date" value={params.date ?? ''} onChange={(event) => filter({ date: event.target.value })} />
        </div>
        <div className="w-full sm:w-48">
          <label htmlFor="showtimes-status" className="mb-1 block text-sm font-medium">Trạng thái</label>
          <Select id="showtimes-status" value={params.status} onChange={(event) => filter({ status: event.target.value })}>
            <option value="all">Tất cả trạng thái</option>
            {Object.entries(statuses).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
          </Select>
        </div>
      </div>
      <DataTable caption="Suất chiếu" columns={columns} rows={result.data?.items ?? []}
        meta={result.data?.meta ?? { page: params.page, pageSize: params.pageSize, total: 0, totalPages: 0 }}
        isLoading={result.isFetching || result.isPending} error={result.isError} onRetry={() => result.refetch()} onPageChange={(page) => filter({ page })} />
      {creating && <ShowtimeForm cinemas={activeCinemas} initialCinemaId={activeCinemas.some((cinema) => cinema.id === params.cinemaId) ? params.cinemaId : undefined}
        accessToken={accessToken} onClose={() => setCreating(false)} onSave={async (values) => {
          const saved = await save(values);
          setCreating(false);
          setNotice(`Đã tạo và mở bán suất chiếu ${saved.movieTitle}.`);
          setSearch({ cinemaId: saved.cinemaId, status: 'on_sale', date: getDateKeyVN(saved.startsAt), page: '1' });
        }} />}
      {transition && <SchedulingDialog title={transition.status === 'started' ? 'Bắt đầu chiếu' : 'Hoàn tất suất chiếu'} onClose={() => setTransition(null)} busy={pending}>
        <form onSubmit={confirmTransition} className="space-y-4">
          <p>{transition.row.movieTitle} · {transition.row.roomName}</p>
          <p className="text-sm text-slate-400">{formatDateTimeVN(transition.row.startsAt)} (giờ Việt Nam)</p>
          <p className="text-sm">{transition.status === 'started' ? 'Suất chiếu sẽ ngừng mở bán và chuyển sang đang chiếu.' : 'Suất chiếu sẽ được đánh dấu đã hoàn tất.'}</p>
          {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
          <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-4">
            <Button variant="outline" onClick={() => setTransition(null)} disabled={pending}>Quay lại</Button>
            <Button type="submit" disabled={pending}>{pending ? 'Đang cập nhật…' : 'Xác nhận'}</Button>
          </div>
        </form>
      </SchedulingDialog>}
    </>
  );
}
