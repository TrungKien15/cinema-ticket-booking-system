import { m } from 'motion/react';
import { Check, Clock, Heart, Star, X } from 'lucide-react';
import { SPRING_SNAPPY } from '@/components/motion';
import { cn, formatCurrencyVND } from '@/lib/utils';

const SEAT_TYPE_LABELS = {
  standard: 'Ghế thường',
  vip: 'Ghế VIP',
  couple: 'Ghế đôi',
};

export function SeatItem({ seat, isSelected = false, onToggle }) {
  const isSold = seat.status === 'sold';
  const isHeldByOther = seat.status === 'held' && !seat.isHeldByMe;
  const isDisabled = isSold || isHeldByOther;
  const isCouple = seat.seatType === 'couple';

  let stateClass =
    'bg-slate-200 hover:bg-indigo-200 text-slate-900 border-slate-400';

  if (isSold) {
    stateClass = 'bg-slate-700 text-slate-100 border-slate-800 cursor-not-allowed';
  } else if (isHeldByOther) {
    stateClass = 'bg-orange-600 text-white border-orange-700 cursor-not-allowed';
  } else if (isSelected) {
    stateClass =
      'bg-indigo-600 text-white border-indigo-800 ring-2 ring-indigo-300 hover:bg-indigo-700';
  } else if (seat.seatType === 'vip') {
    stateClass = 'bg-amber-200 hover:bg-amber-300 text-amber-950 border-amber-500';
  } else if (isCouple) {
    stateClass = 'bg-pink-200 hover:bg-pink-300 text-pink-950 border-pink-500';
  }

  const statusText = isSold
    ? 'đã bán'
    : isHeldByOther
      ? 'đang được giữ'
      : isSelected
        ? 'đang chọn'
        : 'trống';

  const typeLabel = SEAT_TYPE_LABELS[seat.seatType] || SEAT_TYPE_LABELS.standard;
  const formattedPrice = formatCurrencyVND(seat.priceVnd);
  const ariaLabel = `Ghế ${seat.seatCode}, ${typeLabel}, ${formattedPrice}, ${statusText}`;
  const tooltipText = !isDisabled ? `${seat.seatCode} · ${typeLabel} · ${formattedPrice}` : undefined;

  const visualStatus = isSold
    ? 'sold'
    : isHeldByOther
      ? 'held'
      : isSelected
        ? 'selected'
        : 'available';

  return (
    <m.button
      type="button"
      disabled={isDisabled}
      aria-label={ariaLabel}
      aria-pressed={isSelected}
      data-seat-code={seat.seatCode}
      data-seat-type={seat.seatType}
      data-seat-status={visualStatus}
      data-tooltip={tooltipText}
      onClick={() => !isDisabled && onToggle?.(seat)}
      whileTap={!isDisabled ? { scale: 0.9 } : undefined}
      animate={{ scale: isSelected ? 1.04 : 1 }}
      transition={SPRING_SNAPPY}
      className={cn(
        'relative inline-flex h-9 shrink-0 items-center justify-center gap-0.5 rounded-t-lg rounded-b-sm border text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1',
        isCouple ? 'w-[4.75rem] sm:w-[5.25rem]' : 'w-9 sm:w-10',
        !isDisabled &&
          'cursor-pointer md:after:pointer-events-none md:after:absolute md:after:-top-9 md:after:left-1/2 md:after:z-20 md:after:-translate-x-1/2 md:after:whitespace-nowrap md:after:rounded-md md:after:bg-slate-900 md:after:px-2 md:after:py-1 md:after:text-[11px] md:after:font-medium md:after:text-white md:after:opacity-0 md:after:shadow-md md:after:transition-opacity md:after:content-[attr(data-tooltip)] md:hover:after:opacity-100 md:focus-visible:after:opacity-100',
        stateClass
      )}
    >
      {isSold ? (
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      ) : isHeldByOther ? (
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      ) : isSelected ? (
        <>
          <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{seat.seatCode}</span>
        </>
      ) : seat.seatType === 'vip' ? (
        <>
          <Star className="h-2.5 w-2.5 shrink-0 fill-amber-700 text-amber-700" aria-hidden="true" />
          <span>{seat.seatCode}</span>
        </>
      ) : isCouple ? (
        <>
          <Heart className="h-3 w-3 shrink-0 fill-pink-700 text-pink-700" aria-hidden="true" />
          <span>{seat.seatCode}</span>
        </>
      ) : (
        <span>{seat.seatCode}</span>
      )}
    </m.button>
  );
}
