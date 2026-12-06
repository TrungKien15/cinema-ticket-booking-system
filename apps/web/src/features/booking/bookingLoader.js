import { queryClient } from '@/lib/queryClient';
import { showtimeQueryOptions, showtimeSeatsQueryOptions } from '@/api/showtimeApi';

export async function bookingLoader({ params }) {
  const { showtimeId } = params;

  const [showtime, seatsData] = await Promise.all([
    queryClient.ensureQueryData(showtimeQueryOptions(showtimeId)),
    queryClient.fetchQuery(showtimeSeatsQueryOptions(showtimeId)),
  ]);

  return { showtime, seatsData };
}
