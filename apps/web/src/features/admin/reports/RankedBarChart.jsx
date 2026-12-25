import { useId, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card } from '@/components/ui/card';

// One series per chart, so one hue (categorical slot 1) and no legend.
const SERIES_COLOR = '#f43f5e';
const OTHER_COLOR = '#64748b';
const GRID_COLOR = 'rgba(255,255,255,0.08)';
const TEXT_PRIMARY = '#EEF0F5';
const TEXT_SECONDARY = '#94a3b8';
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

function ChartTooltip({ active, payload, details }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-white/[0.08] bg-[#11141C] px-3 py-2 text-sm shadow-md">
      {details(payload[0].payload).map(([term, value]) => (
        <p key={term} className="flex justify-between gap-4">
          <span className="text-slate-400">{term}</span>
          <span className="font-semibold text-[#EEF0F5] tabular-nums">{value}</span>
        </p>
      ))}
    </div>
  );
}

function DataTableView({ rows, columns, labelKey, headingId }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" aria-labelledby={headingId}>
        <thead>
          <tr className="border-b border-white/[0.08] text-left text-slate-400">
            {columns.map((column) => (
              <th key={column.label} scope="col" className={`py-2 pr-4 font-medium ${column.numeric ? 'text-right' : ''}`}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[labelKey]} className="border-b border-white/[0.06] last:border-0">
              {columns.map((column) => (
                <td key={column.label} className={`py-2 pr-4 ${column.numeric ? 'text-right tabular-nums' : ''}`}>{column.render(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Horizontal bars, largest first, one per row. Only the leading bar carries a
 * direct value label; the tooltip and the table view give every value. The
 * table is always in the page for screen readers, and can be shown instead of
 * the chart.
 */
export function RankedBarChart({ title, description, rows, labelKey, valueKey, formatValue, formatAxis = formatValue,
  domain, details, columns, emptyText = 'Không có dữ liệu trong khoảng thời gian này.' }) {
  const [showTable, setShowTable] = useState(false);
  const headingId = useId();
  const table = <DataTableView rows={rows} columns={columns} labelKey={labelKey} headingId={headingId} />;

  let body;
  if (rows.length === 0) {
    body = <p className="py-8 text-center text-sm text-slate-400">{emptyText}</p>;
  } else if (showTable) {
    body = table;
  } else {
    body = (
      <>
        <div className="sr-only">{table}</div>
        <div style={{ height: rows.length * ROW_HEIGHT + AXIS_BAND }} aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 80, bottom: 0, left: 0 }} barCategoryGap={8}>
              <CartesianGrid horizontal={false} stroke={GRID_COLOR} strokeWidth={1} />
              <XAxis type="number" domain={domain ?? [0, 'auto']} tickFormatter={formatAxis} tickLine={false}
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
      </>
    );
  }

  return (
    <Card className="space-y-4 p-5 sm:p-6" role="region" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={headingId} className="text-lg font-semibold">{title}</h2>
          {description && <p className="mt-1 text-sm text-slate-400">{description}</p>}
        </div>
        {rows.length > 0 && (
          <button type="button" aria-pressed={showTable} onClick={() => setShowTable((shown) => !shown)}
            className="rounded-lg border border-white/12 px-3 py-1.5 text-sm font-medium hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-rose-500">
            {showTable ? 'Xem biểu đồ' : 'Xem dạng bảng'}
          </button>
        )}
      </div>
      {body}
    </Card>
  );
}
