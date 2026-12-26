import { useQuery } from '@tanstack/react-query';
import { useOutletContext, useSearchParams } from 'react-router';
import { revenueReportQuerySchema } from '@cinema/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatCurrencyVND, formatDateVN } from '@/lib/utils';
import { RankedBarChart } from './RankedBarChart';
import { readRevenueReport, revenueReportErrorMessage } from './revenueReportApi';
import { formatCompactVND, formatPercent, PERIODS, periodRange, rankWithOther } from './reportUtils';
import { TrendChart } from './TrendChart';

const number = new Intl.NumberFormat('vi-VN');

// What the charts by day, movie and cinema measure. One at a time: the three have different units.
const METRICS = {
  revenue: { label: 'Doanh thu', key: 'revenueVnd', format: formatCurrencyVND, axis: formatCompactVND },
  tickets: { label: 'Vé bán', key: 'ticketsSold', format: (value) => number.format(value) },
  occupancy: { label: 'Tỷ lệ lấp đầy', key: 'occupancyRate', format: formatPercent, domain: [0, 1], isRate: true },
};

/** The three measures of a row, for the tooltip and the table. The "Khác" row has no occupancy. */
const MEASURES = Object.values(METRICS).map(({ label, key, format }) => ({
  label, numeric: true, render: (row) => (row[key] === undefined ? '—' : format(row[key])),
}));

/** Tooltip and table of a chart whose rows are named by `render`. */
function rowDetails(label, render) {
  const columns = [{ label, render }, ...MEASURES];
  return { columns, details: (row) => columns.map((column) => [column.label, column.render(row)]) };
}
const DAY = rowDetails('Ngày', (row) => formatDateVN(row.date));
const MOVIE = rowDetails('Phim', (row) => row.movieTitle);
const CINEMA = rowDetails('Rạp', (row) => row.cinemaName);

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
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-bold tabular-nums sm:text-3xl">{value}</p>
      {hint && <p className="mt-1 text-sm text-slate-400">{hint}</p>}
    </Card>
  );
}

export function AdminRevenuePage() {
  const { user, cinemas, accessToken } = useOutletContext();
  const [search, setSearch] = useSearchParams();
  const manager = user.role === 'manager';
  const { period, query } = readFilters(search, user);
  const metricName = Object.hasOwn(METRICS, search.get('metric') ?? '') ? search.get('metric') : 'revenue';
  const metric = METRICS[metricName];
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
  // Rates cannot be folded into one "Khác" bar, so that ranking lists every row.
  const limit = metric.isRate ? Infinity : undefined;
  const byMovie = data ? rankWithOther(data.byMovie, { value: metric.key, label: 'movieTitle', limit }) : [];
  const byCinema = data ? rankWithOther(data.byCinema, { value: metric.key, label: 'cinemaName', limit }) : [];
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
        <p className="mt-2 text-sm text-slate-400">
          {manager ? cinemas[0]?.name ?? 'Rạp được phân công' : 'Doanh thu, số vé bán và tỷ lệ lấp đầy của các cụm rạp.'}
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
        <div className="w-44">
          <label htmlFor="report-metric" className="mb-1 block text-sm font-medium">Chỉ số</label>
          <Select id="report-metric" value={metricName} onChange={(event) => update({ metric: event.target.value })}>
            {Object.entries(METRICS).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </div>
      </div>

      {rangeError ? (
        <p role="alert" className="text-sm text-red-600">{query.from && query.to ? rangeError : 'Chọn đủ ngày bắt đầu và ngày kết thúc.'}</p>
      ) : report.isPending ? (
        <p role="status" className="py-6 text-slate-400">Đang tải báo cáo…</p>
      ) : report.isError ? (
        <Card className="space-y-3 p-5">
          <p role="alert" className="text-sm text-slate-300">{revenueReportErrorMessage(report.error)}</p>
          <Button variant="outline" onClick={() => report.refetch()}>Thử lại</Button>
        </Card>
      ) : (
        <>
          <p className="text-sm text-slate-400">
            Từ {formatDateVN(data.from)} đến {formatDateVN(data.to)} (giờ Việt Nam). Doanh thu và vé bán tính theo ngày thanh toán, tỷ lệ lấp đầy tính theo ngày chiếu.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label="Tổng doanh thu" value={formatCurrencyVND(data.summary.revenueVnd)}
              hint={`Vé ${formatCurrencyVND(data.summary.ticketRevenueVnd)} · Combo ${formatCurrencyVND(data.summary.comboRevenueVnd)}`} />
            <StatTile label="Vé đã bán" value={number.format(data.summary.ticketsSold)} />
            <StatTile label="Đơn đã thanh toán" value={number.format(data.summary.bookingsCount)} />
            <StatTile label="Tỷ lệ lấp đầy" value={formatPercent(data.summary.occupancyRate)} hint="Ghế đã bán / tổng ghế các suất" />
          </div>

          <TrendChart title={`${metric.label} theo ngày`} rows={data.byDate} valueKey={metric.key}
            formatAxis={metric.axis ?? metric.format} allowDecimals={Boolean(metric.isRate)} {...DAY} />

          <RankedBarChart title={`${metric.label} theo phim`}
            description={metric.isRate ? 'Các phim có vé bán trong kỳ.' : '8 phim cao nhất; các phim còn lại gộp vào “Khác”.'}
            rows={byMovie} labelKey="movieTitle" valueKey={metric.key} domain={metric.domain}
            formatValue={metric.format} formatAxis={metric.axis} {...MOVIE} />

          {showCinemaChart && (
            <RankedBarChart title={`${metric.label} theo rạp`} rows={byCinema} labelKey="cinemaName" valueKey={metric.key}
              domain={metric.domain} formatValue={metric.format} formatAxis={metric.axis} {...CINEMA} />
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
