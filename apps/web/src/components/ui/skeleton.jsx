import { cn } from '@/lib/utils';

export function Skeleton({ className, ...props }) {
  return (
    <div
      className={cn('animate-pulse rounded-lg bg-slate-200', className)}
      aria-hidden="true"
      {...props}
    />
  );
}
