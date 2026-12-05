import { Link } from 'react-router-dom';
import { Film, Home, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  return (
    <section className="flex min-h-[55vh] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-xs">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700">
        <Film className="h-7 w-7" aria-hidden="true" />
      </div>
      <p className="text-sm font-semibold uppercase tracking-widest text-indigo-700">404</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        Không tìm thấy trang này
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600 sm:text-base">
        Đường dẫn bạn vừa mở không tồn tại hoặc đã được thay đổi. Hãy quay lại trang chủ hoặc
        khám phá các bộ phim đang chiếu.
      </p>
      <div className="mt-8 flex w-full max-w-xs flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
        <Link to="/">
          <Button className="w-full sm:w-auto">
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Về trang chủ</span>
          </Button>
        </Link>
        <Link to="/movies">
          <Button variant="outline" className="w-full sm:w-auto">
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>Xem phim đang chiếu</span>
          </Button>
        </Link>
      </div>
    </section>
  );
}
