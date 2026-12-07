import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { AuthCard, AuthError, authLinkClass } from './AuthForm';
import { verifyEmail } from './authApi';

export function VerifyEmailPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token')?.trim();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    setIsSubmitting(true);
    setError('');
    try {
      await verifyEmail(token);
      navigate('/login', { replace: true, state: { emailVerified: true } });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Xác thực email"
      description={token ? 'Xác nhận email để kích hoạt tài khoản Cinema Booking.' : 'Liên kết xác thực email không hợp lệ.'}
    >
      {token && (
        <div className="mb-5 space-y-4">
          <AuthError message={error} />
          <Button className="h-11 w-full" onClick={confirm} disabled={isSubmitting}>
            {isSubmitting ? 'Đang xác thực…' : 'Xác thực email'}
          </Button>
        </div>
      )}
      <Link to="/login" replace className={authLinkClass}>Quay lại đăng nhập</Link>
    </AuthCard>
  );
}
