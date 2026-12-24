import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Search, Ticket } from 'lucide-react';
import { bookingLookupSchema } from '@cinema/shared';
import { cancelBookingByCode } from '@/api/bookingCancelApi';
import { bookingLookupErrorMessage, lookupBookingTicket } from '@/api/bookingLookupApi';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { CancelBookingDialog, CancellationNotice } from './CancelBookingDialog';
import { TicketDetails } from './TicketDetails';
import './ticket-print.css';

export function TicketLookupPage() {
  const [ticket, setTicket] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancellation, setCancellation] = useState(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(bookingLookupSchema),
    defaultValues: { bookingCode: '' },
  });

  async function submit(input) {
    setTicket(null);
    setCancellation(null);
    try {
      setTicket(await lookupBookingTicket(input));
    } catch (error) {
      setError('root', { message: bookingLookupErrorMessage(error) });
    }
  }

  async function cancelTicket({ customerEmail, reason }) {
    const result = await cancelBookingByCode({ bookingCode: ticket.bookingCode, customerEmail, reason });
    setTicket({ ...ticket, status: result.status });
    setCancellation(result);
    setCancelling(false);
  }

  const codeError = errors.bookingCode?.message;

  return (
    <div className="mx-auto max-w-3xl space-y-5 print:space-y-0">
      <section aria-labelledby="lookup-title" className="print:hidden">
        <Card className="p-5 sm:p-7">
          <div className="mb-6 flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-rose-500/10 text-rose-400">
              <Ticket aria-hidden="true" className="size-5" />
            </span>
            <div>
              <h1 id="lookup-title" className="text-2xl font-bold tracking-tight text-[#EEF0F5] sm:text-3xl">
                Tra cứu vé đặt
              </h1>
              <p id="booking-code-hint" className="mt-1 text-sm leading-6 text-slate-400">
                Nhập mã đặt chỗ trong email xác nhận để xem thông tin vé, in vé hoặc hủy vé.
              </p>
            </div>
          </div>

          <form noValidate aria-busy={isSubmitting} onSubmit={handleSubmit(submit, () => setTicket(null))}>
            <label htmlFor="booking-code" className="mb-2 block text-sm font-medium text-[#EEF0F5]">Mã đặt chỗ</label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Input
                id="booking-code"
                {...register('bookingCode')}
                required
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="none"
                aria-invalid={Boolean(codeError)}
                aria-describedby={codeError ? 'booking-code-hint booking-code-error' : 'booking-code-hint'}
                className="h-11 text-base sm:text-sm"
              />
              <Button type="submit" className="h-11 shrink-0 sm:min-w-32" disabled={isSubmitting}>
                <Search className="size-4" aria-hidden="true" />
                {isSubmitting ? 'Đang tra cứu…' : 'Tra cứu vé'}
              </Button>
            </div>
            {codeError && <p id="booking-code-error" className="mt-2 text-sm text-rose-300">{codeError}</p>}
            {errors.root?.message && (
              <p role="alert" className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
                {errors.root.message}
              </p>
            )}
          </form>
        </Card>
      </section>

      {cancellation && !isSubmitting && <CancellationNotice result={cancellation} />}
      {ticket && !isSubmitting && <TicketDetails ticket={ticket} onCancelRequest={() => setCancelling(true)} />}
      {ticket && cancelling && (
        <CancelBookingDialog ticket={ticket} askEmail onCancel={cancelTicket} onClose={() => setCancelling(false)} />
      )}
    </div>
  );
}
