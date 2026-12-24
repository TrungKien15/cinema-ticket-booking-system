import { cn } from '@/lib/utils';

const ALERT_VARIANTS = {
  default: 'border-white/10 bg-white/[0.04] text-[#EEF0F5]',
  info: 'border-sky-500/25 bg-sky-500/10 text-sky-200',
  warning: 'border-amber-400/30 bg-amber-400/10 text-amber-200',
  destructive: 'border-rose-500/30 bg-rose-500/10 text-rose-200',
  success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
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
