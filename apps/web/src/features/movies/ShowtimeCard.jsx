import { Link } from 'react-router';
import { Armchair, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { formatCurrencyVND, formatTimeVN } from '@/lib/utils';

export function ShowtimeCard({ showtime }) {
  const isSoldOut = showtime.availableSeats <= 0;

  if (isSoldOut) {
    return (
      <div
        aria-disabled="true"
        className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-slate-500 opacity-75"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-base font-medium tabular-nums">
            {formatTimeVN(showtime.startsAt)}
          </span>
          <Badge variant="secondary" className="rounded-md border-white/10 bg-white/[0.06] text-slate-400">
            {showtime.format}
          </Badge>
        </div>
        <p className="mt-1.5 text-xs">{showtime.roomName}</p>
        <p className="mt-2 text-xs font-medium text-rose-400">Hết vé</p>
      </div>
    );
  }

  return (
    <Link
      to={`/booking/${showtime.id}`}
      className="group flex flex-col justify-between rounded-xl border border-white/10 bg-[#0B0D14] p-3.5 transition-colors duration-150 hover:border-rose-500/60 hover:bg-[#1A1E28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
          <span className="text-base font-semibold text-[#EEF0F5] group-hover:text-white">
            {formatTimeVN(showtime.startsAt)}
          </span>
          {showtime.endsAt && (
            <span className="text-xs text-slate-400">– {formatTimeVN(showtime.endsAt)}</span>
          )}
        </div>
        <Badge
          variant="outline"
          className={
            showtime.format === 'IMAX'
              ? 'rounded-md border-amber-400/30 bg-amber-500/15 text-amber-200'
              : 'rounded-md border-white/12 bg-white/[0.05] font-normal text-slate-300'
          }
        >
          {showtime.format}
        </Badge>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1 truncate">
          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span className="truncate">{showtime.roomName}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 font-medium text-emerald-400 tabular-nums">
          <Armchair className="h-3.5 w-3.5" aria-hidden="true" />
          {showtime.availableSeats} ghế
        </span>
      </div>

      {showtime.minPriceVnd && (
        <p className="mt-2 font-mono text-xs font-medium text-slate-200 tabular-nums">Từ {formatCurrencyVND(showtime.minPriceVnd)}</p>
      )}
    </Link>
  );
}
