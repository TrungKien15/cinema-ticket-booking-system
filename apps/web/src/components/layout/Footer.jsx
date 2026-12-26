import { Link } from 'react-router';
import { Film, Mail, MapPin, Phone } from 'lucide-react';
import { Separator } from '@/components/ui/separator';

export function Footer() {
  return (
    <footer className="border-t border-white/[0.08] bg-[#07080D] text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-3">
            <Link to="/" className="inline-flex items-center gap-2 text-base font-semibold text-[#EEF0F5]">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600 text-white">
                <Film className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Cinema Booking</span>
            </Link>
            <p className="text-sm leading-relaxed text-slate-400">
              Nền tảng đặt vé xem phim trực tuyến cho chuỗi rạp chiếu phim tại Việt Nam. Chọn suất
              chiếu, giữ ghế trực quan và nhận vé điện tử QR nhanh chóng.
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-medium text-[#EEF0F5]">Khám phá</h2>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/movies" className="text-slate-400 transition-colors hover:text-[#EEF0F5]">
                  Phim đang chiếu & sắp chiếu
                </Link>
              </li>
              <li>
                <Link to="/lookup" className="text-slate-400 transition-colors hover:text-[#EEF0F5]">
                  Tra cứu & hủy vé theo mã đặt chỗ
                </Link>
              </li>
              <li>
                <Link to="/account" className="text-slate-400 transition-colors hover:text-[#EEF0F5]">
                  Tài khoản thành viên
                </Link>
              </li>
              <li>
                <Link to="/admin" className="text-slate-400 transition-colors hover:text-[#EEF0F5]">
                  Cổng quản trị rạp
                </Link>
              </li>
              <li>
                <Link to="/staff/check-in" className="text-slate-400 transition-colors hover:text-[#EEF0F5]">
                  Cổng nhân viên soát vé
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-medium text-[#EEF0F5]">Hỗ trợ khách hàng</h2>
            <ul className="space-y-2 text-sm text-slate-400">
              <li className="flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span>227 Nguyễn Văn Cừ, Q.5, TP. Hồ Chí Minh</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="tabular-nums">1900 6017 (08:00 – 22:00)</span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span>support@cinemabooking.vn</span>
              </li>
            </ul>
          </div>
        </div>

        <Separator className="my-6 bg-white/[0.08]" />

        <div className="flex flex-col items-center justify-between gap-2 text-xs text-slate-400 sm:flex-row">
          <p>© 2026 Cinema Ticket Booking System — Đồ án Phát triển Ứng dụng Web</p>
          <p>Múi giờ: Asia/Ho_Chi_Minh • Đơn vị: VNĐ</p>
        </div>
      </div>
    </footer>
  );
}
