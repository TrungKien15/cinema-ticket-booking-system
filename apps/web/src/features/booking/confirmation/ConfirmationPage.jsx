import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Film, Home, Mail, Search } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { bookingLookupErrorMessage, lookupBookingTicket } from '../../../api/bookingLookupApi.js';
import { Alert, AlertDescription, AlertTitle } from '../../../components/ui/alert.jsx';
import { Card } from '../../../components/ui/card.jsx';
import { Skeleton } from '../../../components/ui/skeleton.jsx';
import { clearPersistedBookingState } from '../context/bookingReducer.js';
import { getConfirmationStorageKey } from '../payment/paymentConfig.js';
import { TicketCard } from './TicketCard.jsx';
import { normalizeConfirmationTicket } from './ticketQrUtils.js';

function readPersistedConfirmation(bookingCode) {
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
  const { bookingCode = '' } = useParams();
  const location = useLocation();

  const localSnapshot = useMemo(
    () => location.state?.booking || readPersistedConfirmation(bookingCode),
    [bookingCode, location.state],
  );

  const shouldLookup = !localSnapshot && Boolean(bookingCode);
  const {
    data: lookedUpTicket,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['confirmation-ticket', bookingCode],
    queryFn: () => lookupBookingTicket({ bookingCode }),
    enabled: shouldLookup,
    retry: false,
    staleTime: 60 * 1000,
  });

  const ticket = useMemo(() => {
    const source = localSnapshot || lookedUpTicket || null;
    if (!source) {
      return bookingCode ? normalizeConfirmationTicket({ bookingCode }, bookingCode) : null;
    }
    return normalizeConfirmationTicket(source, bookingCode);
  }, [bookingCode, localSnapshot, lookedUpTicket]);

  useEffect(() => {
    if (ticket?.showtimeId) {
      clearPersistedBookingState(ticket.showtimeId);
    }
  }, [ticket?.showtimeId]);

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      {isLoading ? (
        <Card className="space-y-4 p-6">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-80" />
          <Skeleton className="h-64 w-full" />
        </Card>
      ) : null}

      {shouldLookup && error && !isLoading ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" aria-hidden="true" />
          <AlertTitle>Không thể tải thông tin vé điện tử</AlertTitle>
          <AlertDescription>{bookingLookupErrorMessage(error)}</AlertDescription>
        </Alert>
      ) : null}

      {!isLoading && (!shouldLookup || !error) && ticket ? (
        <>
          <div className="flex flex-col items-center gap-2 text-center print:hidden">
            <CheckCircle2 className="h-12 w-12 text-emerald-600" aria-hidden="true" />
            <h1 className="text-2xl font-bold text-slate-900">Đặt vé thành công!</h1>
            <p className="max-w-xl text-sm text-slate-600">
              Vé điện tử của bạn đã sẵn sàng. Vui lòng xuất trình mã QR bên dưới tại quầy soát vé
              hoặc lưu mã đặt chỗ để tra cứu khi cần.
            </p>
          </div>

          {ticket.showtimeCancelled ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>Suất chiếu đã bị hủy</AlertTitle>
              <AlertDescription>
                Rạp đã thông báo hủy suất chiếu này. Vui lòng liên hệ bộ phận hỗ trợ hoặc tra cứu
                vé để kiểm tra trạng thái hoàn tiền.
              </AlertDescription>
            </Alert>
          ) : null}

          {ticket.customerInfo?.email ? (
            <div className="flex items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900 print:hidden">
              <Mail className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>
                Bản sao vé điện tử đã được gửi tới email{' '}
                <strong className="font-semibold">{ticket.customerInfo.email}</strong>.
              </span>
            </div>
          ) : null}

          <TicketCard ticket={ticket} />
        </>
      ) : null}

      <div className="flex flex-wrap justify-center gap-3 print:hidden">
        <Link
          to="/lookup"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 shadow-xs transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          Tra cứu vé
        </Link>

        <Link
          to="/movies"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 shadow-xs transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <Film className="h-4 w-4" aria-hidden="true" />
          Đặt vé phim khác
        </Link>

        <Link
          to="/"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <Home className="h-4 w-4" aria-hidden="true" />
          Về trang chủ
        </Link>
      </div>
    </div>
  );
}
