import { resetPasswordSchema } from '@cinema/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { useAuth } from './AuthContext';
import { AuthCard, AuthError, AuthField, authLinkClass } from './AuthForm';
import { resetPassword } from './authApi';

const formSchema = z
  .object({
    newPassword: resetPasswordSchema.shape.newPassword,
    confirmPassword: z.string().min(1, 'Vui lòng nhập lại mật khẩu mới'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'], message: 'Mật khẩu nhập lại không khớp',
  });

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const { isAuthenticated, signOut } = useAuth();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token')?.trim();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(formSchema),
  });

  async function submit({ newPassword }) {
    try {
      await resetPassword(token, newPassword);
    } catch (error) {
      setError('root', { message: error.message });
      return;
    }
    // The API has revoked every session of the account, so one open in this browser is over too.
    if (isAuthenticated) await signOut();
    navigate('/login', { replace: true, state: { passwordChanged: true } });
  }

  return (
    <AuthCard
      title="Đặt lại mật khẩu"
      description={token ? 'Sau khi đặt lại, bạn cần đăng nhập lại trên mọi thiết bị.' : 'Liên kết đặt lại mật khẩu không hợp lệ.'}
    >
      {token && (
        <form className="mb-6 space-y-4" noValidate onSubmit={handleSubmit(submit)}>
          <AuthField label="Mật khẩu mới" type="password" autoComplete="new-password" required
            hint="Ít nhất 8 ký tự, gồm một chữ hoa và một chữ số."
            field={register('newPassword')} error={errors.newPassword?.message} />
          <AuthField label="Nhập lại mật khẩu mới" type="password" autoComplete="new-password" required
            field={register('confirmPassword')} error={errors.confirmPassword?.message} />
          <AuthError message={errors.root?.message} />
          <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Đang lưu…' : 'Đặt lại mật khẩu'}
          </Button>
        </form>
      )}
      <Link to="/forgot-password" replace className={authLinkClass}>Gửi lại liên kết khác</Link>
    </AuthCard>
  );
}
