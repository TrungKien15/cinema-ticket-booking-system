import { Button } from './button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';

export function DataTable({ caption, columns, rows, meta, onPageChange, isLoading, error, onRetry }) {
  const unavailable = isLoading || error;
  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11141C]">
      <Table aria-label={caption} aria-busy={Boolean(isLoading)}>
        <TableHeader><TableRow>{columns.map((column) => <TableHead key={column.key}>{column.label}</TableHead>)}</TableRow></TableHeader>
        <TableBody>
          {unavailable || rows.length === 0 ? (
            <TableRow><TableCell colSpan={columns.length}>
              <div className="py-8 text-center">
                {isLoading ? <p role="status">Đang tải dữ liệu…</p> : error ? (
                  <div className="space-y-3"><p role="alert">Chưa thể tải dữ liệu.</p><Button variant="outline" onClick={onRetry}>Thử lại</Button></div>
                ) : <p>Không có dữ liệu phù hợp.</p>}
              </div>
            </TableCell></TableRow>
          ) : rows.map((row) => (
            <TableRow key={row.id}>{columns.map((column) => <TableCell key={column.key}>{column.render ? column.render(row) : row[column.key]}</TableCell>)}</TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] px-4 py-3 text-sm text-slate-400">
        <p aria-live="polite">{unavailable ? 'Đang cập nhật dữ liệu' : `${meta.total} kết quả · Trang ${meta.page}/${Math.max(1, meta.totalPages)}`}</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={Boolean(unavailable) || meta.page <= 1} onClick={() => onPageChange(meta.page - 1)}>Trang trước</Button>
          <Button variant="outline" size="sm" disabled={Boolean(unavailable) || meta.page >= meta.totalPages} onClick={() => onPageChange(meta.page + 1)}>Trang sau</Button>
        </div>
      </div>
    </div>
  );
}
