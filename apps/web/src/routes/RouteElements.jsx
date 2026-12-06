import { lazy, Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

const LazyNotFoundPage = lazy(() =>
  import('@/features/error/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

const LazyMoviesPage = lazy(() =>
  import('@/features/movies/MoviesPage').then((m) => ({ default: m.MoviesPage }))
);

const LazyMovieDetailPage = lazy(() =>
  import('@/features/movies/MovieDetailPage').then((m) => ({ default: m.MovieDetailPage }))
);

const LazyBookingPage = lazy(() =>
  import('@/features/booking/BookingPage').then((m) => ({ default: m.BookingPage }))
);

export function RouteFallback() {
  return (
    <div className="space-y-4 py-6">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

export function MoviesRoute() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <LazyMoviesPage />
    </Suspense>
  );
}

export function MovieDetailRoute() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <LazyMovieDetailPage />
    </Suspense>
  );
}

export function BookingRoute() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <LazyBookingPage />
    </Suspense>
  );
}

export function NotFoundRoute() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <LazyNotFoundPage />
    </Suspense>
  );
}
