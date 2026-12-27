import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useOutletContext } from 'react-router';
import { Pencil } from 'lucide-react';
import { z } from 'zod';
import { changePasswordSchema, registerSchema } from '@cinema/shared';
import {
  changePassword, changePasswordErrorMessage, readProfile, updateProfile, updateProfileErrorMessage,
} from '@/api/accountApi';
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

// Same rules as registration, except that an empty phone number removes it.
const profileFormSchema = z.object({
  fullName: registerSchema.shape.fullName,
  phoneNumber: z.string().trim().refine(
    (value) => value === '' || registerSchema.shape.phoneNumber.safeParse(value).success,
    'Số điện thoại không hợp lệ'
  ),
});

function ProfileField({ label, children }) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-sm text-slate-400">{label}</dt>
      <dd className="break-words font-medium">{children}</dd>
    </div>
  );
}

function ProfileForm({ profile, onSave, onClose }) {
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(profileFormSchema),
    defaultValues: { fullName: profile.fullName, phoneNumber: profile.phoneNumber ?? '' },
  });

  async function submit({ fullName, phoneNumber }) {
    try {
      await onSave({ fullName, phoneNumber: phoneNumber || null });
    } catch (error) {
      setError('root', { message: updateProfileErrorMessage(error) });
    }
  }

  return (
    <form noValidate aria-label="Sửa hồ sơ" onSubmit={handleSubmit(submit)} className="max-w-md space-y-4">
      <AuthField label="Họ và tên" autoComplete="name" required autoFocus
        field={register('fullName')} error={errors.fullName?.message} />
      <AuthField label="Số điện thoại" type="tel" autoComplete="tel" hint="Để trống nếu không muốn lưu số điện thoại."
        field={register('phoneNumber')} error={errors.phoneNumber?.message} />
      <p className="text-sm text-slate-400">Email <span className="font-medium text-slate-200">{profile.email}</span> không thể thay đổi.</p>
      <AuthError message={errors.root?.message} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" className="h-11" disabled={isSubmitting}>{isSubmitting ? 'Đang lưu…' : 'Lưu thay đổi'}</Button>
        <Button variant="outline" className="h-11" disabled={isSubmitting} onClick={onClose}>Hủy</Button>
      </div>
    </form>
  );
}

function Profile({ accessToken, userId }) {
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const profile = useQuery({
    queryKey: ['profile', userId],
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

  async function save(values) {
    await updateProfile(values, accessToken);
    // The checkout form fills itself in once, from its own cached copy of the profile. Marking that copy
    // stale is not enough: the form would take the old values before the new ones arrive.
    client.removeQueries({ queryKey: ['auth-me'] });
    await profile.refetch();
    setEditing(false);
    setSaved(true);
  }

  if (editing) return <ProfileForm profile={profile.data} onSave={save} onClose={() => setEditing(false)} />;

  const { fullName, email, phoneNumber, emailVerifiedAt } = profile.data;
  return (
    <div className="space-y-5">
      {saved && <p role="status" className="text-sm text-emerald-300">Đã lưu hồ sơ.</p>}
      <dl className="grid gap-5 sm:grid-cols-2">
        <ProfileField label="Họ và tên">{fullName}</ProfileField>
        <ProfileField label="Số điện thoại">{phoneNumber || 'Chưa cập nhật'}</ProfileField>
        <ProfileField label="Email">
          <span className="mr-2">{email}</span>
          <Badge variant={emailVerifiedAt ? 'success' : 'accent'}>{emailVerifiedAt ? 'Đã xác thực' : 'Chưa xác thực'}</Badge>
        </ProfileField>
      </dl>
      <Button variant="outline" onClick={() => { setSaved(false); setEditing(true); }}>
        <Pencil className="size-4" aria-hidden="true" />Sửa hồ sơ
      </Button>
    </div>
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
  const { accessToken, userId, endSession } = useOutletContext();
  return (
    <div className="space-y-6">
      <Card className="space-y-5 p-5 sm:p-7">
        <h2 className="text-lg font-semibold">Thông tin cá nhân</h2>
        <Profile accessToken={accessToken} userId={userId} />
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
