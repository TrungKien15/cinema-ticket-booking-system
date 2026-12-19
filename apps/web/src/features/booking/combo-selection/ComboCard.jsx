import { CupSoda, Minus, Plus, Popcorn } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn, formatCurrencyVND } from '@/lib/utils';

export function ComboCard({
  combo,
  quantity = 0,
  maxQuantity = 10,
  onQuantityChange,
}) {
  const isAvailable = combo.isAvailable !== false;
  const isSelected = quantity > 0;
  const lineTotal = combo.unitPriceVnd * quantity;

  const Icon = combo.category === 'drink' ? CupSoda : Popcorn;

  return (
    <Card
      data-testid={`combo-card-${combo.id}`}
      className={cn(
        'rounded-2xl border-white/[0.08] bg-[#11141C] text-[#EEF0F5] shadow-none transition-colors',
        isSelected && 'border-rose-500/60 bg-rose-500/[0.08]',
        !isAvailable && 'opacity-65'
      )}
    >
      <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5 sm:items-center">
          {combo.imageUrl ? (
            <img
              src={combo.imageUrl}
              alt={combo.name}
              width={80}
              height={80}
              loading="lazy"
              decoding="async"
              className="h-20 w-20 shrink-0 rounded-xl border border-white/12 object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#1A1E28] text-slate-300"
            >
              <Icon className="h-7 w-7" />
            </div>
          )}

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-[#EEF0F5]">{combo.name}</h3>
              {combo.badge && (
                <Badge
                  variant="secondary"
                  className="rounded-md border-amber-400/25 bg-amber-500/15 text-xs font-normal text-amber-200"
                >
                  {combo.badge}
                </Badge>
              )}
              {!isAvailable && (
                <Badge
                  variant="outline"
                  className="rounded-md border-rose-400/30 bg-rose-500/10 text-rose-200"
                >
                  Hết hàng
                </Badge>
              )}
            </div>

            {combo.description && (
              <p className="text-sm leading-snug text-slate-400">{combo.description}</p>
            )}

            <p className="font-mono text-sm font-medium text-[#EEF0F5] tabular-nums">
              {formatCurrencyVND(combo.unitPriceVnd)}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-white/[0.08] pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9 rounded-lg border-white/12 bg-[#1A1E28] text-[#EEF0F5] transition-[background-color,transform] duration-150 hover:bg-[#232836] hover:text-white active:scale-[0.97]"
              disabled={!isAvailable || quantity <= 0}
              aria-label={`Giảm số lượng ${combo.name}`}
              onClick={() => onQuantityChange?.(Math.max(0, quantity - 1))}
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </Button>

            <span
              aria-live="polite"
              data-testid={`combo-qty-${combo.id}`}
              className="w-8 text-center font-mono text-sm font-semibold text-[#EEF0F5] tabular-nums"
            >
              {quantity}
            </span>

            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9 rounded-lg border-white/12 bg-[#1A1E28] text-[#EEF0F5] transition-[background-color,transform] duration-150 hover:bg-[#232836] hover:text-white active:scale-[0.97]"
              disabled={!isAvailable || quantity >= maxQuantity}
              aria-label={`Tăng số lượng ${combo.name}`}
              onClick={() => onQuantityChange?.(Math.min(maxQuantity, quantity + 1))}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          {isSelected && (
            <span
              data-testid={`combo-subtotal-${combo.id}`}
              className="font-mono text-xs font-medium text-rose-300 tabular-nums"
            >
              Thành tiền: {formatCurrencyVND(lineTotal)}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
