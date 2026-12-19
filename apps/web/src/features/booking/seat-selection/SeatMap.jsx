import { useMemo } from 'react';
import { DoorOpen, LogOut } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { ScreenIndicator } from './ScreenIndicator';
import { SeatItem } from './SeatItem';
import { SeatLegend } from './SeatLegend';

export function SeatMap({
  seats = [],
  selectedSeatIds = [],
  onToggleSeat,
  roomName = '',
  isLoading = false,
}) {
  const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

  const rows = useMemo(() => {
    const rowMap = new Map();
    for (const seat of seats) {
      if (!rowMap.has(seat.rowLabel)) {
        rowMap.set(seat.rowLabel, []);
      }
      rowMap.get(seat.rowLabel).push(seat);
    }

    return Array.from(rowMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([rowLabel, rowSeats]) => ({
        rowLabel,
        seats: [...rowSeats].sort((a, b) => a.seatNumber - b.seatNumber),
      }));
  }, [seats]);

  if (isLoading) {
    return (
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <Skeleton className="mx-auto h-6 w-2/3" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
        Chưa có dữ liệu sơ đồ ghế cho phòng chiếu này.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
        <p className="mb-3 text-center text-xs text-slate-500 sm:hidden">
          Vuốt ngang hoặc phóng to để xem toàn bộ sơ đồ ghế
        </p>

        {/* Scrollable + pinch-zoom seat grid container for 360px mobile */}
        <div
          className="overflow-x-auto pb-2"
          style={{ touchAction: 'pan-x pan-y pinch-zoom' }}
        >
          <div className="mx-auto min-w-[540px] max-w-3xl">
            <div
              aria-hidden="true"
              className="mb-2 flex items-center justify-between px-2 text-[11px] font-semibold text-emerald-800"
            >
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5">
                <LogOut className="h-3 w-3" />
                <span>Lối thoát hiểm (EXIT)</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5">
                <LogOut className="h-3 w-3" />
                <span>Lối thoát hiểm (EXIT)</span>
              </span>
            </div>

            <ScreenIndicator roomName={roomName} />

            <div role="group" aria-label="Sơ đồ ghế phòng chiếu" className="space-y-2 pt-5">
              {rows.map(({ rowLabel, seats: rowSeats }) => (
                <div key={rowLabel} className="flex items-center justify-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="w-6 shrink-0 text-center text-xs font-bold text-slate-500"
                  >
                    {rowLabel}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {rowSeats.map((seat, idx) => {
                      const prevSeat = idx > 0 ? rowSeats[idx - 1] : null;
                      const hasAisleBefore =
                        prevSeat && prevSeat.blockIndex !== seat.blockIndex;

                      return (
                        <div
                          key={seat.id}
                          className={hasAisleBefore ? 'ml-4 sm:ml-6' : undefined}
                        >
                          <SeatItem
                            seat={seat}
                            isSelected={selectedSet.has(seat.id)}
                            onToggle={onToggleSeat}
                          />
                        </div>
                      );
                    })}
                  </div>

                  <span
                    aria-hidden="true"
                    className="w-6 shrink-0 text-center text-xs font-bold text-slate-500"
                  >
                    {rowLabel}
                  </span>
                </div>
              ))}
            </div>

            <div
              aria-hidden="true"
              className="mt-5 flex items-center justify-end border-t border-dashed border-slate-200 pt-3 pr-2"
            >
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                <DoorOpen className="h-3.5 w-3.5 text-indigo-600" />
                <span>Cửa vào / Lối ra</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Legend outside horizontal scroll area */}
      <SeatLegend />
    </div>
  );
}
