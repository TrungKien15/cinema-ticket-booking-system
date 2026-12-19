import { useMemo } from 'react';
import { AlertTriangle, Popcorn, RotateCcw } from 'lucide-react';
import { useCombos } from '@/api/comboApi';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { BOOKING_ACTIONS } from '../context/bookingActions';
import { useBooking } from '../context/bookingContext';
import { ComboCard } from './ComboCard';
import { OrderSummaryCard } from './OrderSummaryCard';

export function ComboSelectionStep() {
  const { state, dispatch, seatTotal, comboTotal, grandTotal } = useBooking();
  const { data: combos = [], isLoading, isError, error, refetch } = useCombos();

  const comboQuantities = useMemo(() => {
    const map = new Map();
    for (const item of state.selectedCombos) {
      map.set(item.id, item.quantity);
    }
    return map;
  }, [state.selectedCombos]);

  const handleQuantityChange = (combo, nextQty) => {
    dispatch({
      type: BOOKING_ACTIONS.SET_COMBO_QTY,
      payload: {
        id: combo.id,
        name: combo.name,
        unitPriceVnd: combo.unitPriceVnd,
        quantity: nextQty,
      },
    });
  };

  const handleClearCombos = () => {
    dispatch({ type: BOOKING_ACTIONS.CLEAR_COMBOS });
  };

  const handleBack = () => {
    dispatch({ type: BOOKING_ACTIONS.PREV_STEP });
  };

  const handleContinue = () => {
    dispatch({ type: BOOKING_ACTIONS.NEXT_STEP });
  };

  return (
    <section aria-labelledby="combo-step-heading" className="space-y-4">
      <div className="space-y-1">
        <h2 id="combo-step-heading" className="text-lg font-semibold text-[#EEF0F5] sm:text-xl">
          Bước 2: Chọn combo bắp nước
        </h2>
        <p className="text-sm text-slate-400">
          Thêm bắp rang bơ và nước uống cho buổi chiếu (không bắt buộc)
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-3">
          {isLoading && (
            <div className="space-y-3" aria-label="Đang tải danh sách combo">
              {[1, 2, 3, 4].map((idx) => (
                <Skeleton key={idx} className="h-28 w-full rounded-xl bg-white/10" />
              ))}
            </div>
          )}

          {!isLoading && isError && (
            <Alert variant="destructive" role="alert">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="flex-1 space-y-2">
                <div>
                  <AlertTitle>Không thể tải danh sách combo bắp nước</AlertTitle>
                  <AlertDescription>
                    {error?.message ||
                      'Đã xảy ra lỗi khi tải thực đơn. Bạn vẫn có thể thử lại hoặc tiếp tục không chọn combo.'}
                  </AlertDescription>
                </div>
                <Button variant="outline" size="sm" onClick={() => refetch()}>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Thử lại</span>
                </Button>
              </div>
            </Alert>
          )}

          {!isLoading && !isError && combos.length === 0 && (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 bg-[#11141C] p-8 text-center">
              <Popcorn className="h-8 w-8 text-slate-400" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-200">
                Hiện chưa có combo bắp nước khả dụng cho suất chiếu này
              </p>
              <p className="text-xs text-slate-400">
                Bạn có thể bấm &ldquo;Tiếp tục nhập thông tin&rdquo; để bỏ qua bước này
              </p>
            </div>
          )}

          {!isLoading &&
            !isError &&
            combos.map((combo) => (
              <ComboCard
                key={combo.id}
                combo={combo}
                quantity={comboQuantities.get(combo.id) ?? 0}
                onQuantityChange={(nextQty) => handleQuantityChange(combo, nextQty)}
              />
            ))}
        </div>

        <OrderSummaryCard
          selectedSeats={state.selectedSeats}
          selectedCombos={state.selectedCombos}
          seatTotal={seatTotal}
          comboTotal={comboTotal}
          grandTotal={grandTotal}
          onBack={handleBack}
          onContinue={handleContinue}
          onClearCombos={handleClearCombos}
        />
      </div>
    </section>
  );
}
