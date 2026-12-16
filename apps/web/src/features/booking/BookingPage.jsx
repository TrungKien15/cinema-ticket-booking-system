import { Suspense, lazy, useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Clock, MapPin, Timer } from 'lucide-react';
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
  })),
);
const LazyCheckoutStep = lazy(() =>
  import('./checkout/CheckoutStep').then((m) => ({
    default: m.CheckoutStep,
  })),
);
const LazyPaymentStep = lazy(() =>
  import('./payment/PaymentStep').then((m) => ({
    default: m.PaymentStep,
  })),
);

function BookingStepFallback() {
  return (
    <div className="space-y-4 py-4">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-56 w-full" />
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
          className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Chọn suất chiếu khác</span>
        </Link>

        <div className="flex items-center gap-2">
          {countdown.isActive && !countdown.isExpired && (
            <div
              role="status"
              aria-label="Thời gian giữ ghế còn lại"
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold sm:text-sm',
                countdown.isUrgent
                  ? 'border-rose-300 bg-rose-50 text-rose-800'
                  : 'border-indigo-200 bg-indigo-50 text-indigo-800'
              )}
            >
              <Timer className="h-4 w-4" aria-hidden="true" />
              <span>Giữ ghế: {countdown.formatted}</span>
            </div>
          )}
          {showtime && <Badge variant="outline">{showtime.format}</Badge>}
        </div>
      </div>

      {/* Showtime info banner */}
      {showtime && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                {showtime.movieTitle}
              </h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 sm:text-sm">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  {showtime.cinemaName} • {showtime.roomName}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  {formatDateVN(showtime.startsAt)}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                  <Clock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  {formatTimeVN(showtime.startsAt)}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4-step progress indicator */}
      <nav aria-label="Tiến trình đặt vé" className="grid grid-cols-4 gap-2">
        {BOOKING_STEPS.map((step) => {
          const isCurrent = state.currentStep === step.id;
          const isCompleted = state.currentStep > step.id;
          return (
            <div
              key={step.id}
              aria-current={isCurrent ? 'step' : undefined}
              className={cn(
                'rounded-xl border px-3 py-2 text-center text-xs font-medium transition-colors sm:text-sm',
                isCurrent && 'border-indigo-600 bg-indigo-50 text-indigo-900 font-semibold',
                isCompleted && 'border-emerald-200 bg-emerald-50 text-emerald-900',
                !isCurrent && !isCompleted && 'border-slate-200 bg-white text-slate-500'
              )}
            >
              <span className="hidden sm:inline">{step.id}. </span>
              {step.label}
            </div>
          );
        })}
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
