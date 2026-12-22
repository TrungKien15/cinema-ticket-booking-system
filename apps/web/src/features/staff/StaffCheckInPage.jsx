import { useCallback, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, Navigate } from 'react-router-dom';
import { CheckCircle2, Keyboard, QrCode, ScanLine, XCircle } from 'lucide-react';
import { bookingLookupSchema } from '@cinema/shared';
import { useAuth } from '@/features/auth/AuthContext';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn, formatDateTimeVN, formatTimeVN } from '@/lib/utils';
import { QrScanner } from './QrScanner';
import { canCheckIn, checkInErrorMessage, checkInTicket, readCinemaName, readCurrentUser } from './staffApi';
import { parseTicketQr } from './ticketQr';

const HISTORY_LIMIT = 8;

function ModeButton({ active, icon: Icon, children, ...props }) {
  return (
    <button type="button" aria-pressed={active} className={cn(
      'flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-rose-500',
      active ? 'bg-[#11141C] text-rose-400 shadow-sm' : 'text-slate-400 hover:text-[#EEF0F5]',
    )} {...props}>
      <Icon aria-hidden="true" className="size-4" />{children}
    </button>
  );
}

function ManualEntry({ onSubmit, disabled }) {
  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(bookingLookupSchema),
    defaultValues: { bookingCode: '' },
  });
  const codeError = errors.bookingCode?.message;

  return (
    <form noValidate className="space-y-3" onSubmit={handleSubmit(async ({ bookingCode }) => {
      if (await onSubmit({ bookingCode })) reset();
    })}>
      <label htmlFor="staff-booking-code" className="block text-sm font-medium text-slate-300">Mã đặt chỗ</label>
      <Input id="staff-booking-code" autoComplete="off" autoCapitalize="characters" spellCheck={false}
        placeholder="VD: K47A-QAXP-820" aria-invalid={Boolean(codeError)}
        aria-describedby={codeError ? 'staff-booking-code-error' : undefined}
        className="h-12 font-mono text-lg uppercase tracking-wider" {...register('bookingCode')} />
      {codeError && <p id="staff-booking-code-error" className="text-sm text-rose-300">{codeError}</p>}
      <Button type="submit" className="h-11 w-full" disabled={disabled}>{disabled ? 'Đang kiểm tra…' : 'Soát vé'}</Button>
    </form>
  );
}

function ResultPanel({ result }) {
  if (!result) {
    return (
      <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/12 p-6 text-center text-slate-400">
        <ScanLine aria-hidden="true" className="size-10" />
        <p>Quét mã QR hoặc nhập mã đặt chỗ để kiểm tra vé.</p>
      </div>
    );
  }

  if (!result.ok) {
    return (
      <div className="rounded-xl border-2 border-rose-500/40 bg-rose-500/10 p-6 text-rose-100">
        <div className="flex items-center gap-3">
          <XCircle aria-hidden="true" className="size-10 shrink-0 text-rose-400" />
          <div>
            <p className="text-xl font-bold">Không hợp lệ</p>
            <p className="mt-1">{result.message}</p>
          </div>
        </div>
        {result.bookingCode && <p className="mt-4 text-sm">Mã đặt chỗ: <span className="font-mono font-semibold">{result.bookingCode}</span></p>}
        {result.checkedInAt && <p className="mt-1 text-sm">Đã soát lúc {formatDateTimeVN(result.checkedInAt)}.</p>}
      </div>
    );
  }

  const { ticket } = result;
  return (
    <div className="rounded-xl border-2 border-emerald-500/30 bg-emerald-500/10 p-6 text-emerald-50">
      <div className="flex items-center gap-3">
        <CheckCircle2 aria-hidden="true" className="size-10 shrink-0 text-emerald-400" />
        <div>
          <p className="text-xl font-bold">Hợp lệ — mời khách vào</p>
          <p className="mt-1 font-mono text-sm">{ticket.bookingCode}</p>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-emerald-300">Phim</dt><dd className="font-semibold">{ticket.movieTitle} · {ticket.format}</dd>
        <dt className="text-emerald-300">Suất chiếu</dt><dd className="font-semibold">{formatDateTimeVN(ticket.startsAt)}</dd>
        <dt className="text-emerald-300">Phòng</dt><dd className="font-semibold">{ticket.roomName}</dd>
        <dt className="text-emerald-300">Ghế</dt><dd className="text-lg font-bold">{ticket.seats.join(', ') || '—'}</dd>
        <dt className="text-emerald-300">Khách hàng</dt><dd>{ticket.customerName}</dd>
      </dl>
    </div>
  );
}

