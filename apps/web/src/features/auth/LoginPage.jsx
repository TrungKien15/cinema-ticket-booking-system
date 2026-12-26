import { loginSchema } from '@cinema/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { useAuth } from './AuthContext';
import { AuthCard, AuthError, AuthField, authLinkClass } from './AuthForm';

// Only same-app paths that pages set on purpose; never an external URL.
const RETURN_PATHS = new Set(['/admin', '/staff/check-in', '/staff/showtimes', '/account', '/account/bookings']);
function returnPath(state) {
  if (RETURN_PATHS.has(state?.returnTo)) return state.returnTo;
  return state?.returnToAdmin ? '/admin' : '/';
}

export function LoginPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { signIn } = useAuth();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(loginSchema),
  });

  async function submit(values) {
    try {
      await signIn(values);
      navigate(returnPath(state), { replace: true });
    } catch (error) {
      setError('root', { message: error.message });
    }
  }

  return (
    <AuthCard title="Đăng nhập" description="Đăng nhập bằng email đã đăng ký với Cinema Booking.">
      <form className="space-y-4" noValidate onSubmit={handleSubmit(submit)}>
        {state?.emailVerified && (
          <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
            Email đã được xác thực. Bạn có thể đăng nhập.
          </p>
        )}
        {state?.passwordChanged && (
          <p role="status" className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
            Đã đổi mật khẩu. Vui lòng đăng nhập lại.
          </p>
        )}
        <AuthField
          label="Email"
          type="email"
          autoComplete="username"
          required
          field={register('email', { setValueAs: (value) => value.trim() })}
          error={errors.email?.message}
        />
        <AuthField
          label="Mật khẩu"
          type="password"
          autoComplete="current-password"
          required
          field={register('password')}
          error={errors.password?.message}
        />
        <p className="text-right text-sm"><Link to="/forgot-password" className={authLinkClass}>Quên mật khẩu?</Link></p>
        <AuthError message={errors.root?.message} />
        <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </Button>
      </form>
      <p className="mt-6 border-t border-white/[0.08] pt-5 text-center text-sm text-slate-400">
        Chưa có tài khoản? <Link to="/register" className={authLinkClass}>Tạo tài khoản</Link>
      </p>
    </AuthCard>
  );
}
