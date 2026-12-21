import { cn } from '@/lib/utils';

const BADGE_VARIANTS = {
  default: 'border-transparent bg-rose-600 text-white',
  secondary: 'border-transparent bg-white/[0.08] text-slate-300',
  outline: 'border-white/15 text-slate-200 bg-transparent',
  destructive: 'border-transparent bg-rose-600 text-white',
  accent: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
  success: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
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
