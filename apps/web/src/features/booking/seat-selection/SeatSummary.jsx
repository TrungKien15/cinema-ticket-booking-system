import { AnimatePresence, m } from 'motion/react';
import { AlertTriangle, Loader2, Ticket, Trash2 } from 'lucide-react';
import { AnimatedPrice, CINEMA_EASE } from '@/components/motion';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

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
      <Card className="rounded-2xl border-white/[0.08] bg-[#11141C] text-[#EEF0F5] shadow-none">
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#EEF0F5]">
            <Ticket className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Tóm tắt chọn ghế</span>
          </CardTitle>

          {selectedSeats.length > 0 && onClearSeats && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isHolding}
              onClick={onClearSeats}
              className="h-8 rounded-lg px-2 text-xs text-rose-400 hover:bg-rose-500/15 hover:text-rose-300"
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              <span>Xóa tất cả ghế</span>
            </Button>
          )}
        </CardHeader>

        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400">Số lượng</span>
            <span className="font-mono font-medium text-[#EEF0F5] tabular-nums">
              {selectedSeats.length} ghế
            </span>
          </div>

          <div className="flex items-start justify-between gap-2">
            <span className="shrink-0 text-slate-400">Ghế đã chọn</span>
            {selectedSeats.length > 0 ? (
              <div className="flex flex-wrap justify-end gap-1">
                <AnimatePresence mode="popLayout" initial={false}>
                  {selectedSeats.map((s) => (
                    <m.span
                      key={s.id}
                      layout
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.85 }}
                      transition={{ duration: 0.16, ease: CINEMA_EASE }}
                      className="rounded-md border border-rose-500/30 bg-rose-500/12 px-2 py-0.5 font-mono text-xs font-medium text-rose-200"
                    >
                      {s.seatCode}
                    </m.span>
                  ))}
                </AnimatePresence>
              </div>
            ) : (
              <span className="text-right font-mono font-medium text-[#EEF0F5]">Chưa chọn ghế</span>
            )}
          </div>

          <Separator className="bg-white/[0.08]" />

          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-200">Tạm tính</span>
            <AnimatedPrice
              value={seatTotal}
              className="font-mono text-lg font-semibold text-[#EEF0F5] tabular-nums"
            />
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
            className="w-full rounded-lg bg-rose-600 font-medium text-white transition-[background-color,transform] duration-150 hover:bg-rose-500 active:scale-[0.97]"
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
