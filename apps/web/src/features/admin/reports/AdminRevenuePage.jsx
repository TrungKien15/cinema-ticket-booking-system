import { useQuery } from '@tanstack/react-query';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatCurrencyVND, formatDateVN } from '@/lib/utils';
import { RankedBarChart } from './RankedBarChart';
import { readRevenueReport, revenueReportErrorMessage, revenueReportQuerySchema } from './revenueReportApi';
import { formatCompactVND, formatPercent, PERIODS, periodRange, rankWithOther } from './reportUtils';

const number = new Intl.NumberFormat('vi-VN');

function readFilters(search, user) {
  const period = search.get('period') === 'custom' || PERIODS[search.get('period')] ? search.get('period') : '7d';
  const range = period === 'custom'
    ? { from: search.get('from') ?? '', to: search.get('to') ?? '' }
    : periodRange(period);
  const cinemaId = user.role === 'manager' ? user.cinemaId : search.get('cinemaId') || undefined;
  return { period, query: { ...range, cinemaId } };
}

function StatTile({ label, value, hint }) {
  return (
    <Card className="p-5">
      <p className="text-sm text-slate-600">{label}</p>
      <p className="mt-2 text-2xl font-bold tabular-nums sm:text-3xl">{value}</p>
      {hint && <p className="mt-1 text-sm text-slate-500">{hint}</p>}
    </Card>
  );
}

