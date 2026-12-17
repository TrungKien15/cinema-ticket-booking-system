import { Calendar, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { cn, formatDateVN } from '@/lib/utils';

const FORMAT_OPTIONS = [
  { value: 'all', label: 'Tất cả định dạng' },
  { value: '2D', label: '2D' },
  { value: '3D', label: '3D' },
  { value: 'IMAX', label: 'IMAX' },
];

const SLOT_OPTIONS = [
  { value: 'all', label: 'Tất cả khung giờ' },
  { value: 'morning', label: 'Sáng (trước 12:00)' },
  { value: 'afternoon', label: 'Chiều (12:00 – 17:59)' },
  { value: 'evening', label: 'Tối (từ 18:00)' },
];

export function ShowtimeFilter({
  cinemas = [],
  availableDates = [],
  filters,
  onChange,
  onReset,
}) {
  const { cinema = 'all', date = 'all', format = 'all', slot = 'all' } = filters;
  const hasActiveFilters =
    cinema !== 'all' || date !== 'all' || format !== 'all' || slot !== 'all';

  return (
    <section
      aria-label="Bộ lọc suất chiếu"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <SlidersHorizontal className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <span>Lọc suất chiếu</span>
        </div>

        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReset}
            className="text-slate-600 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Xóa bộ lọc</span>
          </Button>
        )}
      </div>

      {/* Horizontal date chip bar */}
      <div className="space-y-1.5">
        <span className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
          <Calendar className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
          <span>Ngày chiếu</span>
        </span>
        <div
          role="group"
          aria-label="Ngày chiếu"
          className="flex items-center gap-2 overflow-x-auto pb-1"
        >
          <button
            type="button"
            aria-pressed={date === 'all'}
            onClick={() => onChange('date', 'all')}
            className={cn(
              'shrink-0 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 sm:text-sm',
              date === 'all'
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            )}
          >
            Tất cả ngày
          </button>

          {availableDates.map((d) => {
            const isSelected = date === d;
            return (
              <button
                key={d}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onChange('date', d)}
                className={cn(
                  'shrink-0 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 sm:text-sm',
                  isSelected
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                )}
              >
                {formatDateVN(d)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="space-y-1.5">
          <label htmlFor="filter-cinema" className="block text-xs font-medium text-slate-700">
            Cụm rạp
          </label>
          <Select
            id="filter-cinema"
            value={cinema}
            onChange={(e) => onChange('cinema', e.target.value)}
          >
            <option value="all">Tất cả cụm rạp</option>
            {cinemas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.city})
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="filter-format" className="block text-xs font-medium text-slate-700">
            Định dạng
          </label>
          <Select
            id="filter-format"
            value={format}
            onChange={(e) => onChange('format', e.target.value)}
          >
            {FORMAT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="filter-slot" className="block text-xs font-medium text-slate-700">
            Khung giờ
          </label>
          <Select
            id="filter-slot"
            value={slot}
            onChange={(e) => onChange('slot', e.target.value)}
          >
            {SLOT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
      </div>
    </section>
  );
}
