import { useState } from 'react';
import { Outlet, Link } from 'react-router-dom';
import { Film, User, Ticket } from 'lucide-react';

export function RootLayout() {
  const [accessToken, setAccessToken] = useState(null);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white shadow-xs">
        <div className="mx-auto grid min-h-16 max-w-7xl grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[auto_1fr_auto] md:gap-x-6 md:px-6 lg:px-8">
          <Link to="/" className="col-start-1 row-start-1 flex items-center gap-2 text-base font-bold text-indigo-700 sm:text-xl">
            <Film className="size-6 shrink-0" aria-hidden="true" />
            <span>Cinema Booking</span>
          </Link>
          <nav aria-label="Điều hướng chính" className="col-span-2 row-start-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium md:col-span-1 md:col-start-2 md:row-start-1 md:justify-self-end">
            <Link to="/" className="hover:text-indigo-600 transition-colors">
              Trang chủ
            </Link>
            <Link to="/movies" className="hover:text-indigo-600 transition-colors">
              Phim đang chiếu
            </Link>
            <Link to="/lookup" className="hover:text-indigo-600 transition-colors flex items-center gap-1">
              <Ticket className="w-4 h-4" aria-hidden="true" />
              <span>Tra cứu vé</span>
            </Link>
          </nav>
          {accessToken ? (
            <span className="col-start-2 row-start-1 flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700 md:col-start-3">
              <User className="size-4" aria-hidden="true" />
              Đã đăng nhập
            </span>
          ) : (
            <Link
              to="/login"
              className="col-start-2 row-start-1 flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 md:col-start-3"
            >
              <User className="size-4" aria-hidden="true" />
              Đăng nhập
            </Link>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <Outlet context={{ setAccessToken }} />
      </main>

      <footer className="border-t border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-500">
        <p>© 2026 Cinema Ticket Booking System - Đồ án phát triển ứng dụng Web</p>
      </footer>
    </div>
  );
}
