import { AlertTriangle, Loader2, Ticket, Trash2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { formatCurrencyVND } from '@/lib/utils';

export function SeatSummary({
  selectedSeats = [],
  seatTotal = 0,
  loneValidation = { valid: true, message: null },
  holdError = null,
  isHolding = false,
  onClearSeats,
  onContinue,
}) {
  const canContinue =
    selectedSeats.length > 0 && loneValidation.valid && !isHolding;

  return (
    <div className="lg:sticky lg:top-24 lg:self-start">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Ticket className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <span>Tóm tắt chọn ghế</span>
          </CardTitle>

          {selectedSeats.length > 0 && onClearSeats && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isHolding}
              onClick={onClearSeats}
              className="h-8 px-2 text-xs text-rose-700 hover:bg-rose-50 hover:text-rose-800"
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              <span>Xóa tất cả ghế</span>
            </Button>
          )}
        </CardHeader>

        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-600">Số lượng</span>
            <span className="font-medium text-slate-900">{selectedSeats.length} ghế</span>
          </div>

          <div className="flex items-start justify-between gap-2">
            <span className="text-slate-600">Ghế đã chọn</span>
            <span className="text-right font-semibold text-slate-900">
              {selectedSeats.length > 0
                ? selectedSeats.map((s) => s.seatCode).join(', ')
                : 'Chưa chọn ghế'}
            </span>
          </div>

          <Separator />

          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-700">Tạm tính</span>
            <span className="text-lg font-bold text-indigo-700">
              {formatCurrencyVND(seatTotal)}
            </span>
          </div>

          {!loneValidation.valid && loneValidation.message && (
            <Alert variant="destructive" role="alert">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <AlertTitle>Quy tắc chọn ghế</AlertTitle>
                <AlertDescription>{loneValidation.message}</AlertDescription>
              </div>
            </Alert>
          )}

          {holdError && (
            <Alert variant="destructive" role="alert">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <AlertTitle>Không thể giữ ghế</AlertTitle>
                <AlertDescription>{holdError}</AlertDescription>
              </div>
            </Alert>
          )}
        </CardContent>

        <CardFooter>
          <Button
            className="w-full"
            disabled={!canContinue}
            onClick={onContinue}
          >
            {isHolding ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Đang giữ ghế...</span>
              </>
            ) : (
              'Tiếp tục chọn bắp nước'
            )}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
