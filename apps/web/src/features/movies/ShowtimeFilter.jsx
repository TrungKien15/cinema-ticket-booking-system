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
  { value: 'afternoon', label: 'Chiều (12:00 – 16:59)' },
  { value: 'evening', label: 'Tối (17:00 – 21:59)' },
  { value: 'late', label: 'Khuya (từ 22:00)' },
];

const DARK_SELECT_CLASS =
  'block appearance-none border-white/12 bg-[#0B0D14] text-[#EEF0F5] focus-visible:ring-rose-500';
const DARK_OPTION_CLASS = 'bg-[#0B0D14] text-[#EEF0F5]';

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
      className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#11141C] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium text-[#EEF0F5]">
          <SlidersHorizontal className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <span>Lọc suất chiếu</span>
        </div>

        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReset}
            className="rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Xóa bộ lọc</span>
          </Button>
        )}
      </div>

      {/* Horizontal date selector */}
      <div className="space-y-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
          <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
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
              'shrink-0 cursor-pointer rounded-lg border px-3.5 py-1.5 text-xs font-medium tabular-nums transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 sm:text-sm',
              date === 'all'
                ? 'border-rose-500 bg-rose-600 text-white'
                : 'border-white/10 bg-[#0B0D14] text-slate-300 hover:bg-[#1A1E28] hover:text-white'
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
                  'shrink-0 cursor-pointer rounded-lg border px-3.5 py-1.5 text-xs font-medium tabular-nums transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 sm:text-sm',
                  isSelected
                    ? 'border-rose-500 bg-rose-600 text-white'
                    : 'border-white/10 bg-[#0B0D14] text-slate-300 hover:bg-[#1A1E28] hover:text-white'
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
          <label htmlFor="filter-cinema" className="block text-xs font-medium text-slate-300">
            Cụm rạp
          </label>
          <Select
            id="filter-cinema"
            value={cinema}
            className={DARK_SELECT_CLASS}
            onChange={(e) => onChange('cinema', e.target.value)}
          >
            <option value="all" className={DARK_OPTION_CLASS}>
              Tất cả cụm rạp
            </option>
            {cinemas.map((c) => (
              <option key={c.id} value={c.id} className={DARK_OPTION_CLASS}>
                {c.name} ({c.city})
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="filter-format" className="block text-xs font-medium text-slate-300">
            Định dạng
          </label>
          <Select
            id="filter-format"
            value={format}
            className={DARK_SELECT_CLASS}
            onChange={(e) => onChange('format', e.target.value)}
          >
            {FORMAT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} className={DARK_OPTION_CLASS}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="filter-slot" className="block text-xs font-medium text-slate-300">
            Khung giờ
          </label>
          <Select
            id="filter-slot"
            value={slot}
            className={DARK_SELECT_CLASS}
            onChange={(e) => onChange('slot', e.target.value)}
          >
            {SLOT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} className={DARK_OPTION_CLASS}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
      </div>
    </section>
  );
}
