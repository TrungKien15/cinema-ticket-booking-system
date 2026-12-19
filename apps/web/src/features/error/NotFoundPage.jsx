import { Link } from 'react-router-dom';
import { Film, Home, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  return (
    <section className="flex min-h-[55vh] flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#11141C] px-6 py-16 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-[#1A1E28] text-slate-300">
        <Film className="h-6 w-6" aria-hidden="true" />
      </div>
      <p className="font-mono text-sm font-medium text-slate-400 tabular-nums">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#EEF0F5] sm:text-3xl">
        Không tìm thấy trang này
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400 sm:text-base">
        Đường dẫn bạn vừa mở không tồn tại hoặc đã được thay đổi. Hãy quay lại trang chủ hoặc
        khám phá các bộ phim đang chiếu.
      </p>
      <div className="mt-8 flex w-full max-w-xs flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
        <Link to="/">
          <Button className="w-full rounded-lg bg-rose-600 text-white hover:bg-rose-500 sm:w-auto">
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Về trang chủ</span>
          </Button>
        </Link>
        <Link to="/movies">
          <Button
            variant="outline"
            className="w-full rounded-lg border-white/12 bg-[#1A1E28] text-slate-100 hover:bg-[#232836] hover:text-white sm:w-auto"
          >
            <Search className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Xem phim đang chiếu</span>
          </Button>
        </Link>
      </div>
    </section>
  );
}
