import { useContext, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { useBookingPaymentStatus } from '@/api/paymentApi';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { AuthContext } from '@/features/auth/AuthContext';
import { clearPersistedBookingState } from '../context/bookingReducer';
import { getConfirmationStorageKey } from './paymentConfig';

export function PaymentReturnPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const auth = useContext(AuthContext) || {
    status: 'anonymous',
    isAuthenticated: false,
    accessToken: null,
  };

  const bookingId = searchParams.get('bookingId') || '';
  const holdToken = searchParams.get('holdToken') || null;
  const showtimeId = searchParams.get('showtimeId') || '';
  const bookingCodeParam = searchParams.get('bookingCode') || '';

  const { data, isLoading, isError, error } = useBookingPaymentStatus({
    bookingId,
    holdToken,
    bookingCode: bookingCodeParam,
    accessToken: auth.isAuthenticated ? auth.accessToken : null,
  });

  const isConfirmed = data?.status === 'confirmed' || data?.status === 'paid';
  const resolvedCode = data?.bookingCode || bookingCodeParam;

  useEffect(() => {
    if (!isConfirmed || !resolvedCode) {
      return;
    }

    if (showtimeId) {
      clearPersistedBookingState(showtimeId);
    }

    try {
      window.sessionStorage.setItem(
        getConfirmationStorageKey(resolvedCode),
        JSON.stringify({
          bookingId: data.bookingId || bookingId,
          bookingCode: resolvedCode,
          showtimeId: showtimeId || null,
          movieTitle: data.movieTitle ?? '',
          cinemaName: data.cinemaName ?? '',
          roomName: data.roomName ?? '',
          format: data.format ?? '',
          startsAt: data.startsAt ?? null,
          seats: Array.isArray(data.seats) ? data.seats : [],
          combos: Array.isArray(data.combos) ? data.combos : [],
          grandTotal: data.totalAmountVnd ?? 0,
          paidAt: data.paidAt ?? new Date().toISOString(),
        })
      );
    } catch {
      // Ignore storage errors
    }

    navigate(`/booking/confirmation/${encodeURIComponent(resolvedCode)}`, {
      replace: true,
      state: { booking: data },
    });
  }, [bookingId, data, isConfirmed, navigate, resolvedCode, showtimeId]);

  if (!bookingId) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle>Thiếu thông tin xác minh thanh toán</CardTitle>
        </CardHeader>
        <CardContent>
          <Alert variant="destructive" role="alert">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <AlertTitle>Không tìm thấy mã đơn thanh toán</AlertTitle>
              <AlertDescription>
                Liên kết trả về từ cổng thanh toán không hợp lệ. Bạn có thể tra cứu lại vé bằng mã
                đặt chỗ hoặc quay lại chọn suất chiếu.
              </AlertDescription>
            </div>
          </Alert>
        </CardContent>
        <CardFooter className="flex flex-wrap gap-2">
          <Link to="/lookup">
            <Button variant="outline">Tra cứu vé</Button>
          </Link>
          <Link to="/movies">
            <Button>Về danh sách phim</Button>
          </Link>
        </CardFooter>
      </Card>
    );
  }

  if (isLoading) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-600" aria-hidden="true" />
          <p className="text-base font-semibold text-slate-900">
            Đang xác minh kết quả thanh toán...
          </p>
          <p className="text-sm text-slate-600">
            Vui lòng không đóng trình duyệt trong khi hệ thống kiểm tra trạng thái đơn vé.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (isError || !isConfirmed) {
    const errorMsg =
      error?.message ||
      (data?.status === 'expired'
        ? 'Phiên giữ ghế đã hết hạn trước khi thanh toán hoàn tất.'
        : 'Đơn đặt vé chưa được xác nhận thanh toán thành công.');

    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle>Xác minh thanh toán không thành công</CardTitle>
        </CardHeader>
        <CardContent>
          <Alert variant="destructive" role="alert">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <AlertTitle>Không thể xác nhận vé</AlertTitle>
              <AlertDescription>{errorMsg}</AlertDescription>
            </div>
          </Alert>
        </CardContent>
        <CardFooter className="flex flex-wrap gap-2">
          {showtimeId && (
            <Link to={`/booking/${encodeURIComponent(showtimeId)}`}>
              <Button variant="outline">Quay lại đặt vé</Button>
            </Link>
          )}
          <Link to="/lookup">
            <Button>Tra cứu vé</Button>
          </Link>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card className="mx-auto max-w-lg">
      <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
        <CheckCircle2 className="h-8 w-8 text-emerald-600" aria-hidden="true" />
        <p className="text-base font-semibold text-slate-900">
          Thanh toán thành công! Đang chuyển sang vé điện tử...
        </p>
      </CardContent>
    </Card>
  );
}
