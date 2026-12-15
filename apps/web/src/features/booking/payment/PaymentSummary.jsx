import { Lock, ReceiptText } from 'lucide-react';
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
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ReceiptText className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <span>Chi tiết thanh toán</span>
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-3 text-sm">
          {bookingCode && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-600">Mã đặt chỗ</span>
              <span className="font-mono font-bold text-indigo-700">{bookingCode}</span>
            </div>
          )}

          {customerInfo && (
            <div className="space-y-1 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">{customerInfo.fullName}</p>
              <p>{customerInfo.email}</p>
              <p>{customerInfo.phoneNumber}</p>
            </div>
          )}

          <div className="flex items-start justify-between gap-2">
            <span className="text-slate-600">Ghế đang giữ</span>
            <span className="text-right font-semibold text-slate-900">
              {selectedSeats.length > 0
                ? selectedSeats.map((s) => s.seatCode).join(', ')
                : 'Chưa chọn'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-600">Tiền ghế</span>
            <span className="font-semibold text-slate-900">{formatCurrencyVND(seatTotal)}</span>
          </div>

          {selectedCombos.length > 0 && (
            <>
              <Separator />
              <ul className="space-y-1.5" aria-label="Combo bắp nước thanh toán">
                {selectedCombos.map((combo) => (
                  <li key={combo.id} className="flex items-start justify-between gap-2">
                    <span className="text-slate-700">
                      {combo.name} × {combo.quantity}
                    </span>
                    <span className="shrink-0 font-medium text-slate-900">
                      {formatCurrencyVND(combo.unitPriceVnd * combo.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-600">Tiền bắp nước</span>
            <span className="font-semibold text-slate-900">{formatCurrencyVND(comboTotal)}</span>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-900">Tổng thanh toán</span>
            <span
              data-testid="payment-grand-total"
              className="text-lg font-bold text-indigo-700"
            >
              {formatCurrencyVND(grandTotal)}
            </span>
          </div>

          {isLocked && (
            <p className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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
