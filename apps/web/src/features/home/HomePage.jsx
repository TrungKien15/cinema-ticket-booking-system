import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Armchair, QrCode, Search, ShieldCheck } from 'lucide-react';
import { useMovies } from '@/api/movieApi';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { HeroBanner } from './HeroBanner';
import { MovieSection } from './MovieSection';

const HIGHLIGHTS = [
  {
    icon: Armchair,
    title: 'Chọn ghế trực quan',
    description: 'Phân biệt rõ ghế thường, VIP, ghế đôi và kiểm tra tự động quy tắc ghế lẻ.',
  },
  {
    icon: QrCode,
    title: 'Vé điện tử QR nhanh gọn',
    description: 'Hỗ trợ đặt vé không cần tài khoản (Guest Checkout) và tra cứu bằng mã đặt chỗ.',
  },
  {
    icon: ShieldCheck,
    title: 'Giá minh bạch bằng VNĐ',
    description: 'Hiển thị giờ chiếu theo múi giờ Việt Nam và thanh toán an toàn qua cổng giả lập.',
  },
];

export function HomePage() {
  const { data: movies = [], isLoading, isError, refetch } = useMovies();
  const [quickQuery, setQuickQuery] = useState('');
  const navigate = useNavigate();

  const featuredMovies = movies.filter((m) => m.featured);

  const handleQuickSearch = (e) => {
    e.preventDefault();
    const trimmed = quickQuery.trim();
    navigate(trimmed ? `/movies?q=${encodeURIComponent(trimmed)}` : '/movies');
  };

  return (
    <div className="space-y-8 sm:space-y-10">
      <HeroBanner featuredMovies={featuredMovies.length > 0 ? featuredMovies : movies.slice(0, 3)} />

      {/* Quick search strip (Autocomplete will plug in here in Ng1.2) */}
      <section
        aria-label="Tìm kiếm phim nhanh"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <form onSubmit={handleQuickSearch} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <label htmlFor="home-movie-search" className="sr-only">
              Tìm phim, đạo diễn hoặc diễn viên
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <Input
              id="home-movie-search"
              type="search"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder="Tìm tên phim, thể loại hoặc diễn viên..."
              className="pl-9"
            />
          </div>
          <Button type="submit" className="w-full sm:w-auto">
            Tìm phim & lịch chiếu
          </Button>
        </form>
      </section>

      {isError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
          <p className="text-sm font-medium text-rose-800">
            Không thể tải danh sách phim. Vui lòng thử lại.
          </p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Thử lại
          </Button>
        </div>
      ) : (
        <MovieSection movies={movies} isLoading={isLoading} />
      )}

      {/* Cinema highlights */}
      <section aria-label="Ưu điểm đặt vé trực tuyến" className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {HIGHLIGHTS.map(({ icon: Icon, title, description }) => (
          <div
            key={title}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2.5"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            <p className="text-sm leading-relaxed text-slate-600">{description}</p>
          </div>
        ))}
      </section>

      {/* Quick lookup banner */}
      <section className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-slate-900">Đã đặt vé không cần tài khoản?</h2>
          <p className="text-sm text-slate-700">
            Nhập mã đặt chỗ để xem lại vé điện tử QR hoặc hủy vé theo chính sách rạp.
          </p>
        </div>
        <Link to="/lookup" className="w-full sm:w-auto">
          <Button variant="outline" className="w-full border-indigo-300 bg-white text-indigo-700 hover:bg-indigo-100 sm:w-auto">
            Tra cứu vé ngay
          </Button>
        </Link>
      </section>
    </div>
  );
}
