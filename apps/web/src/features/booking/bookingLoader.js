import { queryClient } from '@/lib/queryClient';
import { showtimeQueryOptions, showtimeSeatsQueryOptions } from '@/api/showtimeApi';
import { loadPersistedBookingState } from './context/bookingReducer';

export async function bookingLoader({ params }) {
  const { showtimeId } = params;
  const persisted = loadPersistedBookingState(showtimeId);
  const holdToken = persisted?.holdToken ?? null;

  const [showtime, seatsData] = await Promise.all([
    queryClient.ensureQueryData(showtimeQueryOptions(showtimeId)),
    queryClient.fetchQuery(showtimeSeatsQueryOptions(showtimeId, holdToken)),
  ]);

  return { showtime, seatsData };
}
