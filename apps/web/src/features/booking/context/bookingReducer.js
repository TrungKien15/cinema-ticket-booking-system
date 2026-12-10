import { isSeatOccupiedOnServer } from '../seat-selection/seatUtils';
import { BOOKING_ACTIONS } from './bookingActions';

export function createInitialBookingState(showtimeId = null) {
  return {
    showtimeId,
    currentStep: 1,
    selectedSeats: [],
    selectedCombos: [],
    customerInfo: null,
    holdToken: null,
    holdExpiresAt: null,
    bookingId: null,
    bookingCode: null,
    lastSyncRemovedCodes: [],
    expiredOnRestore: false,
  };
}

function normalizeSelectedSeat(seat) {
  return {
    id: seat.id,
    rowLabel: seat.rowLabel,
    seatNumber: seat.seatNumber,
    seatCode: seat.seatCode,
    seatType: seat.seatType,
    blockIndex: seat.blockIndex ?? 0,
    priceVnd: Number(seat.priceVnd) || 0,
  };
}

function clampStep(step) {
  return Math.max(1, Math.min(4, Number(step) || 1));
}

export function bookingReducer(state, action) {
  switch (action.type) {
    case BOOKING_ACTIONS.SELECT_SEAT: {
      const seat = action.payload;
      if (!seat || isSeatOccupiedOnServer(seat)) {
        return state;
      }
      if (state.selectedSeats.some((s) => s.id === seat.id)) {
        return state;
      }
      return {
        ...state,
        selectedSeats: [...state.selectedSeats, normalizeSelectedSeat(seat)],
      };
    }

    case BOOKING_ACTIONS.DESELECT_SEAT: {
      const seatId = typeof action.payload === 'string' ? action.payload : action.payload?.id;
      if (!seatId) {
        return state;
      }
      if (!state.selectedSeats.some((s) => s.id === seatId)) {
        return state;
      }
      return {
        ...state,
        selectedSeats: state.selectedSeats.filter((s) => s.id !== seatId),
      };
    }

    case BOOKING_ACTIONS.TOGGLE_SEAT: {
      const seat = action.payload;
      if (!seat) {
        return state;
      }
      const alreadySelected = state.selectedSeats.some((s) => s.id === seat.id);
      if (alreadySelected) {
        return {
          ...state,
          selectedSeats: state.selectedSeats.filter((s) => s.id !== seat.id),
        };
      }
      if (isSeatOccupiedOnServer(seat)) {
        return state;
      }
      return {
        ...state,
        selectedSeats: [...state.selectedSeats, normalizeSelectedSeat(seat)],
      };
    }

    case BOOKING_ACTIONS.SYNC_SEAT_STATUS: {
      const serverSeats = action.payload?.seats;
      if (!Array.isArray(serverSeats) || serverSeats.length === 0 || state.selectedSeats.length === 0) {
        return state;
      }

      const seatMap = new Map(serverSeats.map((s) => [s.id, s]));
      const nextSelected = [];
      const removedCodes = [];

      for (const selected of state.selectedSeats) {
        const latest = seatMap.get(selected.id);
        if (!latest) {
          nextSelected.push(selected);
          continue;
        }
        // Keep seats that are available OR held by the current user's holdToken
        if (isSeatOccupiedOnServer(latest)) {
          removedCodes.push(selected.seatCode || latest.seatCode);
        } else {
          nextSelected.push(normalizeSelectedSeat(latest));
        }
      }

      if (removedCodes.length === 0) {
        return state;
      }

      return {
        ...state,
        selectedSeats: nextSelected,
        lastSyncRemovedCodes: removedCodes,
      };
    }

    case BOOKING_ACTIONS.CLEAR_SYNC_NOTICE: {
      if (state.lastSyncRemovedCodes.length === 0) {
        return state;
      }
      return {
        ...state,
        lastSyncRemovedCodes: [],
      };
    }

    case BOOKING_ACTIONS.DISMISS_EXPIRED_NOTICE: {
      if (!state.expiredOnRestore) {
        return state;
      }
      return {
        ...state,
        expiredOnRestore: false,
      };
    }

    case BOOKING_ACTIONS.SET_HOLD_TOKEN: {
      const { holdToken = null, holdExpiresAt = null } = action.payload || {};
      return {
        ...state,
        holdToken,
        holdExpiresAt,
      };
    }

    case BOOKING_ACTIONS.CLEAR_HOLD: {
      return {
        ...state,
        holdToken: null,
        holdExpiresAt: null,
        bookingId: null,
        bookingCode: null,
      };
    }

    case BOOKING_ACTIONS.SET_COMBO_QTY: {
      const { id, name, unitPriceVnd, quantity } = action.payload || {};
      if (!id) return state;

      const qty = Math.max(0, Math.floor(Number(quantity) || 0));
      const withoutTarget = state.selectedCombos.filter((c) => c.id !== id);
      if (qty === 0) {
        return {
          ...state,
          selectedCombos: withoutTarget,
        };
      }

      return {
        ...state,
        selectedCombos: [
          ...withoutTarget,
          {
            id,
            name: name || '',
            unitPriceVnd: Number(unitPriceVnd) || 0,
            quantity: qty,
          },
        ],
      };
    }

    case BOOKING_ACTIONS.CLEAR_COMBOS: {
      if (state.selectedCombos.length === 0) {
        return state;
      }
      return {
        ...state,
        selectedCombos: [],
      };
    }

    case BOOKING_ACTIONS.SET_CUSTOMER_INFO: {
      return {
        ...state,
        customerInfo: action.payload || null,
      };
    }

    case BOOKING_ACTIONS.SET_BOOKING_CREATED: {
      const { bookingId = null, bookingCode = null } = action.payload || {};
      return {
        ...state,
        bookingId,
        bookingCode,
      };
    }

    case BOOKING_ACTIONS.NEXT_STEP: {
      return {
        ...state,
        currentStep: clampStep(state.currentStep + 1),
      };
    }

    case BOOKING_ACTIONS.PREV_STEP: {
      return {
        ...state,
        currentStep: clampStep(state.currentStep - 1),
      };
    }

    case BOOKING_ACTIONS.GO_TO_STEP: {
      return {
        ...state,
        currentStep: clampStep(action.payload),
      };
    }

    case BOOKING_ACTIONS.RESET_BOOKING: {
      return createInitialBookingState(action.payload?.showtimeId ?? state.showtimeId);
    }

    default:
      return state;
  }
}

