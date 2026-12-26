import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard, ChartTooltip } from './ChartCard';
import { GRID_COLOR, SERIES_COLOR, SURFACE_COLOR, TEXT_SECONDARY } from './chartTheme';

const CHART_HEIGHT = 280;
// Past a month the markers would touch, so the line stands alone.
const MAX_MARKERS = 31;

/** "2026-12-20" → "20/12" */
function shortDate(key) {
  const [, month, day] = key.split('-');
  return `${day}/${month}`;
}

/** One value per day, as a line. Rows carry a `date` (YYYY-MM-DD) and are in date order. */
export function TrendChart({ title, description, rows, valueKey, formatAxis, allowDecimals = false, details, columns }) {
  const marker = { r: 4, fill: SERIES_COLOR, stroke: SURFACE_COLOR, strokeWidth: 2 };
  return (
    <ChartCard title={title} description={description} rows={rows} columns={columns} labelKey="date"
      empty={rows.every((row) => row[valueKey] === 0)}>
      <div style={{ height: CHART_HEIGHT }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID_COLOR} strokeWidth={1} />
            <XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={{ stroke: GRID_COLOR }}
              tick={{ fill: TEXT_SECONDARY, fontSize: 12 }} minTickGap={24} padding={{ left: 12, right: 12 }} />
            <YAxis domain={[0, 'auto']} tickFormatter={formatAxis} allowDecimals={allowDecimals} width={72}
              tickLine={false} axisLine={false} tick={{ fill: TEXT_SECONDARY, fontSize: 12 }} />
            <Tooltip cursor={{ stroke: TEXT_SECONDARY, strokeWidth: 1 }} content={<ChartTooltip details={details} />} />
            <Line dataKey={valueKey} type="linear" stroke={SERIES_COLOR} strokeWidth={2} strokeLinecap="round"
              strokeLinejoin="round" dot={rows.length <= MAX_MARKERS && marker} activeDot={{ ...marker, r: 5 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
