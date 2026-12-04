import { queryClient } from '@/lib/queryClient';
import { moviesQueryOptions } from '@/api/movieApi';

export async function homeLoader() {
  const movies = await queryClient.ensureQueryData(moviesQueryOptions());
  return { movies };
}
