import { useEffect, useMemo } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CheckCircle2, Ticket } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { formatCurrencyVND } from '@/lib/utils';
import { clearPersistedBookingState } from '../context/bookingReducer';
import { getConfirmationStorageKey } from '../payment/paymentConfig';

function readConfirmationSnapshot(bookingCode, routerState) {
  if (routerState?.booking) {
    return routerState.booking;
  }
  if (!bookingCode || typeof window === 'undefined' || !window.sessionStorage) {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(getConfirmationStorageKey(bookingCode));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function ConfirmationPage() {
  const { bookingCode } = useParams();
  const location = useLocation();

  const snapshot = useMemo(
    () => readConfirmationSnapshot(bookingCode, location.state),
    [bookingCode, location.state]
  );

  useEffect(() => {
    if (snapshot?.showtimeId) {
      clearPersistedBookingState(snapshot.showtimeId);
    }
  }, [snapshot]);

  const seatLabels = Array.isArray(snapshot?.seats)
    ? snapshot.seats.map((s) => (typeof s === 'string' ? s : s.seatCode)).join(', ')
    : '';

  return (
    <Card className="mx-auto max-w-2xl">
      <CardHeader className="space-y-2 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2 text-emerald-700">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          <Badge variant="secondary">Đã xác nhận thanh toán</Badge>
        </div>
        <CardTitle className="text-xl sm:text-2xl">Đặt vé thành công!</CardTitle>
        <p className="text-sm text-slate-600">
          Mã đặt chỗ của bạn là{' '}
          <strong className="font-mono text-indigo-700">{bookingCode}</strong>. Giao diện vé điện tử
          &amp; mã QR chi tiết sẽ được hoàn thiện đầy đủ ở Ng3.3.
        </p>
      </CardHeader>

      {snapshot && (
        <CardContent className="space-y-3 pt-4 text-sm">
          {snapshot.movieTitle && (
            <div className="flex items-start justify-between gap-2">
              <span className="text-slate-600">Phim</span>
              <span className="text-right font-semibold text-slate-900">{snapshot.movieTitle}</span>
            </div>
          )}
          {seatLabels && (
            <div className="flex items-start justify-between gap-2">
              <span className="text-slate-600">Ghế đã đặt</span>
              <span className="text-right font-semibold text-slate-900">{seatLabels}</span>
            </div>
          )}
          {Number(snapshot.grandTotal) > 0 && (
            <>
              <Separator />
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">Tổng đã thanh toán</span>
                <span className="text-lg font-bold text-indigo-700">
                  {formatCurrencyVND(snapshot.grandTotal)}
                </span>
              </div>
            </>
          )}
        </CardContent>
      )}

      <CardFooter className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
        <Link to={`/lookup?code=${encodeURIComponent(bookingCode || '')}`}>
          <Button variant="outline">
            <Ticket className="h-4 w-4" aria-hidden="true" />
            <span>Tra cứu vé</span>
          </Button>
        </Link>
        <Link to="/">
          <Button>Về trang chủ</Button>
        </Link>
      </CardFooter>
    </Card>
  );
}
