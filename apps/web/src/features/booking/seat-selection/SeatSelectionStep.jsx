import { useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, X } from 'lucide-react';
import { MAX_SEATS_PER_BOOKING } from '@cinema/shared';
import { isHoldExpiredError, releaseSeats, useHoldSeats } from '@/api/bookingApi';
import { useShowtimeSeats } from '@/api/showtimeApi';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AuthContext } from '@/features/auth/AuthContext';
import { BOOKING_ACTIONS } from '../context/bookingActions';
import { useBooking } from '../context/bookingContext';
import { SeatMap } from './SeatMap';
import { SeatSummary } from './SeatSummary';
import { validateSeatSelection } from './seatUtils';

const SEAT_POLL_INTERVAL_MS = 10_000;

export function SeatSelectionStep({ showtime, showtimeLoading, onHoldExpired }) {
  const queryClient = useQueryClient();
  const { state, dispatch, selectedSeatIds, seatTotal } = useBooking();
  const auth = useContext(AuthContext) || {
    isAuthenticated: false,
    accessToken: null,
  };
  const [holdError, setHoldError] = useState(null);
  const [maxSeatsNotice, setMaxSeatsNotice] = useState(false);

  const isSeatStep = state.currentStep === 1;
  const { data: seatsData, isLoading: seatsLoading } = useShowtimeSeats(state.showtimeId, {
    holdToken: state.holdToken,
    enabled: Boolean(state.showtimeId),
    refetchInterval: isSeatStep ? SEAT_POLL_INTERVAL_MS : false,
  });

  const holdMutation = useHoldSeats();
  const seats = useMemo(() => seatsData?.seats ?? [], [seatsData]);

  // Reconcile local Flux selections against latest polled seat status
  useEffect(() => {
    if (isSeatStep && seats.length > 0) {
      dispatch({
        type: BOOKING_ACTIONS.SYNC_SEAT_STATUS,
        payload: { seats },
      });
    }
  }, [dispatch, isSeatStep, seats]);

  const loneValidation = useMemo(
    () => validateSeatSelection(seats, selectedSeatIds),
    [seats, selectedSeatIds]
  );

  const handleToggleSeat = (seat) => {
    setHoldError(null);
    if (state.lastSyncRemovedCodes.length > 0) {
      dispatch({ type: BOOKING_ACTIONS.CLEAR_SYNC_NOTICE });
    }

    const isAdding = !selectedSeatIds.includes(seat.id);
    if (isAdding && selectedSeatIds.length >= MAX_SEATS_PER_BOOKING) {
      setMaxSeatsNotice(true);
      return;
    }

    setMaxSeatsNotice(false);
    dispatch({ type: BOOKING_ACTIONS.TOGGLE_SEAT, payload: seat });
  };

  const handleDismissSyncNotice = () => {
    dispatch({ type: BOOKING_ACTIONS.CLEAR_SYNC_NOTICE });
  };

  const handleClearSeats = () => {
    setHoldError(null);
    setMaxSeatsNotice(false);
    dispatch({ type: BOOKING_ACTIONS.CLEAR_SEATS });

    if (state.holdToken) {
      const tokenToRelease = state.holdToken;
      dispatch({ type: BOOKING_ACTIONS.CLEAR_HOLD });
      releaseSeats({
        showtimeId: state.showtimeId,
        holdToken: tokenToRelease,
      })
        .catch(() => {})
        .finally(() => {
          if (state.showtimeId) {
            queryClient.invalidateQueries({
              queryKey: ['showtime-seats', state.showtimeId],
            });
          }
        });
    }
  };

  const handleContinue = async () => {
    if (state.selectedSeats.length === 0 || !loneValidation.valid) {
      return;
    }

    setHoldError(null);
    try {
      const result = await holdMutation.mutateAsync({
        showtimeId: state.showtimeId,
        seatIds: selectedSeatIds,
        holdToken: state.holdToken,
        accessToken: auth.isAuthenticated ? auth.accessToken : null,
      });

      dispatch({
        type: BOOKING_ACTIONS.SET_HOLD_TOKEN,
        payload: {
          holdToken: result.holdToken,
          holdExpiresAt: result.expiresAt,
          ...(result.bookingId ? { bookingId: result.bookingId } : {}),
          ...(result.bookingCode ? { bookingCode: result.bookingCode } : {}),
          ...(result.clockOffsetMs ? { clockOffsetMs: result.clockOffsetMs } : {}),
        },
      });
      dispatch({ type: BOOKING_ACTIONS.NEXT_STEP });
    } catch (err) {
      if (isHoldExpiredError(err)) {
        onHoldExpired?.();
        return;
      }

      setHoldError(
        err?.message ||
          'Một hoặc nhiều ghế bạn chọn vừa có người đặt. Vui lòng kiểm tra lại sơ đồ ghế.'
      );
      queryClient.invalidateQueries({
        queryKey: ['showtime-seats', state.showtimeId],
      });
    }
  };

  return (
    <div className="space-y-4">
      {state.lastSyncRemovedCodes.length > 0 && (
        <Alert variant="warning" role="status">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="flex-1">
            <AlertTitle>Trạng thái ghế đã cập nhật</AlertTitle>
            <AlertDescription>
              Ghế {state.lastSyncRemovedCodes.join(', ')} vừa được người khác giữ hoặc đặt và đã
              được bỏ khỏi lựa chọn của bạn.
            </AlertDescription>
          </div>
          <button
            type="button"
            onClick={handleDismissSyncNotice}
            aria-label="Đóng thông báo cập nhật ghế"
            className="rounded-md p-1 text-amber-900/70 hover:bg-amber-200/60 hover:text-amber-950"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </Alert>
      )}

      {maxSeatsNotice && (
        <Alert variant="warning" role="status">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="flex-1">
            <AlertTitle>Giới hạn số ghế</AlertTitle>
            <AlertDescription>
              Mỗi lần đặt chỉ chọn tối đa {MAX_SEATS_PER_BOOKING} ghế. Vui lòng bỏ bớt ghế nếu muốn
              chọn vị trí khác.
            </AlertDescription>
          </div>
          <button
            type="button"
            onClick={() => setMaxSeatsNotice(false)}
            aria-label="Đóng thông báo giới hạn ghế"
            className="rounded-md p-1 text-amber-900/70 hover:bg-amber-200/60 hover:text-amber-950"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <SeatMap
          seats={seats}
          selectedSeatIds={selectedSeatIds}
          onToggleSeat={handleToggleSeat}
          roomName={seatsData?.roomName || showtime?.roomName}
          isLoading={showtimeLoading || seatsLoading}
        />

        <SeatSummary
          selectedSeats={state.selectedSeats}
          seatTotal={seatTotal}
          loneValidation={loneValidation}
          holdError={holdError}
          isHolding={holdMutation.isPending}
          onClearSeats={handleClearSeats}
          onContinue={handleContinue}
        />
      </div>
    </div>
  );
}
