import { useContext, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  CreditCard,
  Loader2,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { isHoldExpiredError } from '@/api/bookingApi';
import { USE_MOCK } from '@/api/client';
import {
  generatePaymentAttemptId,
  getBookingPaymentStatus,
  usePayBooking,
} from '@/api/paymentApi';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AuthContext } from '@/features/auth/AuthContext';
import { cn, formatCurrencyVND } from '@/lib/utils';
import { BOOKING_ACTIONS } from '../context/bookingActions';
import { useBooking } from '../context/bookingContext';
import { PaymentSummary } from './PaymentSummary';
import {
  PAYMENT_METHOD_OPTIONS,
  SIMULATION_OUTCOME_OPTIONS,
  getConfirmationStorageKey,
  getPaymentFailureMessage,
} from './paymentConfig';

const METHOD_ICONS = {
  e_wallet: Smartphone,
  bank_transfer: Banknote,
  card: CreditCard,
};

async function syncPaymentConfirmation({ bookingId, holdToken, bookingCode, accessToken }) {
  const maxAttempts = 5;
  let latestTicket = null;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      latestTicket = await getBookingPaymentStatus({
        bookingId,
        holdToken,
        bookingCode,
        accessToken,
      });
      if (latestTicket?.status === 'confirmed' || latestTicket?.status === 'checked_in') {
        return latestTicket;
      }
    } catch {
      // Non-blocking: webhook confirmation may still be in flight
    }

    if (attempt < maxAttempts - 1) {
      await new Promise((resolve) => globalThis.setTimeout(resolve, 600));
    }
  }

  return latestTicket;
}

