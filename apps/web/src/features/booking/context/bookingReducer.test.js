import { describe, it, expect, beforeEach } from 'vitest';
import { BOOKING_ACTIONS } from './bookingActions';
import {
  bookingReducer,
  clearPersistedBookingState,
  createInitialBookingState,
  getBookingStorageKey,
  loadPersistedBookingState,
  savePersistedBookingState,
} from './bookingReducer';

const SEAT_A1 = {
  id: 'seat-a1',
  rowLabel: 'A',
  seatNumber: 1,
  seatCode: 'A1',
  seatType: 'standard',
  blockIndex: 0,
  status: 'available',
  isHeldByMe: false,
  priceVnd: 95000,
};

const SEAT_E5_OTHER_HELD = {
  id: 'seat-e5',
  rowLabel: 'E',
  seatNumber: 5,
  seatCode: 'E5',
  seatType: 'vip',
  blockIndex: 1,
  status: 'held',
  isHeldByMe: false,
  priceVnd: 120000,
};

const SEAT_E6_SOLD = {
  id: 'seat-e6',
  rowLabel: 'E',
  seatNumber: 6,
  seatCode: 'E6',
  seatType: 'vip',
  blockIndex: 1,
  status: 'sold',
  isHeldByMe: false,
  priceVnd: 120000,
};

