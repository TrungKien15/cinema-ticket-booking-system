import { useState } from 'react';
import { forgotPasswordSchema } from '@cinema/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { AuthCard, AuthError, AuthField, authLinkClass } from './AuthForm';
import { requestPasswordReset } from './authApi';

export function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState('');
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
  });

  async function submit({ email }) {
    try {
      await requestPasswordReset(email);
      setSentTo(email);
    } catch (error) {
      setError('root', { message: error.message });
    }
  }

  if (sentTo) {
    return (
      <AuthCard
        title="Kiểm tra email"
        description={<>Nếu <strong className="break-all">{sentTo}</strong> đã có tài khoản, chúng tôi đã gửi liên kết đặt lại mật khẩu đến địa chỉ này.</>}
      >
        <p role="status" className="mb-6 text-sm leading-6 text-slate-400">
          Liên kết có hạn 30 phút và chỉ dùng được một lần. Nếu chưa thấy email, hãy kiểm tra thư mục thư rác.
        </p>
        <Link to="/login" className={authLinkClass}>Quay lại đăng nhập</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Quên mật khẩu" description="Nhập email của tài khoản để nhận liên kết đặt lại mật khẩu.">
      <form className="space-y-4" noValidate onSubmit={handleSubmit(submit)}>
        <AuthField
          label="Email"
          type="email"
          autoComplete="username"
          required
          field={register('email', { setValueAs: (value) => value.trim() })}
          error={errors.email?.message}
        />
        <AuthError message={errors.root?.message} />
        <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Đang gửi…' : 'Gửi liên kết'}
        </Button>
      </form>
      <p className="mt-6 border-t border-white/[0.08] pt-5 text-center text-sm text-slate-400">
        <Link to="/login" className={authLinkClass}>Quay lại đăng nhập</Link>
      </p>
    </AuthCard>
  );
}
