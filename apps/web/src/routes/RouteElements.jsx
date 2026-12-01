import { lazy, Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

const LazyNotFoundPage = lazy(() =>
  import('@/features/error/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

export function RouteFallback() {
  return (
    <div className="space-y-4 py-6">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

export function NotFoundRoute() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <LazyNotFoundPage />
    </Suspense>
  );
}
