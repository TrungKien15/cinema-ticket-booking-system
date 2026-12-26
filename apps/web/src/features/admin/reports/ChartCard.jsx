import { useId, useState } from 'react';
import { Card } from '@/components/ui/card';

export function ChartTooltip({ active, payload, details }) {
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
 * Frame of a report chart. The data table is always in the page for screen
 * readers, and can be shown instead of the chart.
 */
export function ChartCard({ title, description, rows, columns, labelKey, empty = rows.length === 0,
  emptyText = 'Không có dữ liệu trong khoảng thời gian này.', children }) {
  const [showTable, setShowTable] = useState(false);
  const headingId = useId();
  const table = <DataTableView rows={rows} columns={columns} labelKey={labelKey} headingId={headingId} />;

  let body;
  if (empty) body = <p className="py-8 text-center text-sm text-slate-400">{emptyText}</p>;
  else if (showTable) body = table;
  else body = <><div className="sr-only">{table}</div>{children}</>;

  return (
    <Card className="space-y-4 p-5 sm:p-6" role="region" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={headingId} className="text-lg font-semibold">{title}</h2>
          {description && <p className="mt-1 text-sm text-slate-400">{description}</p>}
        </div>
        {!empty && (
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
