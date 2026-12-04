import { cn } from '@/lib/utils';

const BADGE_VARIANTS = {
  default: 'border-transparent bg-indigo-600 text-white',
  secondary: 'border-transparent bg-slate-100 text-slate-800',
  outline: 'border-slate-300 text-slate-800 bg-white',
  destructive: 'border-transparent bg-rose-600 text-white',
  accent: 'border-transparent bg-amber-100 text-amber-900',
  success: 'border-transparent bg-emerald-100 text-emerald-900',
};

export function Badge({ className, variant = 'default', ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.default,
        className
      )}
      {...props}
    />
  );
}
