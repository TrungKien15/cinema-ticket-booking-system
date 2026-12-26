import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Clock, Film, Home, Mail, Search } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router';
import { bookingLookupErrorMessage, lookupBookingTicket } from '../../../api/bookingLookupApi.js';
import { Alert, AlertDescription, AlertTitle } from '../../../components/ui/alert.jsx';
import { Card } from '../../../components/ui/card.jsx';
import { Skeleton } from '../../../components/ui/skeleton.jsx';
import { cn } from '../../../lib/utils.js';
import { clearPersistedBookingState } from '../context/bookingReducer.js';
import { getConfirmationStorageKey } from '../payment/paymentConfig.js';
import { TicketCard } from './TicketCard.jsx';
import { normalizeConfirmationTicket } from './ticketQrUtils.js';

// The API allows 20 lookups a minute.
const PENDING_POLL_MS = 4_000;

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

/** What the page announces for a ticket. Only a usable ticket shows its QR code. */
function headingFor(ticket) {
  if (ticket.showtimeCancelled && ticket.status !== 'cancelled') {
    return { title: 'Vé không còn sử dụng được', text: 'Suất chiếu của vé này đã bị rạp hủy.' };
  }
  switch (ticket.status) {
    case 'confirmed':
      return {
        usable: true,
        title: 'Đặt vé thành công!',
        text: 'Vé điện tử của bạn đã sẵn sàng. Vui lòng xuất trình mã QR bên dưới tại quầy soát vé hoặc lưu mã đặt chỗ để tra cứu khi cần.',
      };
    case 'pending':
      return {
        waiting: true,
        title: 'Đang chờ xác nhận thanh toán',
        text: 'Mã QR sẽ hiện ở đây khi hệ thống xác nhận thanh toán. Bạn có thể lưu mã đặt chỗ để tra cứu lại.',
      };
    case 'checked_in':
      return { title: 'Vé đã được soát', text: 'Vé này đã được dùng để vào rạp.' };
    case 'cancelled':
      return { title: 'Vé đã hủy', text: 'Vé này không còn sử dụng được.' };
    default:
      return { title: 'Đơn đặt vé đã hết hạn', text: 'Đơn không được thanh toán kịp thời gian giữ ghế nên không còn hiệu lực.' };
  }
}

