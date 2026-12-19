import { Fragment, Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Check, Clock, MapPin, Timer } from 'lucide-react';
import { releaseSeats } from '@/api/bookingApi';
import { useShowtime } from '@/api/showtimeApi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useCountdown } from '@/hooks/useCountdown';
import { cn, formatDateVN, formatTimeVN } from '@/lib/utils';
import { BookingNavigationGuard } from './BookingNavigationGuard';
import { BookingProvider } from './context/BookingProvider';
import { useBooking } from './context/bookingContext';
import { SeatSelectionStep } from './seat-selection/SeatSelectionStep';

const LazyComboSelectionStep = lazy(() =>
  import('./combo-selection/ComboSelectionStep').then((m) => ({
    default: m.ComboSelectionStep,
  }))
);
const LazyCheckoutStep = lazy(() =>
  import('./checkout/CheckoutStep').then((m) => ({
    default: m.CheckoutStep,
  }))
);
const LazyPaymentStep = lazy(() =>
  import('./payment/PaymentStep').then((m) => ({
    default: m.PaymentStep,
  }))
);

function BookingStepFallback() {
  return (
    <div className="space-y-4 py-4">
      <Skeleton className="h-8 w-64 bg-white/10" />
      <Skeleton className="h-56 w-full bg-white/10" />
    </div>
  );
}

const BOOKING_STEPS = [
  { id: 1, label: 'Chọn ghế' },
  { id: 2, label: 'Bắp nước' },
  { id: 3, label: 'Thông tin' },
  { id: 4, label: 'Thanh toán' },
];

