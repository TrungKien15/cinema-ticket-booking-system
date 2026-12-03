import { loginSchema } from '@cinema/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { AuthCard, AuthError, AuthField, authLinkClass } from './AuthForm';
import { login } from './authApi';

export function LoginPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { setAccessToken } = useOutletContext();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(loginSchema),
  });

  async function submit(values) {
    try {
      setAccessToken(await login(values));
      navigate('/', { replace: true });
    } catch (error) {
      setError('root', { message: error.message });
    }
  }

  return (
    <AuthCard title="Đăng nhập" description="Đăng nhập bằng email đã đăng ký với Cinema Booking.">
      <form className="space-y-4" noValidate onSubmit={handleSubmit(submit)}>
        {state?.emailVerified && (
          <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            Email đã được xác thực. Bạn có thể đăng nhập.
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
        <AuthError message={errors.root?.message} />
        <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </Button>
      </form>
      <p className="mt-6 border-t border-slate-200 pt-5 text-center text-sm text-slate-600">
        Chưa có tài khoản? <Link to="/register" className={authLinkClass}>Tạo tài khoản</Link>
      </p>
    </AuthCard>
  );
}
