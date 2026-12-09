import { ShoppingBag, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { formatCurrencyVND } from '@/lib/utils';

export function OrderSummaryCard({
  selectedSeats = [],
  selectedCombos = [],
  seatTotal = 0,
  comboTotal = 0,
  grandTotal = 0,
  onBack,
  onContinue,
  onClearCombos,
}) {
  return (
    <div className="lg:sticky lg:top-24 lg:self-start">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShoppingBag className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <span>Tóm tắt đơn đặt vé</span>
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-3 text-sm">
          <div className="space-y-1">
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
              <span data-testid="summary-seat-total" className="font-semibold text-slate-900">
                {formatCurrencyVND(seatTotal)}
              </span>
            </div>
          </div>

          <Separator />

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-700">Bắp nước</span>
              {selectedCombos.length > 0 && onClearCombos && (
                <button
                  type="button"
                  onClick={onClearCombos}
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Xóa tất cả combo</span>
                </button>
              )}
            </div>

            {selectedCombos.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa chọn combo (không bắt buộc)</p>
            ) : (
              <ul className="space-y-1.5" aria-label="Danh sách combo đã chọn">
                {selectedCombos.map((combo) => (
                  <li
                    key={combo.id}
                    className="flex items-start justify-between gap-2 text-xs sm:text-sm"
                  >
                    <span className="text-slate-700">
                      {combo.name} × {combo.quantity}
                    </span>
                    <span className="shrink-0 font-medium text-slate-900">
                      {formatCurrencyVND(combo.unitPriceVnd * combo.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-600">Tiền bắp nước</span>
              <span data-testid="summary-combo-total" className="font-semibold text-slate-900">
                {formatCurrencyVND(comboTotal)}
              </span>
            </div>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-900">Tổng cộng</span>
            <span
              data-testid="summary-grand-total"
              className="text-lg font-bold text-indigo-700"
            >
              {formatCurrencyVND(grandTotal)}
            </span>
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-2">
          <Button className="w-full" onClick={onContinue}>
            Tiếp tục nhập thông tin
          </Button>
          <Button variant="outline" className="w-full" onClick={onBack}>
            Quay lại chọn ghế
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