export function ConfirmationPage() {
  const { bookingCode = '' } = useParams();
  const location = useLocation();

  const localSnapshot = useMemo(
    () => location.state?.booking || readPersistedConfirmation(bookingCode),
    [bookingCode, location.state],
  );

  const shouldLookup = !localSnapshot;
  const {
    data: lookedUpTicket,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['confirmation-ticket', bookingCode],
    queryFn: () => lookupBookingTicket({ bookingCode }),
    // The snapshot may be old: the ticket can have been cancelled or checked in since it was saved.
    enabled: Boolean(bookingCode),
    retry: false,
    staleTime: 0,
    refetchInterval: (query) => (query.state.data?.status === 'pending' ? PENDING_POLL_MS : false),
  });

  const ticket = useMemo(() => {
    if (localSnapshot) {
      const merged =
        lookedUpTicket
          ? {
              ...localSnapshot,
              status: lookedUpTicket.status || localSnapshot.status,
              paidAt: lookedUpTicket.paidAt || localSnapshot.paidAt,
              showtimeCancelled: Boolean(lookedUpTicket.showtimeCancelled),
            }
          : localSnapshot;
      return normalizeConfirmationTicket(merged, bookingCode);
    }

    return lookedUpTicket ? normalizeConfirmationTicket(lookedUpTicket, bookingCode) : null;
  }, [bookingCode, localSnapshot, lookedUpTicket]);

  useEffect(() => {
    if (
      !bookingCode ||
      !localSnapshot ||
      localSnapshot.status !== 'pending' ||
      !lookedUpTicket?.status ||
      lookedUpTicket.status === 'pending'
    ) {
      return;
    }

    try {
      window.sessionStorage.setItem(
        getConfirmationStorageKey(bookingCode),
        JSON.stringify({
          ...localSnapshot,
          status: lookedUpTicket.status,
          paidAt: lookedUpTicket.paidAt || localSnapshot.paidAt,
          showtimeCancelled: Boolean(lookedUpTicket.showtimeCancelled),
        }),
      );
    } catch {
      // Ignore storage errors
    }
  }, [bookingCode, localSnapshot, lookedUpTicket]);

  const heading = ticket && headingFor(ticket);
  const HeadingIcon = heading?.usable ? CheckCircle2 : heading?.waiting ? Clock : AlertCircle;

  useEffect(() => {
    if (ticket?.showtimeId) {
      clearPersistedBookingState(ticket.showtimeId);
    }
  }, [ticket?.showtimeId]);

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      {shouldLookup && isLoading ? (
        <Card className="space-y-4 rounded-2xl border-white/[0.08] bg-[#11141C] p-6 shadow-none">
          <Skeleton className="h-7 w-56 bg-white/10" />
          <Skeleton className="h-4 w-80 bg-white/10" />
          <Skeleton className="h-64 w-full bg-white/10" />
        </Card>
      ) : null}

      {shouldLookup && error && !isLoading ? (
        <Alert
          variant="destructive"
          className="border-rose-500/40 bg-rose-500/12 text-rose-100"
        >
          <AlertCircle className="h-4 w-4 text-rose-300" aria-hidden="true" />
          <AlertTitle className="text-rose-100">Không thể tải thông tin vé điện tử</AlertTitle>
          <AlertDescription className="text-rose-200">
            {bookingLookupErrorMessage(error)}
          </AlertDescription>
        </Alert>
      ) : null}

      {ticket ? (
        <>
          <div className="flex flex-col items-center gap-2 text-center print:hidden">
            <HeadingIcon
              className={cn('h-11 w-11', heading.usable ? 'text-emerald-400' : heading.waiting ? 'text-amber-300' : 'text-slate-400')}
              aria-hidden="true"
            />
            <h1 className="text-2xl font-semibold text-[#EEF0F5]">{heading.title}</h1>
            <p className="max-w-xl text-sm text-slate-400">{heading.text}</p>
          </div>

          {ticket.showtimeCancelled ? (
            <Alert
              variant="destructive"
              className="border-rose-500/40 bg-rose-500/12 text-rose-100"
            >
              <AlertCircle className="h-4 w-4 text-rose-300" aria-hidden="true" />
              <AlertTitle className="text-rose-100">Suất chiếu đã bị hủy</AlertTitle>
              <AlertDescription className="text-rose-200">
                Rạp đã thông báo hủy suất chiếu này. Vui lòng liên hệ bộ phận hỗ trợ hoặc tra cứu
                vé để kiểm tra trạng thái hoàn tiền.
              </AlertDescription>
            </Alert>
          ) : null}

          {heading.usable && ticket.customerInfo?.email ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200 print:hidden">
              <Mail className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
              <span>
                Bản sao vé điện tử đã được gửi tới email{' '}
                <strong className="font-medium text-white">{ticket.customerInfo.email}</strong>.
              </span>
            </div>
          ) : null}

          <TicketCard ticket={ticket} showQr={Boolean(heading.usable)} />
        </>
      ) : null}

      <div className="flex flex-wrap justify-center gap-3 print:hidden">
        <Link
          to="/lookup"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-white/12 bg-[#1A1E28] px-4 py-2 text-sm font-medium text-[#EEF0F5] transition-colors hover:bg-[#232836] hover:text-white focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090B11] focus-visible:outline-none"
        >
          <Search className="h-4 w-4 text-slate-400" aria-hidden="true" />
          Tra cứu vé
        </Link>

        <Link
          to="/movies"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-white/12 bg-[#1A1E28] px-4 py-2 text-sm font-medium text-[#EEF0F5] transition-colors hover:bg-[#232836] hover:text-white focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090B11] focus-visible:outline-none"
        >
          <Film className="h-4 w-4 text-slate-400" aria-hidden="true" />
          Đặt vé phim khác
        </Link>

        <Link
          to="/"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-rose-500 focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090B11] focus-visible:outline-none"
        >
          <Home className="h-4 w-4" aria-hidden="true" />
          Về trang chủ
        </Link>
      </div>
    </div>
  );
}
