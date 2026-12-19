import { Check, Clock, Heart, Star, X } from 'lucide-react';

const LEGEND_ITEMS = [
  {
    key: 'standard',
    label: 'Ghế thường',
    swatchClass: 'bg-slate-200 border-slate-400 text-slate-900',
  },
  {
    key: 'vip',
    label: 'Ghế VIP',
    swatchClass: 'bg-amber-200 border-amber-500 text-amber-950',
    icon: Star,
  },
  {
    key: 'couple',
    label: 'Ghế đôi',
    swatchClass: 'bg-pink-200 border-pink-500 text-pink-950',
    icon: Heart,
    wide: true,
  },
  {
    key: 'selected',
    label: 'Đang chọn',
    swatchClass: 'bg-indigo-600 border-indigo-800 text-white',
    icon: Check,
  },
  {
    key: 'held',
    label: 'Đang giữ',
    swatchClass: 'bg-orange-600 border-orange-700 text-white',
    icon: Clock,
  },
  {
    key: 'sold',
    label: 'Đã bán',
    swatchClass: 'bg-slate-700 border-slate-800 text-slate-100',
    icon: X,
  },
];

export function SeatLegend() {
  return (
    <div
      aria-label="Chú thích trạng thái ghế"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2.5 rounded-xl border border-white/[0.08] bg-[#11141C] px-4 py-3 text-xs font-medium text-slate-300"
    >
      {LEGEND_ITEMS.map(({ key, label, swatchClass, icon: Icon, wide }) => (
        <div key={key} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`inline-flex h-5 items-center justify-center rounded-t-md rounded-b-xs border ${
              wide ? 'w-8' : 'w-5'
            } ${swatchClass}`}
          >
            {Icon && <Icon className="h-3 w-3" />}
          </span>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}
