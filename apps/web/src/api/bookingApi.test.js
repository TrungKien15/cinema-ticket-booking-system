import { afterEach, describe, expect, it, vi } from 'vitest';

const SHOWTIME_ID = '66666666-6666-4666-8666-666666666601';
const SEAT_ID = '77777777-7777-4777-8777-777777777701';
const HOLD_TOKEN = 'hold-token-123';

describe('bookingApi request serialization', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('serializes holdSeats and releaseSeats request bodies as JSON strings for fetch', async () => {
    vi.doMock('./client', async () => {
      const actual = await vi.importActual('./client');
      return {
        ...actual,
        USE_MOCK: false,
      };
    });

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            holdToken: HOLD_TOKEN,
            expiresAt: '2026-12-12T10:00:00.000Z',
            heldSeatIds: [SEAT_ID],
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: { released: true, showtimeId: SHOWTIME_ID, holdToken: HOLD_TOKEN },
        }),
      });

    const { holdSeats, releaseSeats } = await import('./bookingApi');

    const holdRes = await holdSeats({
      showtimeId: SHOWTIME_ID,
      seatIds: [SEAT_ID],
    });

    expect(holdRes).toEqual({
      holdToken: HOLD_TOKEN,
      expiresAt: '2026-12-12T10:00:00.000Z',
      heldSeatIds: [SEAT_ID],
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      expect.stringMatching(/\/bookings\/hold$/),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ showtimeId: SHOWTIME_ID, seatIds: [SEAT_ID] }),
      })
    );

    const releaseRes = await releaseSeats({
      showtimeId: SHOWTIME_ID,
      holdToken: HOLD_TOKEN,
    });

    expect(releaseRes).toEqual({
      released: true,
      showtimeId: SHOWTIME_ID,
      holdToken: HOLD_TOKEN,
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(/\/bookings\/release$/),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ showtimeId: SHOWTIME_ID, holdToken: HOLD_TOKEN }),
      })
    );
  });
});
