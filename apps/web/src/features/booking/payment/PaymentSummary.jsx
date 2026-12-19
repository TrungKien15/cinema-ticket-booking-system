import { Lock, ReceiptText } from 'lucide-react';
import { AnimatedPrice } from '@/components/motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { formatCurrencyVND } from '@/lib/utils';

export function PaymentSummary({
  bookingCode,
  customerInfo,
  selectedSeats = [],
  selectedCombos = [],
  seatTotal = 0,
  comboTotal = 0,
  grandTotal = 0,
  isLocked = false,
}) {
  return (
    <div className="lg:sticky lg:top-24 lg:self-start">
      <Card className="rounded-2xl border-white/[0.08] bg-[#11141C] text-[#EEF0F5] shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#EEF0F5]">
            <ReceiptText className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Chi tiết thanh toán</span>
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-3 text-sm">
          {bookingCode && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Mã đặt chỗ</span>
              <span className="font-mono font-semibold text-rose-300">{bookingCode}</span>
            </div>
          )}

          {customerInfo && (
            <div className="space-y-1 rounded-lg border border-white/[0.08] bg-[#0B0D14] p-2.5 text-xs text-slate-300">
              <p className="font-medium text-[#EEF0F5]">{customerInfo.fullName}</p>
              <p>{customerInfo.email}</p>
              <p className="tabular-nums">{customerInfo.phoneNumber}</p>
            </div>
          )}

          <div className="flex items-start justify-between gap-2">
            <span className="text-slate-400">Ghế đang giữ</span>
            <span className="text-right font-mono font-medium text-[#EEF0F5]">
              {selectedSeats.length > 0
                ? selectedSeats.map((s) => s.seatCode).join(', ')
                : 'Chưa chọn'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400">Tiền ghế</span>
            <span className="font-mono font-medium text-[#EEF0F5] tabular-nums">
              {formatCurrencyVND(seatTotal)}
            </span>
          </div>

          {selectedCombos.length > 0 && (
            <>
              <Separator className="bg-white/[0.08]" />
              <ul className="space-y-1.5" aria-label="Combo bắp nước thanh toán">
                {selectedCombos.map((combo) => (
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
            <span className="font-medium text-[#EEF0F5]">Tổng thanh toán</span>
            <AnimatedPrice
              value={grandTotal}
              data-testid="payment-grand-total"
              className="font-mono text-lg font-semibold text-[#EEF0F5] tabular-nums"
            />
          </div>

          {isLocked && (
            <p className="flex items-start gap-1.5 rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
              <span>
                Đơn đã khóa số tiền thanh toán. Nếu muốn đổi ghế hoặc combo, hãy chọn &ldquo;Hủy
                phiên &amp; chọn lại&rdquo;.
              </span>
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
