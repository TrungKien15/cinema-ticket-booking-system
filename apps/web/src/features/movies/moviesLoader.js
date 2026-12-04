import { queryClient } from '@/lib/queryClient';
import { moviesQueryOptions } from '@/api/movieApi';
import { cinemasQueryOptions, showtimesQueryOptions } from '@/api/showtimeApi';

export async function moviesLoader({ request }) {
  const url = new URL(request.url);
  const q = url.searchParams.get('q') || '';
  const status = url.searchParams.get('status') || 'all';
  const cinemaId = url.searchParams.get('cinema') || 'all';
  const date = url.searchParams.get('date') || 'all';
  const format = url.searchParams.get('format') || 'all';
  const slot = url.searchParams.get('slot') || 'all';

  const [movies, cinemas, showtimes] = await Promise.all([
    queryClient.ensureQueryData(moviesQueryOptions({ q, status })),
    queryClient.ensureQueryData(cinemasQueryOptions()),
    queryClient.ensureQueryData(showtimesQueryOptions({ cinemaId, date, format, slot })),
  ]);

  return { movies, cinemas, showtimes };
}
