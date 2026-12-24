import { useMutation, useQuery } from '@tanstack/react-query';
import { USE_MOCK, apiRequest } from './client';
import { DEFAULT_PAYMENT_DURATION_MS } from './bookingApi';

export const PAYMENT_OUTCOMES = ['succeeded', 'failed', 'insufficient_funds'];

export function generatePaymentAttemptId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-8${hex().slice(1)}-${hex()}${hex()}${hex()}`;
}

function buildMockPayResponse({
  bookingId,
  bookingCode,
  attemptId,
  method,
  outcome = 'succeeded',
  amountVnd = 0,
}) {
  return {
    bookingId,
    bookingCode,
    transactionCode: `mock-tx-${bookingId || 'session'}`,
    attemptId,
    method,
    outcome,
    amountVnd,
    expiresAt: new Date(Date.now() + DEFAULT_PAYMENT_DURATION_MS).toISOString(),
  };
}

function buildMockBookingStatus({ bookingId, bookingCode }) {
  return {
    bookingId,
    bookingCode: bookingCode || 'CINMOCK01',
    status: 'confirmed',
    totalAmountVnd: 180000,
    seats: ['A1'],
    combos: [],
    paidAt: new Date().toISOString(),
  };
}

export async function payBooking({
  bookingId,
  holdToken,
  attemptId,
  method,
  outcome = 'succeeded',
  amountVnd = 0,
  bookingCode = '',
  accessToken = null,
}) {
  const effectiveAttemptId = attemptId || generatePaymentAttemptId();

  if (USE_MOCK) {
    return buildMockPayResponse({
      bookingId,
      bookingCode,
      attemptId: effectiveAttemptId,
      method,
      outcome,
      amountVnd,
    });
  }

  try {
    const res = await apiRequest(`/bookings/${encodeURIComponent(bookingId)}/pay`, {
      method: 'POST',
      ...(accessToken ? { accessToken } : {}),
      body: JSON.stringify({
        ...(holdToken ? { holdToken } : {}),
        attemptId: effectiveAttemptId,
        method,
        outcome,
      }),
    });
    const data = res?.data ?? res;
    return {
      bookingId: data.bookingId ?? bookingId,
      bookingCode: data.bookingCode ?? bookingCode,
      transactionCode: data.transactionCode,
      attemptId: data.attemptId ?? effectiveAttemptId,
      method: data.method ?? method,
      outcome: data.outcome ?? outcome,
      amountVnd: data.amountVnd ?? amountVnd,
      expiresAt: data.expiresAt ?? null,
    };
  } catch (err) {
    if (
      !err?.status &&
      import.meta.env.DEV &&
      import.meta.env.VITE_USE_MOCK !== 'false'
    ) {
      return buildMockPayResponse({
        bookingId,
        bookingCode,
        attemptId: effectiveAttemptId,
        method,
        outcome,
        amountVnd,
      });
    }
    throw err;
  }
}

export async function getBookingPaymentStatus({
  bookingId,
  holdToken = null,
  bookingCode = '',
  accessToken = null,
}) {
  if (!bookingId) {
    throw new Error('Thiếu mã đơn đặt vé để kiểm tra trạng thái thanh toán.');
  }

  if (USE_MOCK) {
    return buildMockBookingStatus({ bookingId, bookingCode });
  }

  try {
    const qs = holdToken ? `?holdToken=${encodeURIComponent(holdToken)}` : '';
    const res = await apiRequest(`/bookings/${encodeURIComponent(bookingId)}${qs}`, {
      ...(accessToken ? { accessToken } : {}),
      cache: 'no-store',
    });
    const data = res?.data ?? res;
    return data;
  } catch (err) {
    if (
      !err?.status &&
      import.meta.env.DEV &&
      import.meta.env.VITE_USE_MOCK !== 'false'
    ) {
      return buildMockBookingStatus({ bookingId, bookingCode });
    }
    throw err;
  }
}

export function usePayBooking() {
  return useMutation({
    mutationFn: payBooking,
  });
}

export function useBookingPaymentStatus(
  { bookingId, holdToken = null, bookingCode = '', accessToken = null },
  options = {}
) {
  return useQuery({
    queryKey: ['booking-payment-status', bookingId, holdToken],
    queryFn: () =>
      getBookingPaymentStatus({ bookingId, holdToken, bookingCode, accessToken }),
    enabled: Boolean(bookingId) && (options.enabled ?? true),
    staleTime: 0,
    retry: false,
    refetchInterval: options.refetchInterval ?? false,
  });
}
