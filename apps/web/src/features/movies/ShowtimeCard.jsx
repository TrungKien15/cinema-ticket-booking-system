import { Link } from 'react-router-dom';
import { Armchair, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { formatCurrencyVND, formatTimeVN } from '@/lib/utils';

export function ShowtimeCard({ showtime }) {
  const isSoldOut = showtime.availableSeats <= 0;

  if (isSoldOut) {
    return (
      <div
        aria-disabled="true"
        className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-100 p-3.5 text-slate-500 opacity-75"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-base font-bold">{formatTimeVN(showtime.startsAt)}</span>
          <Badge variant="secondary">{showtime.format}</Badge>
        </div>
        <p className="mt-1.5 text-xs">{showtime.roomName}</p>
        <p className="mt-2 text-xs font-semibold text-rose-700">Hết vé</p>
      </div>
    );
  }

  return (
    <Link
      to={`/booking/${showtime.id}`}
      className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs transition-all hover:border-indigo-500 hover:bg-indigo-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-1.5">
          <span className="text-lg font-bold text-slate-900 group-hover:text-indigo-700">
            {formatTimeVN(showtime.startsAt)}
          </span>
          {showtime.endsAt && (
            <span className="text-xs text-slate-500">– {formatTimeVN(showtime.endsAt)}</span>
          )}
        </div>
        <Badge variant={showtime.format === 'IMAX' ? 'default' : 'outline'}>
          {showtime.format}
        </Badge>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1 truncate">
          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span className="truncate">{showtime.roomName}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 font-medium text-emerald-700">
          <Armchair className="h-3.5 w-3.5" aria-hidden="true" />
          {showtime.availableSeats} ghế
        </span>
      </div>

      <p className="mt-2 text-xs font-semibold text-indigo-700">
        Từ {formatCurrencyVND(showtime.basePriceVnd)}
      </p>
    </Link>
  );
}
