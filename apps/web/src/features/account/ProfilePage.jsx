import { useQuery } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useOutletContext } from 'react-router';
import { z } from 'zod';
import { changePasswordSchema } from '@cinema/shared';
import { changePassword, changePasswordErrorMessage, readProfile } from '@/api/accountApi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AuthError, AuthField } from '@/features/auth/AuthForm';

const passwordFormSchema = changePasswordSchema
  .extend({ confirmPassword: z.string().min(1, 'Vui lòng nhập lại mật khẩu mới') })
  .refine((values) => values.newPassword !== values.currentPassword, {
    path: ['newPassword'], message: 'Mật khẩu mới phải khác mật khẩu hiện tại',
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'], message: 'Mật khẩu nhập lại không khớp',
  });

function ProfileField({ label, children }) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-sm text-slate-400">{label}</dt>
      <dd className="break-words font-medium">{children}</dd>
    </div>
  );
}

function Profile({ accessToken }) {
  const profile = useQuery({
    queryKey: ['profile', accessToken],
    queryFn: ({ signal }) => readProfile(accessToken, signal),
    gcTime: 0, retry: false,
  });

  if (profile.isPending) return <p role="status" className="text-sm text-slate-400">Đang tải hồ sơ…</p>;
  if (profile.isError) {
    return (
      <div className="space-y-3">
        <p role="alert" className="text-sm text-rose-300">Chưa thể tải hồ sơ. Vui lòng thử lại.</p>
        <Button variant="outline" onClick={() => profile.refetch()}>Thử lại</Button>
      </div>
    );
  }

  const { fullName, email, phoneNumber, emailVerifiedAt } = profile.data;
  return (
    <dl className="grid gap-5 sm:grid-cols-2">
      <ProfileField label="Họ và tên">{fullName}</ProfileField>
      <ProfileField label="Số điện thoại">{phoneNumber || 'Chưa cập nhật'}</ProfileField>
      <ProfileField label="Email">
        <span className="mr-2">{email}</span>
        <Badge variant={emailVerifiedAt ? 'success' : 'accent'}>{emailVerifiedAt ? 'Đã xác thực' : 'Chưa xác thực'}</Badge>
      </ProfileField>
    </dl>
  );
}

function PasswordForm({ accessToken, endSession }) {
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(passwordFormSchema),
  });

  async function submit(values) {
    try {
      await changePassword(values, accessToken);
    } catch (error) {
      setError('root', { message: changePasswordErrorMessage(error) });
      return;
    }
    // The API has revoked every session, so this one cannot be refreshed any more.
    await endSession({ passwordChanged: true });
  }

  return (
    <form noValidate onSubmit={handleSubmit(submit)} className="max-w-md space-y-4">
      <AuthField label="Mật khẩu hiện tại" type="password" autoComplete="current-password" required
        field={register('currentPassword')} error={errors.currentPassword?.message} />
      <AuthField label="Mật khẩu mới" type="password" autoComplete="new-password" required
        hint="Ít nhất 8 ký tự, gồm chữ hoa và chữ số." field={register('newPassword')} error={errors.newPassword?.message} />
      <AuthField label="Nhập lại mật khẩu mới" type="password" autoComplete="new-password" required
        field={register('confirmPassword')} error={errors.confirmPassword?.message} />
      <AuthError message={errors.root?.message} />
      <Button type="submit" className="h-11 w-full sm:w-auto" disabled={isSubmitting}>
        {isSubmitting ? 'Đang đổi mật khẩu…' : 'Đổi mật khẩu'}
      </Button>
    </form>
  );
}

export function ProfilePage() {
  const { accessToken, endSession } = useOutletContext();
  return (
    <div className="space-y-6">
      <Card className="space-y-5 p-5 sm:p-7">
        <h2 className="text-lg font-semibold">Thông tin cá nhân</h2>
        <Profile accessToken={accessToken} />
      </Card>
      <Card className="space-y-5 p-5 sm:p-7">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Đổi mật khẩu</h2>
          <p className="text-sm text-slate-400">Sau khi đổi, bạn cần đăng nhập lại trên mọi thiết bị.</p>
        </div>
        <PasswordForm accessToken={accessToken} endSession={endSession} />
      </Card>
    </div>
  );
}
