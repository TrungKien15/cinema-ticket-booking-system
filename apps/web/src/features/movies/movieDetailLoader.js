import { queryClient } from '@/lib/queryClient';
import { movieQueryOptions } from '@/api/movieApi';
import { cinemasQueryOptions, showtimesQueryOptions } from '@/api/showtimeApi';

export async function movieDetailLoader({ params, request }) {
  const { movieId } = params;
  const url = new URL(request.url);
  const cinemaId = url.searchParams.get('cinema') || 'all';
  const date = url.searchParams.get('date') || 'all';
  const format = url.searchParams.get('format') || 'all';
  const slot = url.searchParams.get('slot') || 'all';

  const [movie, cinemas, showtimes] = await Promise.all([
    queryClient.ensureQueryData(movieQueryOptions(movieId)),
    queryClient.ensureQueryData(cinemasQueryOptions()),
    queryClient.ensureQueryData(
      showtimesQueryOptions({ movieId, cinemaId, date, format, slot })
    ),
  ]);

  return { movie, cinemas, showtimes };
}