export function AdminRevenuePage() {
  const { user, cinemas, accessToken } = useOutletContext();
  const [search, setSearch] = useSearchParams();
  const manager = user.role === 'manager';
  const { period, query } = readFilters(search, user);
  const valid = revenueReportQuerySchema.safeParse(query);

  const report = useQuery({
    queryKey: ['admin-revenue-report', accessToken, query],
    queryFn: ({ signal }) => readRevenueReport(valid.data, accessToken, signal),
    enabled: valid.success,
    retry: false, gcTime: 0,
  });

  function update(changes) {
    const next = new URLSearchParams(search);
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    setSearch(next, { replace: true });
  }

  function choosePeriod(value) {
    if (value === 'custom') update({ period: 'custom', from: query.from, to: query.to });
    else update({ period: value, from: '', to: '' });
  }

  const data = report.data;
  const byMovie = data ? rankWithOther(data.byMovie, { value: 'revenueVnd', label: 'movieTitle' }) : [];
  const byCinema = data ? rankWithOther(data.byCinema, { value: 'revenueVnd', label: 'cinemaName' }) : [];
  const byRoom = data
    ? rankWithOther(data.occupancyByRoom.map((room) => ({ ...room, label: `${room.roomName} · ${room.cinemaName}` })),
      { value: 'occupancyRate', label: 'label', limit: Infinity })
    : [];
  const showCinemaChart = !query.cinemaId && byCinema.length > 1;
  const rangeError = valid.success ? null : valid.error.issues[0]?.message;

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Báo cáo doanh thu</h1>
        <p className="mt-2 text-sm text-slate-600">
          {manager ? cinemas[0]?.name ?? 'Rạp được phân công' : 'Doanh thu từ vé đã thanh toán, theo ngày chiếu (giờ Việt Nam).'}
        </p>
      </div>

      <div role="group" aria-label="Bộ lọc báo cáo" className="flex flex-wrap items-end gap-3">
        <div className="w-44">
          <label htmlFor="report-period" className="mb-1 block text-sm font-medium">Khoảng thời gian</label>
          <Select id="report-period" value={period} onChange={(event) => choosePeriod(event.target.value)}>
            {Object.entries(PERIODS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            <option value="custom">Tùy chọn</option>
          </Select>
        </div>
        {period === 'custom' && (
          <>
            <div className="w-40">
              <label htmlFor="report-from" className="mb-1 block text-sm font-medium">Từ ngày</label>
              <Input id="report-from" type="date" value={query.from} max={query.to || undefined} onChange={(event) => update({ from: event.target.value })} />
            </div>
            <div className="w-40">
              <label htmlFor="report-to" className="mb-1 block text-sm font-medium">Đến ngày</label>
              <Input id="report-to" type="date" value={query.to} min={query.from || undefined} onChange={(event) => update({ to: event.target.value })} />
            </div>
          </>
        )}
        {!manager && (
          <div className="w-56">
            <label htmlFor="report-cinema" className="mb-1 block text-sm font-medium">Rạp</label>
            <Select id="report-cinema" value={query.cinemaId ?? ''} onChange={(event) => update({ cinemaId: event.target.value })}>
              <option value="">Tất cả cụm rạp</option>
              {cinemas.map((cinema) => <option key={cinema.id} value={cinema.id}>{cinema.name}</option>)}
            </Select>
          </div>
        )}
      </div>

      {rangeError ? (
        <p role="alert" className="text-sm text-red-600">{query.from && query.to ? rangeError : 'Chọn đủ ngày bắt đầu và ngày kết thúc.'}</p>
      ) : report.isPending ? (
        <p role="status" className="py-6 text-slate-600">Đang tải báo cáo…</p>
      ) : report.isError ? (
        <Card className="space-y-3 p-5">
          <p role="alert" className="text-sm text-slate-700">{revenueReportErrorMessage(report.error)}</p>
          <Button variant="outline" onClick={() => report.refetch()}>Thử lại</Button>
        </Card>
      ) : (
        <>
          <p className="text-sm text-slate-600">Từ {formatDateVN(data.from)} đến {formatDateVN(data.to)}</p>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label="Tổng doanh thu" value={formatCurrencyVND(data.summary.revenueVnd)}
              hint={`Vé ${formatCurrencyVND(data.summary.ticketRevenueVnd)} · Combo ${formatCurrencyVND(data.summary.comboRevenueVnd)}`} />
            <StatTile label="Vé đã bán" value={number.format(data.summary.ticketsSold)} />
            <StatTile label="Đơn đã thanh toán" value={number.format(data.summary.bookingsCount)} />
            <StatTile label="Tỷ lệ lấp đầy" value={formatPercent(data.summary.occupancyRate)} hint="Ghế đã bán / tổng ghế các suất" />
          </div>

          <RankedBarChart title="Doanh thu theo phim" description="8 phim cao nhất; các phim còn lại gộp vào “Khác”."
            rows={byMovie} labelKey="movieTitle" valueKey="revenueVnd" formatValue={formatCurrencyVND} formatAxis={formatCompactVND}
            details={(row) => [['Phim', row.movieTitle], ['Doanh thu', formatCurrencyVND(row.revenueVnd)], ['Vé bán', number.format(row.ticketsSold)]]}
            columns={[
              { label: 'Phim', render: (row) => row.movieTitle },
              { label: 'Doanh thu', numeric: true, render: (row) => formatCurrencyVND(row.revenueVnd) },
              { label: 'Vé bán', numeric: true, render: (row) => number.format(row.ticketsSold) },
            ]} />

          {showCinemaChart && (
            <RankedBarChart title="Doanh thu theo rạp" rows={byCinema} labelKey="cinemaName" valueKey="revenueVnd"
              formatValue={formatCurrencyVND} formatAxis={formatCompactVND}
              details={(row) => [['Rạp', row.cinemaName], ['Doanh thu', formatCurrencyVND(row.revenueVnd)], ['Vé bán', number.format(row.ticketsSold)]]}
              columns={[
                { label: 'Rạp', render: (row) => row.cinemaName },
                { label: 'Doanh thu', numeric: true, render: (row) => formatCurrencyVND(row.revenueVnd) },
                { label: 'Vé bán', numeric: true, render: (row) => number.format(row.ticketsSold) },
              ]} />
          )}

          <RankedBarChart title="Tỷ lệ lấp đầy phòng chiếu" description="Ghế đã bán trên tổng số ghế của các suất chiếu trong kỳ."
            rows={byRoom} labelKey="label" valueKey="occupancyRate" domain={[0, 1]}
            formatValue={formatPercent} formatAxis={(rate) => formatPercent(rate)}
            details={(row) => [['Phòng', row.label], ['Lấp đầy', formatPercent(row.occupancyRate)],
              ['Ghế đã bán', `${number.format(row.seatsSold)} / ${number.format(row.seatCapacity)}`], ['Suất chiếu', number.format(row.showtimesCount)]]}
            columns={[
              { label: 'Phòng', render: (row) => row.label },
              { label: 'Lấp đầy', numeric: true, render: (row) => formatPercent(row.occupancyRate) },
              { label: 'Ghế đã bán', numeric: true, render: (row) => `${number.format(row.seatsSold)} / ${number.format(row.seatCapacity)}` },
              { label: 'Suất chiếu', numeric: true, render: (row) => number.format(row.showtimesCount) },
            ]} />
        </>
      )}
    </>
  );
}