describe('bookingReducer (Ng2.2)', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it('creates clean initial state without stored derived total fields', () => {
    const state = createInitialBookingState('showtime-1');
    expect(state).toEqual({
      showtimeId: 'showtime-1',
      currentStep: 1,
      selectedSeats: [],
      selectedCombos: [],
      customerInfo: null,
      holdToken: null,
      holdExpiresAt: null,
      clockOffsetMs: 0,
      bookingId: null,
      bookingCode: null,
      transactionCode: null,
      paymentAttemptId: null,
      paymentExpiresAt: null,
      lastSyncRemovedCodes: [],
      expiredOnRestore: false,
    });
    expect(state).not.toHaveProperty('seatTotal');
    expect(state).not.toHaveProperty('comboTotal');
    expect(state).not.toHaveProperty('grandTotal');
  });

  it('selects available seats and ignores sold or held-by-other seats', () => {
    let state = createInitialBookingState('showtime-1');
    state = bookingReducer(state, { type: BOOKING_ACTIONS.SELECT_SEAT, payload: SEAT_A1 });
    state = bookingReducer(state, { type: BOOKING_ACTIONS.SELECT_SEAT, payload: SEAT_E5_OTHER_HELD });
    state = bookingReducer(state, { type: BOOKING_ACTIONS.SELECT_SEAT, payload: SEAT_E6_SOLD });

    expect(state.selectedSeats).toHaveLength(1);
    expect(state.selectedSeats[0].seatCode).toBe('A1');
  });

  it('toggles seat selection cleanly on TOGGLE_SEAT and DESELECT_SEAT', () => {
    let state = createInitialBookingState('showtime-1');
    state = bookingReducer(state, { type: BOOKING_ACTIONS.TOGGLE_SEAT, payload: SEAT_A1 });
    expect(state.selectedSeats).toHaveLength(1);

    state = bookingReducer(state, { type: BOOKING_ACTIONS.TOGGLE_SEAT, payload: SEAT_A1 });
    expect(state.selectedSeats).toHaveLength(0);

    state = bookingReducer(state, { type: BOOKING_ACTIONS.SELECT_SEAT, payload: SEAT_A1 });
    state = bookingReducer(state, { type: BOOKING_ACTIONS.DESELECT_SEAT, payload: SEAT_A1.id });
    expect(state.selectedSeats).toHaveLength(0);
  });

  it('removes seats taken by others during SYNC_SEAT_STATUS while keeping seats with isHeldByMe=true', () => {
    const myHeldVip = {
      ...SEAT_E5_OTHER_HELD,
      isHeldByMe: true,
    };

    let state = createInitialBookingState('showtime-1');
    state = bookingReducer(state, { type: BOOKING_ACTIONS.SELECT_SEAT, payload: SEAT_A1 });
    state = bookingReducer(state, { type: BOOKING_ACTIONS.SELECT_SEAT, payload: myHeldVip });

    // Polling response: A1 was held by someone else, while E5 is held by ME (isHeldByMe: true)
    state = bookingReducer(state, {
      type: BOOKING_ACTIONS.SYNC_SEAT_STATUS,
      payload: {
        seats: [
          { ...SEAT_A1, status: 'held', isHeldByMe: false },
          { ...SEAT_E5_OTHER_HELD, status: 'held', isHeldByMe: true },
        ],
      },
    });

    expect(state.selectedSeats.map((s) => s.seatCode)).toEqual(['E5']);
    expect(state.lastSyncRemovedCodes).toEqual(['A1']);

    state = bookingReducer(state, { type: BOOKING_ACTIONS.CLEAR_SYNC_NOTICE });
    expect(state.lastSyncRemovedCodes).toEqual([]);
  });

  it('sets and clears hold token and booking identifiers cleanly', () => {
    let state = createInitialBookingState('showtime-1');
    state = bookingReducer(state, {
      type: BOOKING_ACTIONS.SET_HOLD_TOKEN,
      payload: { holdToken: 'tok-123', holdExpiresAt: '2026-12-10T10:15:00.000Z' },
    });
    state = bookingReducer(state, {
      type: BOOKING_ACTIONS.SET_BOOKING_CREATED,
      payload: { bookingId: 'bk-1', bookingCode: 'CB-2026-001' },
    });

    expect(state.holdToken).toBe('tok-123');
    expect(state.bookingId).toBe('bk-1');
    expect(state.bookingCode).toBe('CB-2026-001');

    state = bookingReducer(state, { type: BOOKING_ACTIONS.CLEAR_HOLD });
    expect(state.holdToken).toBeNull();
    expect(state.holdExpiresAt).toBeNull();
    expect(state.bookingId).toBeNull();
    expect(state.bookingCode).toBeNull();
  });

  it('updates and removes combo quantities cleanly', () => {
    let state = createInitialBookingState('showtime-1');
    state = bookingReducer(state, {
      type: BOOKING_ACTIONS.SET_COMBO_QTY,
      payload: { id: 'combo-1', name: 'Combo Bắp Nước', unitPriceVnd: 85000, quantity: 2 },
    });
    expect(state.selectedCombos).toHaveLength(1);
    expect(state.selectedCombos[0].quantity).toBe(2);

    state = bookingReducer(state, {
      type: BOOKING_ACTIONS.SET_COMBO_QTY,
      payload: { id: 'combo-1', name: 'Combo Bắp Nước', unitPriceVnd: 85000, quantity: 0 },
    });
    expect(state.selectedCombos).toHaveLength(0);
  });

  it('clears all selected combos on CLEAR_COMBOS while keeping selected seats and holdToken intact', () => {
    let state = createInitialBookingState('showtime-1');
    state = bookingReducer(state, { type: BOOKING_ACTIONS.SELECT_SEAT, payload: SEAT_A1 });
    state = bookingReducer(state, {
      type: BOOKING_ACTIONS.SET_HOLD_TOKEN,
      payload: { holdToken: 'tok-keep', holdExpiresAt: '2026-12-10T10:15:00.000Z' },
    });
    state = bookingReducer(state, {
      type: BOOKING_ACTIONS.SET_COMBO_QTY,
      payload: { id: 'combo-1', name: 'Combo Solo', unitPriceVnd: 85000, quantity: 2 },
    });

    state = bookingReducer(state, { type: BOOKING_ACTIONS.CLEAR_COMBOS });
    expect(state.selectedCombos).toEqual([]);
    expect(state.selectedSeats).toHaveLength(1);
    expect(state.holdToken).toBe('tok-keep');
  });

  it('clamps step navigation between 1 and 4 and resets state cleanly', () => {
    let state = createInitialBookingState('showtime-1');
    state = bookingReducer(state, { type: BOOKING_ACTIONS.PREV_STEP });
    expect(state.currentStep).toBe(1);

    state = bookingReducer(state, { type: BOOKING_ACTIONS.NEXT_STEP });
    expect(state.currentStep).toBe(2);

    state = bookingReducer(state, { type: BOOKING_ACTIONS.GO_TO_STEP, payload: 10 });
    expect(state.currentStep).toBe(4);

    state = bookingReducer(state, { type: BOOKING_ACTIONS.SELECT_SEAT, payload: SEAT_A1 });
    state = bookingReducer(state, { type: BOOKING_ACTIONS.RESET_BOOKING });
    expect(state).toEqual(createInitialBookingState('showtime-1'));
  });

  it('persists and restores valid sessionStorage state and discards expired holds on load', () => {
    const activeExpires = new Date(Date.now() + 120_000).toISOString();
    let state = createInitialBookingState('showtime-1');
    state = bookingReducer(state, { type: BOOKING_ACTIONS.SELECT_SEAT, payload: SEAT_A1 });
    state = bookingReducer(state, {
      type: BOOKING_ACTIONS.SET_HOLD_TOKEN,
      payload: { holdToken: 'tok-active', holdExpiresAt: activeExpires },
    });
    state = bookingReducer(state, { type: BOOKING_ACTIONS.NEXT_STEP });

    savePersistedBookingState('showtime-1', state);
    const restored = loadPersistedBookingState('showtime-1');
    expect(restored.expiredOnLoad).toBe(false);
    expect(restored.state.holdToken).toBe('tok-active');
    expect(restored.state.currentStep).toBe(2);
    expect(restored.state.selectedSeats).toHaveLength(1);

    // Expired hold triggers auto-clean
    const expiredState = {
      ...state,
      holdExpiresAt: new Date(Date.now() - 5000).toISOString(),
    };
    window.sessionStorage.setItem(getBookingStorageKey('showtime-1'), JSON.stringify(expiredState));

    const expiredLoad = loadPersistedBookingState('showtime-1');
    expect(expiredLoad.expiredOnLoad).toBe(true);
    expect(expiredLoad.state.selectedSeats).toEqual([]);
    expect(expiredLoad.state.holdToken).toBeNull();
    expect(window.sessionStorage.getItem(getBookingStorageKey('showtime-1'))).toBeNull();

    clearPersistedBookingState('showtime-1');
  });

  it('enforces MAX_SEATS_PER_BOOKING (8) cap on SELECT_SEAT and TOGGLE_SEAT', () => {
    let state = createInitialBookingState('showtime-1');
    for (let i = 1; i <= 10; i += 1) {
      state = bookingReducer(state, {
        type: BOOKING_ACTIONS.TOGGLE_SEAT,
        payload: {
          ...SEAT_A1,
          id: `seat-${i}`,
          seatNumber: i,
          seatCode: `A${i}`,
        },
      });
    }

    expect(state.selectedSeats).toHaveLength(8);
    expect(state.selectedSeats.map((s) => s.seatCode)).toEqual([
      'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8',
    ]);
  });

  it('clears stale payment intent fields when modifying seats or combos and locks PREV_STEP at Step 4 with transactionCode', () => {
    let state = createInitialBookingState('showtime-1');
    state = bookingReducer(state, { type: BOOKING_ACTIONS.SELECT_SEAT, payload: SEAT_A1 });
    state = bookingReducer(state, {
      type: BOOKING_ACTIONS.SET_PAYMENT_INTENT,
      payload: {
        transactionCode: 'pay-tx-1',
        paymentAttemptId: 'attempt-uuid-1',
        paymentExpiresAt: '2026-12-10T10:15:00.000Z',
      },
    });
    state = bookingReducer(state, { type: BOOKING_ACTIONS.GO_TO_STEP, payload: 4 });

    // Locked at Step 4 while payment intent is active
    state = bookingReducer(state, { type: BOOKING_ACTIONS.PREV_STEP });
    expect(state.currentStep).toBe(4);

    // Modifying combos clears stale payment intent
    state = bookingReducer(state, {
      type: BOOKING_ACTIONS.SET_COMBO_QTY,
      payload: { id: 'combo-solo', name: 'Combo Solo', unitPriceVnd: 85000, quantity: 1 },
    });
    expect(state.transactionCode).toBeNull();
    expect(state.paymentAttemptId).toBeNull();

    // Now PREV_STEP works again because transactionCode was cleared
    state = bookingReducer(state, { type: BOOKING_ACTIONS.PREV_STEP });
    expect(state.currentStep).toBe(3);
  });

  it('clears all selected seats, sync notices, and stale payment fields on CLEAR_SEATS', () => {
    let state = createInitialBookingState('showtime-1');
    state = bookingReducer(state, { type: BOOKING_ACTIONS.SELECT_SEAT, payload: SEAT_A1 });
    state = bookingReducer(state, {
      type: BOOKING_ACTIONS.SELECT_SEAT,
      payload: { ...SEAT_A1, id: 'seat-e1', rowLabel: 'E', seatCode: 'E1', seatType: 'vip', priceVnd: 120000 },
    });
    state = bookingReducer(state, {
      type: BOOKING_ACTIONS.SET_PAYMENT_INTENT,
      payload: {
        transactionCode: 'pay-tx-clear',
        paymentAttemptId: 'attempt-clear',
        paymentExpiresAt: '2026-12-10T10:15:00.000Z',
      },
    });

    state = bookingReducer(state, { type: BOOKING_ACTIONS.CLEAR_SEATS });
    expect(state.selectedSeats).toEqual([]);
    expect(state.lastSyncRemovedCodes).toEqual([]);
    expect(state.transactionCode).toBeNull();
    expect(state.paymentAttemptId).toBeNull();
  });
});
