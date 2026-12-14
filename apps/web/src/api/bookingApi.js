import { useMutation, useQueryClient } from '@tanstack/react-query';
import { USE_MOCK, apiRequest } from './client';

export const DEFAULT_HOLD_DURATION_MS = 10 * 60 * 1000;
export const DEFAULT_PAYMENT_DURATION_MS = 15 * 60 * 1000;

export function isHoldExpiredError(err) {
  return (
    err?.status === 410 ||
    err?.code === 'HOLD_EXPIRED' ||
    err?.code === 'PAYMENT_INTENT_EXPIRED'
  );
}

function buildMockHoldResponse(seatIds = [], existingHoldToken = null) {
  const randomTag = Math.random().toString(36).slice(2, 10);
  return {
    bookingId: `mock-bk-${randomTag}`,
    bookingCode: `CIN${randomTag.slice(0, 6).toUpperCase()}`,
    holdToken: existingHoldToken || `mock-hold-${randomTag}`,
    expiresAt: new Date(Date.now() + DEFAULT_HOLD_DURATION_MS).toISOString(),
    heldSeatIds: seatIds,
  };
}

function buildMockBookingResponse({ bookingId, bookingCode, holdToken, customerInfo }) {
  const randomTag = Math.random().toString(36).slice(2, 10);
  const resolvedBookingId = bookingId || `mock-bk-${randomTag}`;
  const expiresAt = new Date(Date.now() + DEFAULT_PAYMENT_DURATION_MS).toISOString();
  return {
    bookingId: resolvedBookingId,
    bookingCode: bookingCode || `CIN${randomTag.slice(0, 6).toUpperCase()}`,
    holdToken,
    status: 'pending',
    holdExpiresAt: expiresAt,
    payment: {
      bookingId: resolvedBookingId,
      transactionCode: `mock-tx-${randomTag}`,
      status: 'pending',
      expiresAt,
    },
    customerInfo,
  };
}

export async function holdSeats({
  showtimeId,
  seatIds,
  holdToken = null,
  accessToken = null,
}) {
  if (USE_MOCK) {
    return buildMockHoldResponse(seatIds, holdToken);
  }

  try {
    const res = await apiRequest('/bookings/hold', {
      method: 'POST',
      ...(accessToken ? { accessToken } : {}),
      body: JSON.stringify({
        showtimeId,
        seatIds,
        ...(holdToken ? { holdToken } : {}),
      }),
    });
    const data = res?.data ?? res;
    const serverTimeMs = data?.serverTime ? Date.parse(data.serverTime) : NaN;
    const clockOffsetMs = Number.isFinite(serverTimeMs) ? serverTimeMs - Date.now() : 0;

    return {
      holdToken: data.holdToken ?? data.hold_token,
      expiresAt: data.expiresAt ?? data.expires_at,
      heldSeatIds: data.heldSeatIds ?? data.held_seat_ids ?? seatIds,
      ...(data.bookingId ? { bookingId: data.bookingId } : {}),
      ...(data.bookingCode ? { bookingCode: data.bookingCode } : {}),
      ...(clockOffsetMs !== 0 ? { clockOffsetMs } : {}),
    };
  } catch (err) {
    if (
      !err?.status &&
      import.meta.env.DEV &&
      import.meta.env.VITE_USE_MOCK !== 'false'
    ) {
      return buildMockHoldResponse(seatIds, holdToken);
    }
    throw err;
  }
}

export async function releaseSeats({ showtimeId, holdToken }) {
  if (!holdToken) {
    return { released: false };
  }

  if (USE_MOCK) {
    return { released: true, showtimeId, holdToken };
  }

  try {
    const res = await apiRequest('/bookings/release', {
      method: 'POST',
      body: JSON.stringify({ showtimeId, holdToken }),
    });
    return res?.data ?? res ?? { released: true };
  } catch (err) {
    if (
      !err?.status &&
      import.meta.env.DEV &&
      import.meta.env.VITE_USE_MOCK !== 'false'
    ) {
      return { released: true, showtimeId, holdToken };
    }
    throw err;
  }
}

export async function getCurrentUserProfile(accessToken) {
  if (!accessToken || USE_MOCK) {
    return null;
  }

  try {
    const res = await apiRequest('/auth/me', {
      accessToken,
      cache: 'no-store',
    });
    return res?.data?.user ?? res?.user ?? null;
  } catch {
    return null;
  }
}

export async function createBooking({
  holdToken,
  bookingId = null,
  bookingCode = null,
  combos = [],
  customerInfo,
  accessToken = null,
  idempotencyKey = null,
}) {
  if (USE_MOCK) {
    return buildMockBookingResponse({ bookingId, bookingCode, holdToken, customerInfo });
  }

  try {
    const res = await apiRequest('/bookings', {
      method: 'POST',
      ...(accessToken ? { accessToken } : {}),
      ...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}),
      body: JSON.stringify({
        holdToken,
        customerName: customerInfo.fullName,
        customerEmail: customerInfo.email,
        customerPhone: customerInfo.phoneNumber,
        combos: combos.map((item) => ({
          concessionId: item.id,
          quantity: item.quantity,
        })),
      }),
    });
    const data = res?.data ?? res;
    return {
      bookingId: data.bookingId ?? data.booking_id ?? data.id ?? bookingId,
      bookingCode: data.bookingCode ?? data.booking_code ?? bookingCode,
      holdToken: data.holdToken ?? holdToken,
      status: data.status ?? 'pending',
      holdExpiresAt: data.holdExpiresAt ?? data.payment?.expiresAt ?? null,
      payment: data.payment ?? null,
      customerInfo,
    };
  } catch (err) {
    if (
      !err?.status &&
      import.meta.env.DEV &&
      import.meta.env.VITE_USE_MOCK !== 'false'
    ) {
      return buildMockBookingResponse({ bookingId, bookingCode, holdToken, customerInfo });
    }
    throw err;
  }
}

export function useHoldSeats() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: holdSeats,
    onSuccess: (_data, variables) => {
      if (variables?.showtimeId) {
        queryClient.invalidateQueries({
          queryKey: ['showtime-seats', variables.showtimeId],
        });
      }
    },
  });
}

export function useReleaseSeats() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: releaseSeats,
    onSuccess: (_data, variables) => {
      if (variables?.showtimeId) {
        queryClient.invalidateQueries({
          queryKey: ['showtime-seats', variables.showtimeId],
        });
      }
    },
  });
}

export function useCreateBooking() {
  return useMutation({
    mutationFn: createBooking,
  });
}
