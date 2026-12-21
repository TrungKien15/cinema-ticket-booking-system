import { useState } from 'react';
import { registerSchema } from '@cinema/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { AuthCard, AuthError, AuthField, authLinkClass } from './AuthForm';
import { registerAccount } from './authApi';

export function RegisterPage() {
  const [registeredEmail, setRegisteredEmail] = useState('');
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(registerSchema),
  });

  async function submit(values) {
    try {
      await registerAccount(values);
      reset();
      setRegisteredEmail(values.email);
    } catch (error) {
      setError('root', { message: error.message });
    }
  }

  if (registeredEmail) {
    return (
      <AuthCard
        title="Kiểm tra email"
        description={<>Mở liên kết xác thực được gửi đến <strong className="break-all">{registeredEmail}</strong> để hoàn tất đăng ký.</>}
      >
        <p role="status" className="mb-6 text-sm leading-6 text-slate-400">
          Nếu chưa thấy email, hãy kiểm tra thư mục thư rác.
        </p>
        <Link to="/login" className={authLinkClass}>Quay lại đăng nhập</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Đăng ký" description="Bạn sẽ cần xác thực email để kích hoạt tài khoản.">
      <form className="space-y-4" noValidate onSubmit={handleSubmit(submit)}>
        <AuthField
          label="Họ và tên"
          autoComplete="name"
          required
          field={register('fullName', { setValueAs: (value) => value.trim() })}
          error={errors.fullName?.message}
        />
        <AuthField
          label="Email"
          type="email"
          autoComplete="email"
          required
          field={register('email', { setValueAs: (value) => value.trim() })}
          error={errors.email?.message}
        />
        <AuthField
          label="Số điện thoại (không bắt buộc)"
          type="tel"
          autoComplete="tel"
          field={register('phoneNumber', { setValueAs: (value) => value.trim() || undefined })}
          error={errors.phoneNumber?.message}
        />
        <AuthField
          label="Mật khẩu"
          type="password"
          autoComplete="new-password"
          required
          hint="Ít nhất 8 ký tự, gồm một chữ hoa và một chữ số."
          field={register('password')}
          error={errors.password?.message}
        />
        <AuthError message={errors.root?.message} />
        <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Đang tạo tài khoản…' : 'Đăng ký'}
        </Button>
      </form>
      <p className="mt-6 border-t border-white/[0.08] pt-5 text-center text-sm text-slate-400">
        Đã có tài khoản? <Link to="/login" className={authLinkClass}>Đăng nhập</Link>
      </p>
    </AuthCard>
  );
}
