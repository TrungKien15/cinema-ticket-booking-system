import { Skeleton } from '@/components/ui/skeleton';

export function RouteFallback() {
  return (
    <div className="space-y-4 py-6">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}
