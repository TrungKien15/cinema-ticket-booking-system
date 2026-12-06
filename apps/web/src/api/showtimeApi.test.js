import { describe, it, expect } from 'vitest';
import { getCinemas, getShowtimeById, getShowtimes, getShowtimeSeats } from './showtimeApi';

describe('showtimeApi', () => {
  it('returns seeded mock cinemas', async () => {
    const cinemas = await getCinemas();
    expect(cinemas.length).toBe(3);
    expect(cinemas[0]).toHaveProperty('name', 'CinemaHub Nguyễn Văn Cừ');
  });

  it('returns all on_sale showtimes sorted chronologically', async () => {
    const showtimes = await getShowtimes();
    expect(showtimes.length).toBe(14);
    for (let i = 1; i < showtimes.length; i += 1) {
      expect(new Date(showtimes[i].startsAt).getTime()).toBeGreaterThanOrEqual(
        new Date(showtimes[i - 1].startsAt).getTime()
      );
    }
  });

  it('filters showtimes by movieId', async () => {
    const showtimes = await getShowtimes({ movieId: 'mov-001' });
    expect(showtimes).toHaveLength(3);
    expect(showtimes.every((s) => s.movieId === 'mov-001')).toBe(true);
  });

  it('filters showtimes by cinemaId', async () => {
    const cinemaId = '11111111-1111-4111-8111-111111111102';
    const showtimes = await getShowtimes({ cinemaId });
    expect(showtimes.length).toBe(3);
    expect(showtimes.every((s) => s.cinemaId === cinemaId)).toBe(true);
  });

  it('filters showtimes by VN date (Asia/Ho_Chi_Minh)', async () => {
    const showtimes = await getShowtimes({ date: '2026-12-06' });
    expect(showtimes.length).toBe(3);
    expect(showtimes.every((s) => s.startsAt.startsWith('2026-12-06'))).toBe(true);
  });

  it('filters showtimes by format (2D, 3D, IMAX)', async () => {
    const imaxShowtimes = await getShowtimes({ format: 'IMAX' });
    expect(imaxShowtimes.length).toBe(3);
    expect(imaxShowtimes.every((s) => s.format === 'IMAX')).toBe(true);
  });

  it('filters showtimes by time slot (morning, afternoon, evening)', async () => {
    const morning = await getShowtimes({ slot: 'morning' });
    expect(morning.length).toBe(3);

    const evening = await getShowtimes({ slot: 'evening' });
    expect(evening.length).toBe(7);
  });

  it('combines multiple filters accurately', async () => {
    const matched = await getShowtimes({
      movieId: 'mov-001',
      cinemaId: '11111111-1111-4111-8111-111111111101',
      format: 'IMAX',
      slot: 'evening',
    });
    expect(matched).toHaveLength(1);
    expect(matched[0].id).toBe('66666666-6666-4666-8666-666666666602');
  });

  it('fetches showtime detail and seats with format-adjusted VND prices', async () => {
    const detail = await getShowtimeById('66666666-6666-4666-8666-666666666602');
    expect(detail.format).toBe('IMAX');
    expect(detail.movieTitle).toContain('Địa Đạo');

    const seatsData = await getShowtimeSeats('66666666-6666-4666-8666-666666666602');
    expect(seatsData.seats.length).toBe(78);
    expect(seatsData.seats.some((s) => s.seatType === 'vip')).toBe(true);
    expect(seatsData.seats.some((s) => s.seatType === 'couple')).toBe(true);
    expect(seatsData.seats[0].priceVnd).toBeGreaterThan(95000);
  });
});