function BookingFlowContent() {
  const queryClient = useQueryClient();
  const {
    state,
    expiredOnLoad,
    dismissExpiredOnLoad,
    clearBookingSession,
  } = useBooking();
  const [holdExpiredNow, setHoldExpiredNow] = useState(false);

  const { data: showtime, isLoading: showtimeLoading } = useShowtime(state.showtimeId);

  const handleHoldExpire = useCallback(() => {
    setHoldExpiredNow(true);
    clearBookingSession();
    if (state.showtimeId) {
      queryClient.invalidateQueries({
        queryKey: ['showtime-seats', state.showtimeId],
      });
    }
  }, [clearBookingSession, queryClient, state.showtimeId]);

  const activeExpiresAt =
    state.currentStep === 4 && state.paymentExpiresAt
      ? state.paymentExpiresAt
      : state.holdExpiresAt;

  const countdown = useCountdown(activeExpiresAt, {
    onExpire: handleHoldExpire,
    clockOffsetMs: state.clockOffsetMs,
  });

  useEffect(() => {
    if (typeof document === 'undefined') {
      return undefined;
    }

    const originalTitle = document.title;
    if (countdown.isActive && !countdown.isExpired) {
      const currentStepMeta =
        BOOKING_STEPS.find((s) => s.id === state.currentStep) || BOOKING_STEPS[0];
      const titleSuffix = showtime?.movieTitle || 'Đặt vé';
      document.title = `(${countdown.formatted}) ${currentStepMeta.label} — ${titleSuffix}`;
    }

    return () => {
      document.title = originalTitle;
    };
  }, [countdown.formatted, countdown.isActive, countdown.isExpired, showtime?.movieTitle, state.currentStep]);

  const isExpiredDialogOpen = holdExpiredNow || expiredOnLoad;

  const handleAcknowledgeExpired = () => {
    setHoldExpiredNow(false);
    dismissExpiredOnLoad();
  };

  const handleConfirmLeave = async () => {
    if (state.holdToken) {
      await releaseSeats({
        showtimeId: state.showtimeId,
        holdToken: state.holdToken,
      }).catch(() => {});
    }
    clearBookingSession();
  };

  const shouldBlockNavigation =
    Boolean(state.holdToken) || (state.currentStep > 1 && state.selectedSeats.length > 0);

  return (
    <div className="space-y-6">
      <BookingNavigationGuard
        shouldBlock={shouldBlockNavigation}
        onConfirmLeave={handleConfirmLeave}
      />

      <Dialog open={isExpiredDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hết thời gian giữ ghế</DialogTitle>
            <DialogDescription>
              Thời gian giữ ghế của bạn đã kết thúc. Hệ thống đã giải phóng ghế để khách hàng khác
              có thể đặt. Vui lòng chọn lại ghế mới.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={handleAcknowledgeExpired}>Chọn lại ghế</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={showtime?.movieId ? `/movies/${showtime.movieId}` : '/movies'}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white hover:underline"
        >
          <ArrowLeft className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <span>Chọn suất chiếu khác</span>
        </Link>

        <div className="flex items-center gap-2">
          {countdown.isActive && !countdown.isExpired && (
            <div
              role="status"
              aria-label="Thời gian giữ ghế còn lại"
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 font-mono text-xs font-medium tabular-nums sm:text-sm',
                countdown.isUrgent
                  ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                  : 'border-amber-400/35 bg-amber-500/10 text-amber-200'
              )}
            >
              <Timer className="h-4 w-4" aria-hidden="true" />
              <span>Giữ ghế: {countdown.formatted}</span>
            </div>
          )}
          {showtime && (
            <Badge
              variant="outline"
              className="rounded-md border-white/15 bg-white/[0.05] font-normal text-slate-200"
            >
              {showtime.format}
            </Badge>
          )}
        </div>
      </div>

      {/* Showtime info banner */}
      {showtime && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#11141C] p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h1 className="text-xl font-semibold text-[#EEF0F5] sm:text-2xl">
                {showtime.movieTitle}
              </h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 tabular-nums sm:text-sm">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  {showtime.cinemaName} • {showtime.roomName}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  {formatDateVN(showtime.startsAt)}
                </span>
                <span className="inline-flex items-center gap-1 font-mono font-medium text-[#EEF0F5]">
                  <Clock className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  {formatTimeVN(showtime.startsAt)}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4-step connected progress indicator */}
      <nav aria-label="Tiến trình đặt vé">
        <ol className="flex items-center gap-1 sm:gap-2">
          {BOOKING_STEPS.map((step, index) => {
            const isCurrent = state.currentStep === step.id;
            const isCompleted = state.currentStep > step.id;
            const isLast = index === BOOKING_STEPS.length - 1;

            return (
              <Fragment key={step.id}>
                <li
                  aria-current={isCurrent ? 'step' : undefined}
                  className={cn(
                    'flex min-w-0 flex-1 items-center justify-center gap-1 rounded-lg border px-1.5 py-2 text-center text-[11px] font-medium transition-colors sm:px-3 sm:text-sm',
                    isCurrent && 'border-rose-500/70 bg-rose-500/12 text-white',
                    isCompleted && 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
                    !isCurrent && !isCompleted && 'border-white/[0.08] bg-[#11141C] text-slate-400'
                  )}
                >
                  {isCompleted && (
                    <Check
                      className="hidden h-3.5 w-3.5 shrink-0 text-emerald-400 sm:inline"
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate tabular-nums">
                    <span className="hidden sm:inline">{step.id}. </span>
                    {step.label}
                  </span>
                </li>

                {!isLast && (
                  <li
                    aria-hidden="true"
                    className="flex shrink-0 items-center"
                    data-step-connector={isCompleted ? 'completed' : 'pending'}
                  >
                    <span
                      className={cn(
                        'h-0.5 w-2 rounded-full transition-colors sm:w-5 md:w-8',
                        isCompleted ? 'bg-emerald-400/70' : 'bg-white/10'
                      )}
                    />
                  </li>
                )}
              </Fragment>
            );
          })}
        </ol>
      </nav>

      {state.currentStep === 1 && (
        <SeatSelectionStep
          showtime={showtime}
          showtimeLoading={showtimeLoading}
          onHoldExpired={handleHoldExpire}
        />
      )}

      {state.currentStep >= 2 && (
        <Suspense fallback={<BookingStepFallback />}>
          {state.currentStep === 2 && <LazyComboSelectionStep />}

          {state.currentStep === 3 && <LazyCheckoutStep onHoldExpired={handleHoldExpire} />}

          {state.currentStep >= 4 && (
            <LazyPaymentStep
              showtime={showtime}
              onHoldExpired={handleHoldExpire}
              onCancelSession={handleConfirmLeave}
            />
          )}
        </Suspense>
      )}
    </div>
  );
}

export function BookingPage() {
  const { showtimeId } = useParams();

  return (
    <BookingProvider key={showtimeId} showtimeId={showtimeId}>
      <BookingFlowContent />
    </BookingProvider>
  );
}
