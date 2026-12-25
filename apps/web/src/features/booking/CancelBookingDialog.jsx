import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { cancelBookingByCodeSchema, cancelBookingSchema } from '@cinema/shared';
import { cancelBookingErrorMessage, previewCancellation } from '@/api/bookingCancelApi';
import { Button } from '@/components/ui/button';
import { formatCurrencyVND, formatDateTimeVN } from '@/lib/utils';
import { CheckoutFormField } from './checkout/CheckoutFormField';

const guestSchema = cancelBookingByCodeSchema.omit({ bookingCode: true });
const emptyToUndefined = (value) => value?.trim() || undefined;

/**
 * Asks for confirmation before cancelling a ticket, since a cancellation cannot be undone.
 * With `askEmail` the customer also enters the booking email, which the API checks for guests.
 * `onCancel` receives { customerEmail, reason } and performs the cancellation.
 */
export function CancelBookingDialog({ ticket, askEmail = false, onCancel, onClose }) {
  const dialog = useRef(null);
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(askEmail ? guestSchema : cancelBookingSchema),
  });
  const refund = previewCancellation(ticket);

  useEffect(() => {
    dialog.current.showModal();
  }, []);

  async function submit(values) {
    setError('');
    try {
      await onCancel(values);
    } catch (failure) {
      setError(cancelBookingErrorMessage(failure));
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="cancel-booking-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isSubmitting) onClose();
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-[#11141C] p-5 text-[#EEF0F5] shadow-2xl backdrop:bg-black/70 sm:p-6"
    >
      <form noValidate aria-busy={isSubmitting} onSubmit={handleSubmit(submit)} className="space-y-4">
        <div className="space-y-1.5">
          <h2 id="cancel-booking-title" className="text-xl font-bold">Hủy vé {ticket.bookingCode}?</h2>
          <p className="text-sm leading-6 text-slate-400">
            {ticket.movieTitle} · {formatDateTimeVN(ticket.startsAt)} · Ghế {ticket.seats.join(', ')}
          </p>
        </div>

        <div className="space-y-2 rounded-lg border border-amber-400/25 bg-amber-400/10 p-4 text-sm leading-6 text-amber-100">
          {refund?.eligible && (
            <p className="font-semibold">
              Hoàn tiền dự kiến: {formatCurrencyVND(refund.refundAmountVnd)} ({refund.refundPercentage}%)
            </p>
          )}
          <ul className="list-disc space-y-0.5 pl-5">
            <li>Trước giờ chiếu từ 24 giờ: hoàn 100%.</li>
            <li>Trước giờ chiếu từ 2 đến dưới 24 giờ: hoàn 50%.</li>
            <li>Dưới 2 giờ: không thể hủy vé.</li>
            <li>Suất chiếu bị rạp hủy: hoàn 100%.</li>
          </ul>
          <p>Thao tác này không thể hoàn tác và ghế sẽ được mở bán lại.</p>
        </div>

        <fieldset disabled={isSubmitting} className="space-y-4">
          {askEmail && (
            <CheckoutFormField
              id="cancel-email"
              label="Email đã dùng khi đặt vé"
              type="email"
              autoComplete="email"
              required
              error={errors.customerEmail?.message}
              {...register('customerEmail', { setValueAs: (value) => value?.trim() ?? '' })}
            />
          )}
          <CheckoutFormField
            id="cancel-reason"
            label="Lý do hủy (không bắt buộc)"
            maxLength={255}
            error={errors.reason && 'Lý do tối đa 255 ký tự.'}
            {...register('reason', { setValueAs: emptyToUndefined })}
          />
        </fieldset>

        {error && (
          <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-white/[0.08] pt-4 sm:flex-row sm:justify-end">
          <Button variant="outline" className="h-11" onClick={onClose} disabled={isSubmitting}>Giữ lại vé</Button>
          <Button type="submit" variant="destructive" className="h-11" disabled={isSubmitting}>
            {isSubmitting ? 'Đang hủy vé…' : 'Xác nhận hủy vé'}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

/** Reports a finished cancellation with the refund the API actually granted. */
export function CancellationNotice({ result }) {
  return (
    <p role="status" className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-sm leading-6 text-emerald-200 print:hidden">
      Đã hủy vé {result.bookingCode}. Số tiền hoàn: {formatCurrencyVND(result.refundAmountVnd)} ({result.refundPercentage}%).
    </p>
  );
}
