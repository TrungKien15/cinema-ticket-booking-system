import { Outlet, Link } from 'react-router-dom';
import { Film, User, Ticket } from 'lucide-react';

export function RootLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="border-b bg-white shadow-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-bold text-xl text-indigo-600">
            <Film className="w-6 h-6" />
            <span>Cinema Booking</span>
          </Link>
          <nav className="flex items-center gap-6 text-sm font-medium">
            <Link to="/" className="hover:text-indigo-600 transition-colors">
              Trang chủ
            </Link>
            <Link to="/movies" className="hover:text-indigo-600 transition-colors">
              Phim đang chiếu
            </Link>
            <Link to="/lookup" className="hover:text-indigo-600 transition-colors flex items-center gap-1">
              <Ticket className="w-4 h-4" />
              <span>Tra cứu vé</span>
            </Link>
            <Link
              to="/login"
              className="flex items-center gap-1.5 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors"
            >
              <User className="w-4 h-4" />
              <span>Đăng nhập</span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Outlet />
      </main>

      <footer className="border-t bg-white py-6 text-center text-sm text-slate-500">
        <p>© 2026 Cinema Ticket Booking System - Đồ án phát triển ứng dụng Web</p>
      </footer>
    </div>
  );
}
