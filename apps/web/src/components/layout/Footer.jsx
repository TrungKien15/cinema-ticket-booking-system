import { Link } from 'react-router-dom';
import { Film, Mail, MapPin, Phone } from 'lucide-react';
import { Separator } from '@/components/ui/separator';

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white text-slate-600">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-3">
            <Link to="/" className="inline-flex items-center gap-2 text-lg font-bold text-indigo-700">
              <Film className="h-5 w-5" aria-hidden="true" />
              <span>Cinema Booking</span>
            </Link>
            <p className="text-sm leading-relaxed text-slate-600">
              Nền tảng đặt vé xem phim trực tuyến cho chuỗi rạp chiếu phim tại Việt Nam. Chọn suất
              chiếu, giữ ghế trực quan và nhận vé điện tử QR nhanh chóng.
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-900">
              Khám phá
            </h2>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/movies" className="hover:text-indigo-700 transition-colors">
                  Phim đang chiếu & sắp chiếu
                </Link>
              </li>
              <li>
                <Link to="/lookup" className="hover:text-indigo-700 transition-colors">
                  Tra cứu & hủy vé theo mã đặt chỗ
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-indigo-700 transition-colors">
                  Tài khoản thành viên
                </Link>
              </li>
              <li>
                <Link to="/admin" className="hover:text-indigo-700 transition-colors">
                  Cổng quản trị rạp
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-900">
              Hỗ trợ khách hàng
            </h2>
            <ul className="space-y-2 text-sm">
              <li className="flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
                <span>227 Nguyễn Văn Cừ, Q.5, TP. Hồ Chí Minh</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
                <span>1900 6017 (08:00 – 22:00)</span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
                <span>support@cinemabooking.vn</span>
              </li>
            </ul>
          </div>
        </div>

        <Separator className="my-6" />

        <div className="flex flex-col items-center justify-between gap-2 text-xs text-slate-500 sm:flex-row">
          <p>© 2026 Cinema Ticket Booking System — Đồ án Phát triển Ứng dụng Web.</p>
          <p>Múi giờ hiển thị: Asia/Ho_Chi_Minh • Đơn vị: VNĐ</p>
        </div>
      </div>
    </footer>
  );
}
