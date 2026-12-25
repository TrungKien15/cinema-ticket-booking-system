import { cn } from '@/lib/utils';

const VARIANT_CLASSES = {
  default: 'bg-rose-600 text-white shadow-xs hover:bg-rose-500',
  destructive: 'bg-rose-600 text-white shadow-xs hover:bg-rose-700',
  outline: 'border border-white/12 bg-[#1A1E28] text-[#EEF0F5] shadow-xs hover:bg-[#232836] hover:text-white',
  secondary: 'bg-white/[0.08] text-[#EEF0F5] hover:bg-white/[0.12]',
  ghost: 'text-slate-300 hover:bg-white/[0.06] hover:text-white',
  link: 'text-rose-400 underline-offset-4 hover:text-rose-300 hover:underline',
};

const SIZE_CLASSES = {
  default: 'h-10 px-4 py-2 text-sm',
  sm: 'h-8 px-3 text-xs',
  lg: 'h-11 px-6 text-base',
  icon: 'h-10 w-10',
};

export function Button({
  className,
  variant = 'default',
  size = 'default',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090B11] disabled:pointer-events-none disabled:opacity-50',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.default,
        SIZE_CLASSES[size] || SIZE_CLASSES.default,
        className
      )}
      {...props}
    />
  );
}