export function StaffCheckInPage() {
  const { status, accessToken } = useAuth();
  const [mode, setMode] = useState('scan');
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);

  const me = useQuery({
    queryKey: ['auth-me', accessToken],
    queryFn: ({ signal }) => readCurrentUser(accessToken, signal),
    enabled: status === 'authenticated',
    retry: false, gcTime: 0, staleTime: 0,
  });
  const cinemaId = me.data?.cinemaId;
  const cinemaName = useQuery({
    queryKey: ['cinema-name', cinemaId],
    queryFn: ({ signal }) => readCinemaName(cinemaId, signal),
    enabled: Boolean(cinemaId),
    retry: false,
  });

  const checkIn = useMutation({ mutationFn: (input) => checkInTicket(input, accessToken) });
  const { mutateAsync, isPending } = checkIn;

  const submit = useCallback(async (input) => {
    try {
      const ticket = await mutateAsync(input);
      setResult({ ok: true, ticket });
      setHistory((items) => [
        { bookingCode: ticket.bookingCode, seats: ticket.seats, checkedInAt: ticket.checkedInAt },
        ...items,
      ].slice(0, HISTORY_LIMIT));
      return true;
    } catch (error) {
      setResult({
        ok: false,
        bookingCode: input.bookingCode,
        message: checkInErrorMessage(error),
        checkedInAt: error?.code === 'ALREADY_CHECKED_IN' ? error.details?.checkedInAt : null,
      });
      return false;
    }
  }, [mutateAsync]);

  const handleScan = useCallback((text) => {
    if (isPending) return;
    const input = parseTicketQr(text);
    if (!input) {
      setResult({ ok: false, message: 'Mã QR này không phải vé của hệ thống.' });
      return;
    }
    void submit(input);
  }, [isPending, submit]);

  const login = <Navigate to="/login" replace state={{ returnTo: '/staff/check-in' }} />;
  if (status === 'loading') return <p role="status" className="p-6 text-slate-400">Đang khôi phục phiên…</p>;
  if (status === 'anonymous' || me.error?.status === 401) return login;
  if (me.isPending) return <p role="status" className="p-6 text-slate-400">Đang kiểm tra quyền truy cập…</p>;

  if (me.isError || !canCheckIn(me.data)) {
    const denied = !me.isError || me.error?.status === 403;
    return (
      <main className="mx-auto max-w-lg space-y-4 px-5 py-12">
        <h1 className="text-2xl font-bold">{denied ? 'Không có quyền truy cập' : 'Chưa thể tải trang soát vé'}</h1>
        <p role="alert" className="text-sm text-slate-400">
          {denied ? 'Trang này dành cho nhân viên soát vé, quản lý rạp và quản trị viên đang hoạt động.' : 'Vui lòng kiểm tra kết nối và thử lại.'}
        </p>
        {!denied && <Button onClick={() => me.refetch()}>Thử lại</Button>}
        <Link to="/" className="block text-sm font-medium text-rose-400 underline">Về trang đặt vé</Link>
      </main>
    );
  }

  const user = me.data;
  const cinemaLabel = user.role === 'admin' && !cinemaId ? 'Tất cả cụm rạp' : cinemaName.data;
  const canManage = ['manager', 'admin'].includes(user.role);

  return (
    <div className="min-h-screen bg-[#090B11] text-[#EEF0F5]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#11141C] px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-rose-500/10 text-rose-400"><QrCode aria-hidden="true" className="size-5" /></span>
          <div>
            <h1 className="text-lg font-bold">Soát vé</h1>
            <p className="text-sm text-slate-400">{[user.fullName, cinemaLabel].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        <Link to={canManage ? '/admin' : '/'} className="rounded-lg border border-white/12 px-3 py-2 text-sm font-medium hover:bg-white/[0.05]">
          {canManage ? 'Về trang quản trị' : 'Về trang đặt vé'}
        </Link>
      </header>

      <main className="mx-auto grid max-w-5xl gap-6 px-5 py-6 sm:px-8 lg:grid-cols-[minmax(0,420px)_1fr]">
        <Card className="space-y-4 p-5">
          <div role="group" aria-label="Cách soát vé" className="flex gap-1 rounded-xl bg-white/[0.06] p-1">
            <ModeButton active={mode === 'scan'} icon={ScanLine} onClick={() => setMode('scan')}>Quét QR</ModeButton>
            <ModeButton active={mode === 'manual'} icon={Keyboard} onClick={() => setMode('manual')}>Nhập mã</ModeButton>
          </div>
          {mode === 'scan'
            ? <QrScanner onDetected={handleScan} paused={isPending} />
            : <ManualEntry onSubmit={submit} disabled={isPending} />}
        </Card>

        <section aria-label="Kết quả soát vé" className="space-y-6">
          <div aria-live="assertive">
            <ResultPanel result={result} />
          </div>
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-slate-300">Lượt soát gần đây</h2>
            {history.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">Chưa có vé nào được soát trong phiên này.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {history.map((item) => (
                  <li key={`${item.bookingCode}-${item.checkedInAt}`} className="flex items-center justify-between gap-3 py-2">
                    <span className="font-mono font-semibold">{item.bookingCode}</span>
                    <span className="text-slate-400">{item.seats.join(', ')}</span>
                    <time dateTime={item.checkedInAt} className="text-slate-400">{formatTimeVN(item.checkedInAt)}</time>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      </main>
    </div>
  );
}
