import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export function CheckoutFormField({
  id,
  label,
  error,
  hint,
  required = false,
  type = 'text',
  className,
  ...inputProps
}) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-slate-100">
        {label}
        {required && (
          <span aria-hidden="true" className="ml-0.5 text-rose-400">
            *
          </span>
        )}
      </label>

      <Input
        id={id}
        type={type}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={cn(
          'h-11 rounded-lg border-white/12 bg-[#0B0D14] text-base text-[#EEF0F5] placeholder:text-slate-500 focus-visible:ring-rose-500 sm:text-sm',
          error && 'border-rose-500 focus-visible:ring-rose-500',
          className
        )}
        {...inputProps}
      />

      {hint && !error && (
        <p id={hintId} className="text-xs leading-5 text-slate-400">
          {hint}
        </p>
      )}

      {error && (
        <p id={errorId} role="alert" className="text-sm font-medium text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}
