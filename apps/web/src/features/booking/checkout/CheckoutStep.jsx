import { useContext, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Loader2, ShieldCheck, Ticket, UserCheck, UserRound } from 'lucide-react';
import {
  getCurrentUserProfile,
  isHoldExpiredError,
  useCreateBooking,
} from '@/api/bookingApi';
import { generatePaymentAttemptId } from '@/api/paymentApi';
import { AnimatedPrice } from '@/components/motion';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { AuthContext } from '@/features/auth/AuthContext';
import { formatCurrencyVND } from '@/lib/utils';
import { BOOKING_ACTIONS } from '../context/bookingActions';
import { useBooking } from '../context/bookingContext';
import { CheckoutFormField } from './CheckoutFormField';
import { CHECKOUT_DEFAULT_VALUES, checkoutSchema } from './checkoutSchema';

const SERVER_FIELD_MAP = {
  fullName: 'fullName',
  customerName: 'fullName',
  email: 'email',
  customerEmail: 'email',
  phoneNumber: 'phoneNumber',
  customerPhone: 'phoneNumber',
};

function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `bk-${Math.random().toString(36).slice(2, 12)}`;
}

export function CheckoutStep({ onHoldExpired }) {
  const { state, dispatch, seatTotal, comboTotal, grandTotal } = useBooking();
  const auth = useContext(AuthContext) || {
    status: 'anonymous',
    isAuthenticated: false,
    accessToken: null,
  };

  const [serverError, setServerError] = useState(null);
  const [idempotencyKey] = useState(generateIdempotencyKey);
  const createBookingMutation = useCreateBooking();

  const { data: memberProfile } = useQuery({
    queryKey: ['auth-me', auth.accessToken],
    queryFn: () => getCurrentUserProfile(auth.accessToken),
    enabled: Boolean(auth.isAuthenticated && auth.accessToken),
    retry: false,
    staleTime: 60_000,
  });

  const isMemberMode = Boolean(auth.isAuthenticated && memberProfile);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, dirtyFields, isSubmitting },
  } = useForm({
    resolver: zodResolver(checkoutSchema),
    mode: 'onBlur',
    defaultValues: state.customerInfo
      ? {
          fullName: state.customerInfo.fullName ?? '',
          email: state.customerInfo.email ?? '',
          phoneNumber: state.customerInfo.phoneNumber ?? '',
          acceptTerms: true,
        }
      : CHECKOUT_DEFAULT_VALUES,
  });

  // Pre-fill untouched fields when member profile loads; retain Guest fallback if unavailable
  useEffect(() => {
    if (!memberProfile || state.customerInfo) {
      return;
    }

    const currentValues = getValues();
    if (memberProfile.fullName && !dirtyFields.fullName && !currentValues.fullName) {
      setValue('fullName', memberProfile.fullName, { shouldValidate: false });
    }
    if (memberProfile.email && !dirtyFields.email && !currentValues.email) {
      setValue('email', memberProfile.email, { shouldValidate: false });
    }
    if (memberProfile.phoneNumber && !dirtyFields.phoneNumber && !currentValues.phoneNumber) {
      setValue('phoneNumber', memberProfile.phoneNumber, { shouldValidate: false });
    }
  }, [dirtyFields, getValues, memberProfile, setValue, state.customerInfo]);

  const onSubmit = async (formData) => {
    setServerError(null);

    const customerInfo = {
      fullName: formData.fullName.trim(),
      email: formData.email.trim(),
      phoneNumber: formData.phoneNumber.trim(),
      isGuest: !isMemberMode,
    };

    try {
      const result = await createBookingMutation.mutateAsync({
        showtimeId: state.showtimeId,
        holdToken: state.holdToken,
        bookingId: state.bookingId,
        bookingCode: state.bookingCode,
        combos: state.selectedCombos,
        customerInfo,
        accessToken: auth.isAuthenticated ? auth.accessToken : null,
        idempotencyKey,
      });

      const resolvedBookingId = result.bookingId ?? state.bookingId;
      const resolvedBookingCode = result.bookingCode ?? state.bookingCode;
      const nextExpiresAt = result.payment?.expiresAt ?? result.holdExpiresAt ?? null;

      dispatch({
        type: BOOKING_ACTIONS.SET_CUSTOMER_INFO,
        payload: customerInfo,
      });
      dispatch({
        type: BOOKING_ACTIONS.SET_BOOKING_CREATED,
        payload: {
          bookingId: resolvedBookingId,
          bookingCode: resolvedBookingCode,
        },
      });
      if (nextExpiresAt) {
        dispatch({
          type: BOOKING_ACTIONS.SET_HOLD_TOKEN,
          payload: {
            holdToken: state.holdToken,
            holdExpiresAt: nextExpiresAt,
            bookingId: resolvedBookingId,
            bookingCode: resolvedBookingCode,
          },
        });
      }
      dispatch({
        type: BOOKING_ACTIONS.SET_PAYMENT_INTENT,
        payload: {
          transactionCode: result.payment?.transactionCode ?? null,
          paymentExpiresAt: nextExpiresAt ?? state.holdExpiresAt,
          paymentAttemptId: generatePaymentAttemptId(),
        },
      });
      dispatch({ type: BOOKING_ACTIONS.NEXT_STEP });
    } catch (err) {
      if (isHoldExpiredError(err)) {
        onHoldExpired?.();
        return;
      }

      if (Array.isArray(err?.details)) {
        for (const issue of err.details) {
          const fieldKey = SERVER_FIELD_MAP[issue?.field || issue?.path?.[0]];
          if (fieldKey && issue?.message) {
            setError(fieldKey, { type: 'server', message: issue.message });
          }
        }
      }

      setServerError(
        err?.message || 'Không thể tạo đơn đặt vé. Vui lòng kiểm tra thông tin và thử lại.'
      );
    }
  };

  const isBusy = isSubmitting || createBookingMutation.isPending;

  return (
    <section aria-labelledby="checkout-step-heading" className="space-y-4">
      <div className="space-y-1">
        <h2 id="checkout-step-heading" className="text-lg font-semibold text-[#EEF0F5] sm:text-xl">
          Bước 3: Nhập thông tin khách hàng
        </h2>
        <p className="text-sm text-slate-400">
          Điền thông tin liên hệ để nhận mã đặt chỗ và vé điện tử kèm mã QR qua email
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
        <Card className="rounded-2xl border-white/[0.08] bg-[#11141C] text-[#EEF0F5] shadow-none">
          <CardHeader className="pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#EEF0F5]">
                {isMemberMode ? (
                  <UserCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                ) : (
                  <UserRound className="h-4 w-4 text-slate-400" aria-hidden="true" />
                )}
                <span>Thông tin người nhận vé</span>
              </CardTitle>

              <Badge
                variant={isMemberMode ? 'secondary' : 'outline'}
                className={
                  isMemberMode
                    ? 'rounded-md border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                    : 'rounded-md border-white/12 bg-white/[0.04] font-normal text-slate-300'
                }
              >
                {isMemberMode ? 'Thành viên' : 'Khách vãng lai (Guest checkout)'}
              </Badge>
            </div>
            <p className="text-xs leading-relaxed text-slate-400 sm:text-sm">
              {isMemberMode
                ? 'Thông tin tài khoản đã được điền sẵn — bạn vẫn có thể chỉnh sửa nếu đặt hộ người khác.'
                : 'Không cần đăng nhập tài khoản. Vé điện tử và mã QR sẽ được gửi tới email bên dưới.'}
            </p>
          </CardHeader>

          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <CardContent className="space-y-4">
              {serverError && (
                <Alert variant="destructive" role="alert">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div>
                    <AlertTitle>Không thể xác nhận thông tin đặt vé</AlertTitle>
                    <AlertDescription>{serverError}</AlertDescription>
                  </div>
                </Alert>
              )}

              <CheckoutFormField
                id="checkout-fullName"
                label="Họ và tên"
                required
                placeholder="Nguyễn Văn A"
                autoComplete="name"
                error={errors.fullName?.message}
                {...register('fullName')}
              />

              <CheckoutFormField
                id="checkout-email"
                label="Email nhận vé"
                type="email"
                required
                placeholder="email@example.com"
                autoComplete="email"
                hint="Mã đặt chỗ và vé điện tử QR sẽ được gửi qua địa chỉ này."
                error={errors.email?.message}
                {...register('email')}
              />

              <CheckoutFormField
                id="checkout-phoneNumber"
                label="Số điện thoại"
                type="tel"
                required
                placeholder="0912345678"
                autoComplete="tel"
                hint="Hỗ trợ đầu số di động Việt Nam (03, 05, 07, 08, 09 hoặc +84/84)."
                error={errors.phoneNumber?.message}
                {...register('phoneNumber')}
              />

              <div className="space-y-1.5 pt-1">
                <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-200">
                  <input
                    id="checkout-acceptTerms"
                    type="checkbox"
                    aria-invalid={errors.acceptTerms ? 'true' : undefined}
                    aria-describedby={errors.acceptTerms ? 'checkout-acceptTerms-error' : undefined}
                    className="mt-0.5 h-4 w-4 rounded border-white/30 bg-[#0B0F19] accent-rose-600 focus:ring-2 focus:ring-rose-500"
                    {...register('acceptTerms')}
                  />
                  <span>
                    Tôi xác nhận thông tin liên hệ và suất chiếu đã chọn là chính xác theo chính sách
                    hủy/đổi vé của rạp.
                  </span>
                </label>
                {errors.acceptTerms?.message && (
                  <p
                    id="checkout-acceptTerms-error"
                    role="alert"
                    className="text-sm font-medium text-rose-400"
                  >
                    {errors.acceptTerms.message}
                  </p>
                )}
              </div>
            </CardContent>

            <CardFooter className="flex flex-col-reverse gap-2 border-t border-white/[0.08] pt-5 sm:flex-row sm:justify-between">
              <Button
                type="button"
                variant="outline"
                className="w-full rounded-lg border-white/12 bg-[#1A1E28] text-[#EEF0F5] hover:bg-[#232836] hover:text-white sm:w-auto"
                disabled={isBusy}
                onClick={() => dispatch({ type: BOOKING_ACTIONS.PREV_STEP })}
              >
                Quay lại chọn bắp nước
              </Button>

              <Button
                type="submit"
                className="w-full rounded-lg bg-rose-600 font-medium text-white transition-[background-color,transform] duration-150 hover:bg-rose-500 active:scale-[0.97] sm:w-auto"
                disabled={isBusy}
              >
                {isBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Đang xử lý đơn...</span>
                  </>
                ) : (
                  'Tiếp tục thanh toán'
                )}
              </Button>
            </CardFooter>
          </form>
        </Card>

        {/* Sticky Order Summary */}
        <div className="lg:sticky lg:top-24 lg:self-start">
          <Card className="rounded-2xl border-white/[0.08] bg-[#11141C] text-[#EEF0F5] shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#EEF0F5]">
                <Ticket className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <span>Tóm tắt đơn đặt vé</span>
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-400">Ghế đang giữ</span>
                <span className="text-right font-mono font-medium text-[#EEF0F5]">
                  {state.selectedSeats.length > 0
                    ? state.selectedSeats.map((s) => s.seatCode).join(', ')
                    : 'Chưa chọn'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Tiền ghế</span>
                <span className="font-mono font-medium text-[#EEF0F5] tabular-nums">
                  {formatCurrencyVND(seatTotal)}
                </span>
              </div>

              {state.selectedCombos.length > 0 && (
                <>
                  <Separator className="bg-white/[0.08]" />
                  <ul className="space-y-1.5" aria-label="Combo bắp nước đã chọn">
                    {state.selectedCombos.map((combo) => (
                      <li key={combo.id} className="flex items-start justify-between gap-2">
                        <span className="text-slate-300">
                          {combo.name} × {combo.quantity}
                        </span>
                        <span className="shrink-0 font-mono font-medium text-[#EEF0F5] tabular-nums">
                          {formatCurrencyVND(combo.unitPriceVnd * combo.quantity)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Tiền bắp nước</span>
                <span className="font-mono font-medium text-[#EEF0F5] tabular-nums">
                  {formatCurrencyVND(comboTotal)}
                </span>
              </div>

              <Separator className="bg-white/[0.08]" />

              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#EEF0F5]">Tổng cộng</span>
                <AnimatedPrice
                  value={grandTotal}
                  data-testid="checkout-grand-total"
                  className="font-mono text-lg font-semibold text-[#EEF0F5] tabular-nums"
                />
              </div>

              <p className="flex items-center gap-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                <span>Thông tin của bạn được bảo mật và chỉ dùng để phát hành vé điện tử.</span>
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
