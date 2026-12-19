import { m } from 'motion/react';
import { MapPin } from 'lucide-react';
import { CINEMA_EASE } from '@/components/motion';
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
        <Skeleton className="h-28 w-full bg-white/10" />
        <Skeleton className="h-28 w-full bg-white/10" />
      </div>
    );
  }

  if (showtimes.length === 0) {
    return (
      <div className="space-y-3 rounded-2xl border border-dashed border-white/15 bg-[#11141C] px-6 py-10 text-center">
        <p className="text-sm font-medium text-slate-300">
          Không tìm thấy suất chiếu nào phù hợp với bộ lọc hiện tại
        </p>
        {onResetFilters && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onResetFilters}
            className="rounded-lg border-white/12 bg-[#1A1E28] text-[#EEF0F5] hover:bg-[#232836] hover:text-white"
          >
            Đặt lại bộ lọc
          </Button>
        )}
      </div>
    );
  }

  const cinemaMap = new Map(cinemas.map((c) => [c.id, c]));

  // Group showtimes by cinema, then by VN date (Confero Venue -> Agenda pattern)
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
          className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#11141C] p-4 sm:p-5"
        >
          <div className="border-b border-white/[0.08] pb-3">
            <h3 className="text-base font-semibold text-[#EEF0F5] sm:text-lg">{group.cinemaName}</h3>
            {group.address && (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span>{group.address}</span>
              </p>
            )}
          </div>

          <div className="space-y-4">
            {Array.from(group.datesMap.entries()).map(([dateKey, items]) => (
              <div key={dateKey} className="space-y-2.5">
                <h4 className="text-xs font-medium text-slate-400 tabular-nums">
                  Ngày {formatDateVN(dateKey)}
                </h4>
                <div
                  key={items.map((st) => st.id).join(',')}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
                >
                  {items.map((st, idx) => (
                    <m.div
                      key={st.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.2,
                        delay: Math.min(idx, 12) * 0.03,
                        ease: CINEMA_EASE,
                      }}
                      whileTap={{ scale: 0.98 }}
                    >
                      <ShowtimeCard showtime={st} />
                    </m.div>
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