export function PaymentStep({ showtime, onHoldExpired, onCancelSession }) {
  const navigate = useNavigate();
  const {
    state,
    dispatch,
    seatTotal,
    comboTotal,
    grandTotal,
    clearBookingSession,
  } = useBooking();

  const auth = useContext(AuthContext) || {
    status: 'anonymous',
    isAuthenticated: false,
    accessToken: null,
  };

  const payMutation = usePayBooking();
  const [selectedMethod, setSelectedMethod] = useState(
    PAYMENT_METHOD_OPTIONS[0]?.id ?? 'e_wallet'
  );
  const [selectedOutcome, setSelectedOutcome] = useState('succeeded');
  const [paymentError, setPaymentError] = useState(null);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const rotateAttemptId = () => {
    const nextAttemptId = generatePaymentAttemptId();
    dispatch({
      type: BOOKING_ACTIONS.SET_PAYMENT_INTENT,
      payload: {
        transactionCode: state.transactionCode,
        paymentAttemptId: nextAttemptId,
        paymentExpiresAt: state.paymentExpiresAt,
      },
    });
    return nextAttemptId;
  };

  const handlePaySubmit = async () => {
    setPaymentError(null);
    const attemptId = state.paymentAttemptId || rotateAttemptId();

    try {
      const result = await payMutation.mutateAsync({
        bookingId: state.bookingId,
        holdToken: state.holdToken,
        attemptId,
        method: selectedMethod,
        outcome: selectedOutcome,
        amountVnd: grandTotal,
        bookingCode: state.bookingCode,
        accessToken: auth.isAuthenticated ? auth.accessToken : null,
      });

      if (result.outcome === 'succeeded') {
        const resolvedCode = result.bookingCode || state.bookingCode || 'CINBOOKING';
        const resolvedBookingId = result.bookingId || state.bookingId;
        const accessToken = auth.isAuthenticated ? auth.accessToken : null;

        let syncedTicket = null;
        if (!USE_MOCK && resolvedBookingId) {
          syncedTicket = await syncPaymentConfirmation({
            bookingId: resolvedBookingId,
            holdToken: state.holdToken,
            bookingCode: resolvedCode,
            accessToken,
          });
        }

        const snapshot = {
          bookingId: resolvedBookingId,
          bookingCode: syncedTicket?.bookingCode || resolvedCode,
          showtimeId: state.showtimeId,
          movieTitle: syncedTicket?.movieTitle ?? showtime?.movieTitle ?? '',
          cinemaName: syncedTicket?.cinemaName ?? showtime?.cinemaName ?? '',
          roomName: syncedTicket?.roomName ?? showtime?.roomName ?? '',
          format: syncedTicket?.format ?? showtime?.format ?? '',
          startsAt: syncedTicket?.startsAt ?? showtime?.startsAt ?? null,
          status: syncedTicket?.status || (USE_MOCK ? 'confirmed' : 'pending'),
          seats: state.selectedSeats,
          combos: state.selectedCombos,
          customerInfo: state.customerInfo,
          seatTotal,
          comboTotal,
          grandTotal: syncedTicket?.totalAmountVnd || result.amountVnd || grandTotal,
          paymentMethod: result.method || selectedMethod,
          transactionCode: result.transactionCode || state.transactionCode,
          paidAt: syncedTicket?.paidAt || new Date().toISOString(),
          ...(syncedTicket?.verificationToken
            ? { verificationToken: syncedTicket.verificationToken }
            : {}),
        };

        try {
          window.sessionStorage.setItem(
            getConfirmationStorageKey(resolvedCode),
            JSON.stringify(snapshot)
          );
        } catch {
          // Ignore storage errors
        }

        // Clear booking_${showtimeId} BEFORE navigating so browser Back cannot return to stale Step 4
        clearBookingSession();
        navigate(`/booking/confirmation/${encodeURIComponent(resolvedCode)}`, {
          replace: true,
          state: { booking: snapshot },
        });
        return;
      }

      rotateAttemptId();
      setPaymentError(getPaymentFailureMessage(result.outcome));
    } catch (err) {
      if (isHoldExpiredError(err)) {
        onHoldExpired?.();
        return;
      }

      if (err?.code === 'PAYMENT_ATTEMPT_CONFLICT') {
        rotateAttemptId();
      }

      setPaymentError(
        err?.message || 'Thanh toán không thành công. Vui lòng thử lại hoặc đổi phương thức khác.'
      );
    }
  };

  const handleConfirmCancel = async () => {
    if (payMutation.isPending) {
      return;
    }
    setConfirmCancelOpen(false);
    await onCancelSession?.();
  };

  const isLocked = Boolean(state.transactionCode);

  return (
    <section aria-labelledby="payment-step-heading" className="space-y-4">
      <Dialog open={confirmCancelOpen} onOpenChange={setConfirmCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hủy phiên thanh toán hiện tại?</DialogTitle>
            <DialogDescription>
              Thao tác này sẽ giải phóng toàn bộ ghế đang giữ và đưa bạn về Bước 1 để chọn lại
              ghế hoặc combo.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmCancelOpen(false)}>
              Tiếp tục thanh toán
            </Button>
            <Button variant="destructive" onClick={handleConfirmCancel}>
              Xác nhận hủy phiên
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="space-y-1">
        <h2 id="payment-step-heading" className="text-lg font-semibold text-[#EEF0F5] sm:text-xl">
          Bước 4: Thanh toán giả lập
        </h2>
        <p className="text-sm text-slate-400">
          Chọn phương thức thanh toán và kết quả mô phỏng để hoàn tất đơn đặt vé
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
        <Card className="rounded-2xl border-white/[0.08] bg-[#11141C] text-[#EEF0F5] shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#EEF0F5]">
              <Wallet className="h-4 w-4 text-slate-400" aria-hidden="true" />
              <span>Phương thức thanh toán</span>
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-5">
            {paymentError && (
              <Alert
                variant="destructive"
                role="alert"
                className="border-rose-500/40 bg-rose-500/12 text-rose-100"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
                <div>
                  <AlertTitle className="text-rose-100">Thanh toán chưa thành công</AlertTitle>
                  <AlertDescription className="text-rose-200">{paymentError}</AlertDescription>
                </div>
              </Alert>
            )}

            <div role="radiogroup" aria-label="Chọn phương thức thanh toán" className="space-y-2.5">
              {PAYMENT_METHOD_OPTIONS.map((option) => {
                const Icon = METHOD_ICONS[option.id] || CreditCard;
                const isSelected = selectedMethod === option.id;

                return (
                  <label
                    key={option.id}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors',
                      isSelected
                        ? 'border-rose-500/70 bg-rose-500/[0.08]'
                        : 'border-white/10 bg-[#0B0D14] hover:border-white/20'
                    )}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={option.id}
                      checked={isSelected}
                      disabled={payMutation.isPending}
                      onChange={() => {
                        setPaymentError(null);
                        setSelectedMethod(option.id);
                      }}
                      className="mt-1 h-4 w-4 accent-rose-500 focus:ring-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <div className="flex flex-1 items-start gap-2.5">
                      <Icon
                        className={cn(
                          'mt-0.5 h-5 w-5 shrink-0',
                          isSelected ? 'text-rose-400' : 'text-slate-400'
                        )}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-medium text-[#EEF0F5]">{option.label}</p>
                        <p className="text-xs text-slate-400">{option.description}</p>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#0B0D14] p-3.5">
              <label
                htmlFor="payment-simulation-outcome"
                className="flex items-center gap-1.5 text-sm font-medium text-[#EEF0F5]"
              >
                <ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <span>Chế độ mô phỏng cổng thanh toán</span>
              </label>
              <select
                id="payment-simulation-outcome"
                value={selectedOutcome}
                disabled={payMutation.isPending}
                onChange={(e) => {
                  setPaymentError(null);
                  setSelectedOutcome(e.target.value);
                }}
                className="flex h-10 w-full rounded-lg border border-white/12 bg-[#11141C] px-3 text-sm text-[#EEF0F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {SIMULATION_OUTCOME_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id} className="bg-[#11141C] text-[#EEF0F5]">
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-400">
                {SIMULATION_OUTCOME_OPTIONS.find((o) => o.id === selectedOutcome)?.description}
              </p>
            </div>
          </CardContent>

          <CardFooter className="flex flex-col-reverse gap-2 border-t border-white/[0.08] pt-5 sm:flex-row sm:justify-between">
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              {!isLocked && (
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-lg border-white/12 bg-[#1A1E28] text-[#EEF0F5] hover:bg-[#232836] hover:text-white"
                  disabled={payMutation.isPending}
                  onClick={() => dispatch({ type: BOOKING_ACTIONS.PREV_STEP })}
                >
                  Quay lại thông tin
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                className="rounded-lg border-rose-500/35 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 hover:text-rose-100"
                disabled={payMutation.isPending}
                onClick={() => setConfirmCancelOpen(true)}
              >
                Hủy phiên &amp; chọn lại
              </Button>
            </div>

            <Button
              type="button"
              className="w-full rounded-lg bg-rose-600 font-medium text-white tabular-nums transition-[background-color,transform] duration-150 hover:bg-rose-500 active:scale-[0.97] sm:w-auto"
              disabled={payMutation.isPending || grandTotal <= 0}
              onClick={handlePaySubmit}
            >
              {payMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Đang xử lý thanh toán...</span>
                </>
              ) : (
                `Thanh toán ngay (${formatCurrencyVND(grandTotal)})`
              )}
            </Button>
          </CardFooter>
        </Card>

        <PaymentSummary
          bookingCode={state.bookingCode}
          customerInfo={state.customerInfo}
          selectedSeats={state.selectedSeats}
          selectedCombos={state.selectedCombos}
          seatTotal={seatTotal}
          comboTotal={comboTotal}
          grandTotal={grandTotal}
          isLocked={isLocked}
        />
      </div>
    </section>
  );
}
