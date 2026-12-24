import { useContext, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { useBookingPaymentStatus } from '@/api/paymentApi';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { AuthContext } from '@/features/auth/AuthContext';
import { clearPersistedBookingState } from '../context/bookingReducer';
import { getConfirmationStorageKey } from './paymentConfig';

const PENDING_POLL_INTERVAL_MS = 1500;
const PENDING_POLL_TIMEOUT_MS = 15_000;

export function PaymentReturnPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const auth = useContext(AuthContext) || {
    status: 'anonymous',
    isAuthenticated: false,
    accessToken: null,
  };

  const bookingId = searchParams.get('bookingId') || '';
  const holdToken = searchParams.get('holdToken') || null;
  const showtimeId = searchParams.get('showtimeId') || '';
  const bookingCodeParam = searchParams.get('bookingCode') || '';

  const { data, isLoading, isError, error } = useBookingPaymentStatus(
    {
      bookingId,
      holdToken,
      bookingCode: bookingCodeParam,
      accessToken: auth.isAuthenticated ? auth.accessToken : null,
    },
    {
      refetchInterval: (query) =>
        !pollTimedOut && query.state.data?.status === 'pending'
          ? PENDING_POLL_INTERVAL_MS
          : false,
    }
  );

  const isConfirmed = data?.status === 'confirmed' || data?.status === 'paid' || data?.status === 'checked_in';
  const isPendingConfirmation = data?.status === 'pending' && !pollTimedOut;
  const resolvedCode = data?.bookingCode || bookingCodeParam;

  useEffect(() => {
    if (data?.status !== 'pending' || pollTimedOut) {
      return undefined;
    }
    const timer = globalThis.setTimeout(() => {
      setPollTimedOut(true);
    }, PENDING_POLL_TIMEOUT_MS);
    return () => globalThis.clearTimeout(timer);
  }, [data?.status, pollTimedOut]);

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
          status: data.status,
          seats: Array.isArray(data.seats) ? data.seats : [],
          combos: Array.isArray(data.combos) ? data.combos : [],
          grandTotal: data.totalAmountVnd ?? 0,
          paidAt: data.paidAt ?? new Date().toISOString(),
          ...(data.verificationToken ? { verificationToken: data.verificationToken } : {}),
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
      <Card className="mx-auto max-w-lg rounded-2xl border-white/[0.08] bg-[#11141C] text-[#EEF0F5] shadow-none">
        <CardHeader>
          <CardTitle className="text-[#EEF0F5]">Thiếu thông tin xác minh thanh toán</CardTitle>
        </CardHeader>
        <CardContent>
          <Alert
            variant="destructive"
            role="alert"
            className="border-rose-500/40 bg-rose-500/12 text-rose-100"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
            <div>
              <AlertTitle className="text-rose-100">Không tìm thấy mã đơn thanh toán</AlertTitle>
              <AlertDescription className="text-rose-200">
                Liên kết trả về từ cổng thanh toán không hợp lệ. Bạn có thể tra cứu lại vé bằng mã
                đặt chỗ hoặc quay lại chọn suất chiếu.
              </AlertDescription>
            </div>
          </Alert>
        </CardContent>
        <CardFooter className="flex flex-wrap gap-2">
          <Link to="/lookup">
            <Button
              variant="outline"
              className="rounded-lg border-white/12 bg-[#1A1E28] text-[#EEF0F5] hover:bg-[#232836] hover:text-white"
            >
              Tra cứu vé
            </Button>
          </Link>
          <Link to="/movies">
            <Button className="rounded-lg bg-rose-600 font-medium text-white hover:bg-rose-500">
              Về danh sách phim
            </Button>
          </Link>
        </CardFooter>
      </Card>
    );
  }

  if (isLoading || isPendingConfirmation) {
    return (
      <Card className="mx-auto max-w-lg rounded-2xl border-white/[0.08] bg-[#11141C] text-[#EEF0F5] shadow-none">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-slate-400" aria-hidden="true" />
          <p className="text-base font-medium text-[#EEF0F5]">
            Đang xác minh kết quả thanh toán...
          </p>
          <p className="text-sm text-slate-400">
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
      <Card className="mx-auto max-w-lg rounded-2xl border-white/[0.08] bg-[#11141C] text-[#EEF0F5] shadow-none">
        <CardHeader>
          <CardTitle className="text-[#EEF0F5]">Xác minh thanh toán không thành công</CardTitle>
        </CardHeader>
        <CardContent>
          <Alert
            variant="destructive"
            role="alert"
            className="border-rose-500/40 bg-rose-500/12 text-rose-100"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
            <div>
              <AlertTitle className="text-rose-100">Không thể xác nhận vé</AlertTitle>
              <AlertDescription className="text-rose-200">{errorMsg}</AlertDescription>
            </div>
          </Alert>
        </CardContent>
        <CardFooter className="flex flex-wrap gap-2">
          {showtimeId && (
            <Link to={`/booking/${encodeURIComponent(showtimeId)}`}>
              <Button
                variant="outline"
                className="rounded-lg border-white/12 bg-[#1A1E28] text-[#EEF0F5] hover:bg-[#232836] hover:text-white"
              >
                Quay lại đặt vé
              </Button>
            </Link>
          )}
          <Link to="/lookup">
            <Button className="rounded-lg bg-rose-600 font-medium text-white hover:bg-rose-500">
              Tra cứu vé
            </Button>
          </Link>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card className="mx-auto max-w-lg rounded-2xl border-white/[0.08] bg-[#11141C] text-[#EEF0F5] shadow-none">
      <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
        <CheckCircle2 className="h-8 w-8 text-emerald-400" aria-hidden="true" />
        <p className="text-base font-medium text-[#EEF0F5]">
          Thanh toán thành công, đang chuyển sang vé điện tử...
        </p>
      </CardContent>
    </Card>
  );
}
