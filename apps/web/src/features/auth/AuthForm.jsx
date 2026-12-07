import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export const authLinkClass = 'font-semibold text-indigo-700 underline-offset-4 hover:underline';

export function AuthCard({ title, description, children }) {
  return (
    <section
      aria-labelledby="auth-title"
      className="mx-auto my-3 w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:my-8 sm:p-8"
    >
      <div className="mb-6 space-y-2">
        <h1 id="auth-title" className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {title}
        </h1>
        <p className="text-sm leading-6 text-slate-600">{description}</p>
      </div>
      {children}
    </section>
  );
}

export function AuthError({ message }) {
  if (!message) return null;

  return (
    <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
      {message}
    </p>
  );
}

export function AuthField({ label, error, hint, field, type = 'text', ...props }) {
  const [showPassword, setShowPassword] = useState(false);
  const id = `auth-${field.name}`;
  const password = type === 'password';
  const descriptionIds = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  const PasswordIcon = showPassword ? EyeOff : Eye;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-slate-900">{label}</label>
      <div className="relative">
        <Input
          {...field}
          {...props}
          id={id}
          type={password && showPassword ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={descriptionIds || undefined}
          className={cn('h-11 text-base sm:text-sm', password && 'pr-12', error && 'border-rose-600')}
        />
        {password && (
          <button
            type="button"
            aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            onClick={() => setShowPassword(!showPassword)}
            className="absolute inset-y-0 right-0 grid w-11 cursor-pointer place-items-center rounded-lg text-slate-600 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-600"
          >
            <PasswordIcon aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>
      {hint && <p id={`${id}-hint`} className="text-xs leading-5 text-slate-600">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-sm text-rose-700">{error}</p>}
    </div>
  );
}
