import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard, ChartTooltip } from './ChartCard';
import { GRID_COLOR, OTHER_COLOR, SERIES_COLOR, TEXT_PRIMARY, TEXT_SECONDARY } from './chartTheme';

const ROW_HEIGHT = 36;
const AXIS_BAND = 32;

const LABEL_WIDTH = 200;

function truncate(text, max = 26) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

// Recharts wraps category ticks to the axis width and breaks words; draw one
// line instead, cut only when a name is genuinely long. The full name is in
// the tooltip and the table.
function CategoryTick({ x, y, payload }) {
  return (
    <text x={x} y={y} dy="0.32em" textAnchor="end" fill={TEXT_PRIMARY} fontSize={13}>
      {truncate(String(payload.value))}
    </text>
  );
}

/**
 * Horizontal bars, largest first, one per row. Only the leading bar carries a
 * direct value label; the tooltip and the table view give every value.
 */
export function RankedBarChart({ title, description, rows, labelKey, valueKey, formatValue, formatAxis = formatValue,
  domain, details, columns }) {
  return (
    <ChartCard title={title} description={description} rows={rows} columns={columns} labelKey={labelKey}>
      <div style={{ height: rows.length * ROW_HEIGHT + AXIS_BAND }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 80, bottom: 0, left: 0 }} barCategoryGap={8}>
            <CartesianGrid horizontal={false} stroke={GRID_COLOR} strokeWidth={1} />
            <XAxis type="number" domain={domain ?? [0, 'auto']} allowDecimals={Boolean(domain)} tickFormatter={formatAxis} tickLine={false}
              axisLine={false} tick={{ fill: TEXT_SECONDARY, fontSize: 12 }} />
            <YAxis type="category" dataKey={labelKey} width={LABEL_WIDTH} tickLine={false} axisLine={false}
              tick={<CategoryTick />} interval={0} />
            <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<ChartTooltip details={details} />} />
            <Bar dataKey={valueKey} radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false}>
              {rows.map((row) => <Cell key={row[labelKey]} fill={row.isOther ? OTHER_COLOR : SERIES_COLOR} />)}
              <LabelList dataKey={valueKey} content={({ x, y, width, height, value, index }) => (index === 0 ? (
                <text x={x + width + 8} y={y + height / 2} dominantBaseline="central" fill={TEXT_PRIMARY} fontSize={12} fontWeight={600}>
                  {formatValue(value)}
                </text>
              ) : null)} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
