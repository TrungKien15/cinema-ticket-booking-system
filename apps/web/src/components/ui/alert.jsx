import { cn } from '@/lib/utils';

const ALERT_VARIANTS = {
  default: 'border-slate-200 bg-slate-50 text-slate-900',
  info: 'border-indigo-200 bg-indigo-50 text-indigo-950',
  warning: 'border-amber-300 bg-amber-50 text-amber-950',
  destructive: 'border-rose-300 bg-rose-50 text-rose-950',
  success: 'border-emerald-300 bg-emerald-50 text-emerald-950',
};

export function Alert({ className, variant = 'default', role = 'status', ...props }) {
  return (
    <div
      role={role}
      className={cn(
        'flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-sm',
        ALERT_VARIANTS[variant] || ALERT_VARIANTS.default,
        className
      )}
      {...props}
    />
  );
}

export function AlertTitle({ className, ...props }) {
  return <p className={cn('font-semibold leading-snug', className)} {...props} />;
}

export function AlertDescription({ className, ...props }) {
  return <p className={cn('text-xs leading-relaxed opacity-90 sm:text-sm', className)} {...props} />;
}
