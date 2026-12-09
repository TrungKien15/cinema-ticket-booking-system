import { useCallback, useEffect, useMemo, useReducer } from 'react';
import { BookingContext } from './bookingContext';
import {
  bookingReducer,
  clearPersistedBookingState,
  loadPersistedBookingState,
  savePersistedBookingState,
} from './bookingReducer';
import { BOOKING_ACTIONS } from './bookingActions';

export function BookingProvider({ showtimeId, children }) {
  const [state, dispatch] = useReducer(bookingReducer, showtimeId, (id) => {
    return loadPersistedBookingState(id).state;
  });

  useEffect(() => {
    savePersistedBookingState(showtimeId, state);
  }, [showtimeId, state]);

  const dismissExpiredOnLoad = useCallback(() => {
    dispatch({ type: BOOKING_ACTIONS.DISMISS_EXPIRED_NOTICE });
  }, []);

  const clearBookingSession = useCallback(() => {
    clearPersistedBookingState(showtimeId);
    dispatch({ type: BOOKING_ACTIONS.RESET_BOOKING, payload: { showtimeId } });
  }, [showtimeId]);

  const selectedSeatIds = useMemo(
    () => state.selectedSeats.map((s) => s.id),
    [state.selectedSeats]
  );

  const seatTotal = useMemo(
    () => state.selectedSeats.reduce((sum, s) => sum + (Number(s.priceVnd) || 0), 0),
    [state.selectedSeats]
  );

  const comboTotal = useMemo(
    () =>
      state.selectedCombos.reduce(
        (sum, c) => sum + (Number(c.unitPriceVnd) || 0) * (Number(c.quantity) || 0),
        0
      ),
    [state.selectedCombos]
  );

  const grandTotal = useMemo(() => seatTotal + comboTotal, [seatTotal, comboTotal]);

  const value = useMemo(
    () => ({
      state,
      dispatch,
      selectedSeatIds,
      seatTotal,
      comboTotal,
      grandTotal,
      expiredOnLoad: state.expiredOnRestore,
      dismissExpiredOnLoad,
      clearBookingSession,
    }),
    [
      state,
      selectedSeatIds,
      seatTotal,
      comboTotal,
      grandTotal,
      dismissExpiredOnLoad,
      clearBookingSession,
    ]
  );

  return <BookingContext.Provider value={value}>{children}</BookingContext.Provider>;
}
