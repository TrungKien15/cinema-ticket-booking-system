import { Link } from 'react-router-dom';
import { Armchair, QrCode, ShieldCheck, Ticket } from 'lucide-react';
import { useMovies } from '@/api/movieApi';
import { ScrollReveal } from '@/components/motion';
import { Button } from '@/components/ui/button';
import { SearchAutocomplete } from '@/features/movies/SearchAutocomplete';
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
    description: 'Đặt vé nhanh không cần tài khoản và tra cứu lại bằng mã đặt chỗ.',
  },
  {
    icon: ShieldCheck,
    title: 'Giá minh bạch bằng VNĐ',
    description: 'Hiển thị giờ chiếu theo múi giờ Việt Nam và thanh toán an toàn qua cổng giả lập.',
  },
];

export function HomePage() {
  const { data: movies = [], isLoading, isError, refetch } = useMovies();
  const featuredMovies = movies.filter((m) => m.featured);

  return (
    <div className="space-y-8 sm:space-y-12">
      <HeroBanner featuredMovies={featuredMovies.length > 0 ? featuredMovies : movies.slice(0, 3)} />

      <section
        aria-label="Tìm kiếm phim nhanh"
        className="rounded-2xl border border-white/[0.08] bg-[#11141C] p-4 sm:p-5"
      >
        <SearchAutocomplete
          variant="inline"
          inputId="home-movie-search"
          placeholder="Tìm phim, thể loại, diễn viên"
        />
      </section>

      {isError ? (
        <div className="space-y-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-center">
          <p className="text-sm font-medium text-rose-200">
            Không thể tải danh sách phim. Vui lòng thử lại
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            className="rounded-lg border-rose-400/40 bg-transparent text-rose-100 hover:bg-rose-500/20 hover:text-white"
          >
            Thử lại
          </Button>
        </div>
      ) : (
        <MovieSection movies={movies} isLoading={isLoading} />
      )}

      {/* Cinema highlights */}
      <ScrollReveal>
        <section aria-label="Ưu điểm đặt vé trực tuyến" className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {HIGHLIGHTS.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#11141C] p-5 transition-colors hover:border-white/15"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#1A1E28] text-slate-300">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-[#EEF0F5]">{title}</h3>
              <p className="text-sm leading-relaxed text-slate-400">{description}</p>
            </div>
          ))}
        </section>
      </ScrollReveal>

      {/* Clean dark closing CTA with ticket-stub dashed border signature */}
      <ScrollReveal delay={0.05}>
        <section className="rounded-2xl border border-white/[0.08] bg-[#11141C] p-6 sm:p-8">
          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-medium text-slate-400">Tra cứu & quản lý vé</p>
              <h2 className="text-2xl font-semibold tracking-tight text-[#EEF0F5] sm:text-3xl">
                Đã đặt vé không cần tài khoản?
              </h2>
              <p className="text-sm leading-relaxed text-slate-400 sm:text-base">
                Nhập mã đặt chỗ để xem lại vé điện tử QR, tải về máy, in vé hoặc hủy vé theo chính
                sách rạp chiếu.
              </p>
            </div>

            <div className="flex w-full shrink-0 flex-col gap-3 border-t border-dashed border-white/12 pt-5 sm:w-auto sm:flex-row sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
              <Link to="/lookup" className="w-full sm:w-auto">
                <Button
                  size="lg"
                  className="w-full rounded-lg bg-rose-600 px-5 font-medium text-white transition-[background-color,transform] duration-150 hover:bg-rose-500 active:scale-[0.97] sm:w-auto"
                >
                  <Ticket className="h-4 w-4" aria-hidden="true" />
                  <span>Tra cứu vé ngay</span>
                </Button>
              </Link>
              <Link to="/register" className="w-full sm:w-auto">
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full rounded-lg border-white/12 bg-[#1A1E28] px-5 font-medium text-[#EEF0F5] transition-[background-color,transform] duration-150 hover:bg-[#232836] hover:text-white active:scale-[0.97] sm:w-auto"
                >
                  Tạo tài khoản
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </ScrollReveal>
    </div>
  );
}
