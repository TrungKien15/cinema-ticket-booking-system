import { ShoppingBag, Trash2 } from 'lucide-react';
import { AnimatedPrice } from '@/components/motion';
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
      <Card className="rounded-2xl border-white/[0.08] bg-[#11141C] text-[#EEF0F5] shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#EEF0F5]">
            <ShoppingBag className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Tóm tắt đơn đặt vé</span>
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-3 text-sm">
          <div className="space-y-1">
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
              <AnimatedPrice
                value={seatTotal}
                data-testid="summary-seat-total"
                className="font-mono font-medium text-[#EEF0F5] tabular-nums"
              />
            </div>
          </div>

          <Separator className="bg-white/[0.08]" />

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-200">Bắp nước</span>
              {selectedCombos.length > 0 && onClearCombos && (
                <button
                  type="button"
                  onClick={onClearCombos}
                  className="inline-flex cursor-pointer items-center gap-1 rounded text-xs font-medium text-rose-400 hover:text-rose-300 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Xóa tất cả combo</span>
                </button>
              )}
            </div>

            {selectedCombos.length === 0 ? (
              <p className="text-xs text-slate-400">Chưa chọn combo (không bắt buộc)</p>
            ) : (
              <ul className="space-y-1.5" aria-label="Danh sách combo đã chọn">
                {selectedCombos.map((combo) => (
                  <li
                    key={combo.id}
                    className="flex items-start justify-between gap-2 text-xs sm:text-sm"
                  >
                    <span className="text-slate-300">
                      {combo.name} × {combo.quantity}
                    </span>
                    <span className="shrink-0 font-mono font-medium text-[#EEF0F5] tabular-nums">
                      {formatCurrencyVND(combo.unitPriceVnd * combo.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Tiền bắp nước</span>
              <AnimatedPrice
                value={comboTotal}
                data-testid="summary-combo-total"
                className="font-mono font-medium text-[#EEF0F5] tabular-nums"
              />
            </div>
          </div>

          <Separator className="bg-white/[0.08]" />

          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-[#EEF0F5]">Tổng cộng</span>
            <AnimatedPrice
              value={grandTotal}
              data-testid="summary-grand-total"
              className="font-mono text-lg font-semibold text-[#EEF0F5] tabular-nums"
            />
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-2">
          <Button
            className="w-full rounded-lg bg-rose-600 font-medium text-white transition-[background-color,transform] duration-150 hover:bg-rose-500 active:scale-[0.97]"
            onClick={onContinue}
          >
            Tiếp tục nhập thông tin
          </Button>
          <Button
            variant="outline"
            className="w-full rounded-lg border-white/12 bg-[#1A1E28] text-[#EEF0F5] hover:bg-[#232836] hover:text-white"
            onClick={onBack}
          >
            Quay lại chọn ghế
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
