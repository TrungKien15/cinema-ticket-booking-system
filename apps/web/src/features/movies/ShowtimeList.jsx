import { MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDateVN, getDateKeyVN } from '@/lib/utils';
import { ShowtimeCard } from './ShowtimeCard';

export function ShowtimeList({
  showtimes = [],
  cinemas = [],
  isLoading = false,
  onResetFilters,
}) {
  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }

  if (showtimes.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center space-y-3">
        <p className="text-sm font-medium text-slate-700">
          Không tìm thấy suất chiếu nào phù hợp với bộ lọc hiện tại.
        </p>
        {onResetFilters && (
          <Button type="button" variant="outline" size="sm" onClick={onResetFilters}>
            Đặt lại bộ lọc
          </Button>
        )}
      </div>
    );
  }

  const cinemaMap = new Map(cinemas.map((c) => [c.id, c]));

  // Group showtimes by cinema, then by VN date
  const groupedByCinema = [];
  const cinemaIndexMap = new Map();

  for (const st of showtimes) {
    if (!cinemaIndexMap.has(st.cinemaId)) {
      const cinemaInfo = cinemaMap.get(st.cinemaId);
      const group = {
        cinemaId: st.cinemaId,
        cinemaName: cinemaInfo?.name || st.cinemaName || 'Rạp chiếu phim',
        address: cinemaInfo?.address || '',
        datesMap: new Map(),
      };
      cinemaIndexMap.set(st.cinemaId, group);
      groupedByCinema.push(group);
    }

    const group = cinemaIndexMap.get(st.cinemaId);
    const dateKey = getDateKeyVN(st.startsAt);
    if (!group.datesMap.has(dateKey)) {
      group.datesMap.set(dateKey, []);
    }
    group.datesMap.get(dateKey).push(st);
  }

  return (
    <div className="space-y-5">
      {groupedByCinema.map((group) => (
        <div
          key={group.cinemaId}
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 space-y-4"
        >
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">{group.cinemaName}</h3>
            {group.address && (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-indigo-600" aria-hidden="true" />
                <span>{group.address}</span>
              </p>
            )}
          </div>

          <div className="space-y-4">
            {Array.from(group.datesMap.entries()).map(([dateKey, items]) => (
              <div key={dateKey} className="space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Ngày {formatDateVN(dateKey)}
                </h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                  {items.map((st) => (
                    <ShowtimeCard key={st.id} showtime={st} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