export function getBookingStorageKey(showtimeId) {
  return `booking_${showtimeId}`;
}

export function loadPersistedBookingState(showtimeId) {
  const fresh = createInitialBookingState(showtimeId);
  if (!showtimeId || typeof window === 'undefined' || !window.sessionStorage) {
    return { state: fresh, expiredOnLoad: false };
  }

  try {
    const raw = window.sessionStorage.getItem(getBookingStorageKey(showtimeId));
    if (!raw) {
      return { state: fresh, expiredOnLoad: false };
    }

    const parsed = JSON.parse(raw);
    if (!parsed || parsed.showtimeId !== showtimeId) {
      return { state: fresh, expiredOnLoad: false };
    }

    if (parsed.holdExpiresAt) {
      const expiresMs = Date.parse(parsed.holdExpiresAt);
      if (!Number.isFinite(expiresMs) || Date.now() >= expiresMs) {
        window.sessionStorage.removeItem(getBookingStorageKey(showtimeId));
        return {
          state: { ...fresh, expiredOnRestore: true },
          expiredOnLoad: true,
        };
      }
    }

    return {
      state: {
        ...fresh,
        ...parsed,
        selectedSeats: Array.isArray(parsed.selectedSeats) ? parsed.selectedSeats : [],
        selectedCombos: Array.isArray(parsed.selectedCombos) ? parsed.selectedCombos : [],
        currentStep: clampStep(parsed.currentStep),
        lastSyncRemovedCodes: [],
      },
      expiredOnLoad: false,
    };
  } catch {
    return { state: fresh, expiredOnLoad: false };
  }
}

export function savePersistedBookingState(showtimeId, state) {
  if (!showtimeId || typeof window === 'undefined' || !window.sessionStorage) {
    return;
  }

  try {
    const key = getBookingStorageKey(showtimeId);
    const hasProgress =
      state.selectedSeats.length > 0 ||
      state.selectedCombos.length > 0 ||
      Boolean(state.holdToken) ||
      Boolean(state.bookingId) ||
      state.currentStep > 1;

    if (!hasProgress) {
      window.sessionStorage.removeItem(key);
      return;
    }

    window.sessionStorage.setItem(
      key,
      JSON.stringify({
        showtimeId: state.showtimeId,
        currentStep: state.currentStep,
        selectedSeats: state.selectedSeats,
        selectedCombos: state.selectedCombos,
        customerInfo: state.customerInfo,
        holdToken: state.holdToken,
        holdExpiresAt: state.holdExpiresAt,
        bookingId: state.bookingId,
        bookingCode: state.bookingCode,
      })
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function clearPersistedBookingState(showtimeId) {
  if (!showtimeId || typeof window === 'undefined' || !window.sessionStorage) {
    return;
  }
  try {
    window.sessionStorage.removeItem(getBookingStorageKey(showtimeId));
  } catch {
    // Ignore storage errors
  }
}
