import { useMutation, useQueryClient } from '@tanstack/react-query';
import { USE_MOCK, apiRequest } from './client';

const DEFAULT_HOLD_DURATION_MS = 7 * 60 * 1000 + 30 * 1000;

function buildMockHoldResponse(seatIds = [], existingHoldToken = null) {
  const token =
    existingHoldToken ||
    `mock-hold-${Math.random().toString(36).slice(2, 10)}`;
  return {
    holdToken: token,
    expiresAt: new Date(Date.now() + DEFAULT_HOLD_DURATION_MS).toISOString(),
    heldSeatIds: seatIds,
  };
}

export async function holdSeats({ showtimeId, seatIds, holdToken = null }) {
  if (USE_MOCK) {
    return buildMockHoldResponse(seatIds, holdToken);
  }

  try {
    const res = await apiRequest('/bookings/hold', {
      method: 'POST',
      body: JSON.stringify({
        showtimeId,
        seatIds,
        ...(holdToken ? { holdToken } : {}),
      }),
    });
    const data = res?.data ?? res;
    return {
      holdToken: data.holdToken ?? data.hold_token,
      expiresAt: data.expiresAt ?? data.expires_at,
      heldSeatIds: data.heldSeatIds ?? data.held_seat_ids ?? seatIds,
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
