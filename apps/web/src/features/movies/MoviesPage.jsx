import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { m } from 'motion/react';
import { Calendar, Clock, Film, RotateCcw, Star, Ticket } from 'lucide-react';
import { useMovies } from '@/api/movieApi';
import { useCinemas, useShowtimes } from '@/api/showtimeApi';
import { SPRING_TAB, ScrollReveal } from '@/components/motion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn, formatDateVN, formatTimeVN, getDateKeyVN } from '@/lib/utils';
import { SearchAutocomplete } from './SearchAutocomplete';
import { ShowtimeFilter } from './ShowtimeFilter';

/** Opens the booking page of a showtime. The list mixes days and cinemas, so each button names both. */
function ShowtimeButton({ showtime }) {
  const soldOut = showtime.availableSeats <= 0;
  const className = 'flex flex-col gap-0.5 rounded-lg border border-white/10 bg-[#0B0D14] px-3 py-2 text-xs text-slate-300';
  const content = (
    <>
      <span className="font-mono font-medium tabular-nums">
        <span className="font-semibold text-[#EEF0F5]">{formatTimeVN(showtime.startsAt)}</span>
        {` · ${formatDateVN(showtime.startsAt)} · ${showtime.format}`}
      </span>
      <span className="text-slate-400">{showtime.cinemaName}{soldOut && ' · Hết vé'}</span>
    </>
  );
  if (soldOut) return <span className={cn(className, 'opacity-60')}>{content}</span>;
  return (
    <Link to={`/booking/${showtime.id}`} className={cn(className, 'transition-colors hover:border-rose-500/60 hover:bg-[#1A1E28] hover:text-white')}>
      {content}
    </Link>
  );
}

export function MoviesPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get('q') || '';
  const status = searchParams.get('status') || 'all';
  const cinema = searchParams.get('cinema') || 'all';
  const date = searchParams.get('date') || 'all';
  const format = searchParams.get('format') || 'all';
  const slot = searchParams.get('slot') || 'all';

  const hasShowtimeFilter =
    cinema !== 'all' || date !== 'all' || format !== 'all' || slot !== 'all';

  const { data: movies = [], isLoading: moviesLoading } = useMovies({ q, status });
  const { data: cinemas = [] } = useCinemas();
  const { data: allShowtimes = [] } = useShowtimes();
  const { data: filteredShowtimes = [], isLoading: showtimesLoading } = useShowtimes({
    cinemaId: cinema,
    date,
    format,
    slot,
  });

  const availableDates = useMemo(() => {
    const unique = new Set(allShowtimes.map((s) => getDateKeyVN(s.startsAt)));
    return Array.from(unique).sort();
  }, [allShowtimes]);

  const showtimesByMovie = useMemo(() => {
    const map = new Map();
    for (const st of filteredShowtimes) {
      if (!map.has(st.movieId)) {
        map.set(st.movieId, []);
      }
      map.get(st.movieId).push(st);
    }
    return map;
  }, [filteredShowtimes]);

  const displayedMovies = useMemo(() => {
    if (!hasShowtimeFilter) {
      return movies;
    }
    return movies.filter((m) => showtimesByMovie.has(m.id));
  }, [movies, hasShowtimeFilter, showtimesByMovie]);

  const updateFilterParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'all') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next);
  };

  const resetShowtimeFilters = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('cinema');
    next.delete('date');
    next.delete('format');
    next.delete('slot');
    setSearchParams(next);
  };

  const resetAllFilters = () => {
    setSearchParams({});
  };

  const isLoading = moviesLoading || showtimesLoading;
  const triggerClass =
    'relative overflow-hidden rounded-md text-slate-300 hover:text-white data-[state=active]:bg-transparent data-[state=active]:text-white data-[state=active]:shadow-none';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#EEF0F5] sm:text-3xl">
            Phim & Lịch chiếu
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Tìm phim và lọc suất chiếu theo cụm rạp, ngày, định dạng 2D/3D/IMAX và khung giờ
          </p>
        </div>

        <Tabs
          value={status}
          onValueChange={(val) => updateFilterParam('status', val)}
          className="w-auto"
        >
          <TabsList className="rounded-lg border border-white/[0.08] bg-[#11141C] p-1">
            {[
              { value: 'all', label: 'Tất cả' },
              { value: 'now_showing', label: 'Đang chiếu' },
              { value: 'upcoming', label: 'Sắp chiếu' },
            ].map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value} className={triggerClass}>
                {status === tab.value && (
                  <m.span
                    layoutId="movies-status-tab-pill"
                    transition={SPRING_TAB}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-md bg-rose-600"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#11141C] p-4 sm:p-5">
        <SearchAutocomplete
          variant="inline"
          inputId="movies-page-search"
          placeholder="Tìm tên phim, diễn viên, đạo diễn"
        />
      </div>

      <ShowtimeFilter
        cinemas={cinemas}
        availableDates={availableDates}
        filters={{ cinema, date, format, slot }}
        onChange={updateFilterParam}
        onReset={resetShowtimeFilters}
      />

      {q && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-100">
          <span>
            Kết quả tìm kiếm cho từ khóa: <strong>&ldquo;{q}&rdquo;</strong> ({displayedMovies.length}{' '}
            phim)
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => updateFilterParam('q', '')}
            className="h-7 rounded-lg text-rose-200 hover:bg-rose-500/20 hover:text-white"
          >
            Xóa từ khóa
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-52 w-full bg-white/10" />
          <Skeleton className="h-52 w-full bg-white/10" />
        </div>
      ) : displayedMovies.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-white/15 bg-[#11141C] px-6 py-14 text-center">
          <Film className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-[#EEF0F5]">Không tìm thấy phim phù hợp</h2>
          <p className="text-sm text-slate-400">
            Thử thay đổi cụm rạp, ngày chiếu, định dạng hoặc từ khóa tìm kiếm khác.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={resetAllFilters}
            className="rounded-lg border-white/12 bg-[#1A1E28] text-[#EEF0F5] hover:bg-[#232836] hover:text-white"
          >
            <RotateCcw className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Xem tất cả phim</span>
          </Button>
        </div>
      ) : (
        <div className="space-y-5">
          {displayedMovies.map((movie) => {
            const movieShowtimes = showtimesByMovie.get(movie.id) || [];

            return (
              <Card
                key={movie.id}
                className="overflow-hidden rounded-2xl border-white/[0.08] bg-[#11141C] text-[#EEF0F5] shadow-none transition-colors hover:border-white/20"
              >
                <div className="grid grid-cols-1 gap-5 p-4 sm:p-5 md:grid-cols-[170px_1fr]">
                  <Link
                    to={`/movies/${movie.id}`}
                    className="mx-auto aspect-[2/3] w-44 overflow-hidden rounded-xl border border-white/10 bg-[#07080D] md:mx-0 md:w-full"
                  >
                    <img
                      src={movie.posterUrl}
                      alt={`Poster phim ${movie.title}`}
                      width={400}
                      height={600}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </Link>

                  <div className="flex flex-col justify-between space-y-4">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={movie.ageRating === 'P' ? 'success' : 'destructive'}
                          className="rounded-md"
                        >
                          {movie.ageRating}
                        </Badge>
                        {movie.formats?.map((fmt) => (
                          <Badge
                            key={fmt}
                            variant="outline"
                            className="rounded-md border-white/12 bg-white/[0.04] font-normal text-slate-300"
                          >
                            {fmt}
                          </Badge>
                        ))}
                        {movie.rating && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 tabular-nums">
                            <Star
                              className="h-3.5 w-3.5 fill-amber-300 text-amber-300"
                              aria-hidden="true"
                            />
                            {movie.rating}/10
                          </span>
                        )}
                      </div>

                      <Link
                        to={`/movies/${movie.id}`}
                        className="block transition-colors hover:text-rose-400"
                      >
                        <h2 className="text-xl font-semibold text-[#EEF0F5]">{movie.title}</h2>
                      </Link>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          {movie.durationMinutes} phút
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          Khởi chiếu: {formatDateVN(movie.releaseDate)}
                        </span>
                        <span>Thể loại: {movie.genres?.join(', ')}</span>
                      </div>

                      <p className="line-clamp-2 text-sm leading-relaxed text-slate-300">
                        {movie.synopsis}
                      </p>
                    </div>

                    {/* Quick clickable showtimes */}
                    <div className="space-y-2 border-t border-dashed border-white/10 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-400 tabular-nums">
                          {movieShowtimes.length > 0
                            ? `Suất chiếu khả dụng (${movieShowtimes.length})`
                            : 'Chưa mở suất chiếu cho bộ lọc này'}
                        </span>
                        <Link
                          to={`/movies/${movie.id}`}
                          className="text-xs font-medium text-rose-400 hover:text-rose-300 hover:underline"
                        >
                          Xem tất cả suất chiếu →
                        </Link>
                      </div>

                      {movieShowtimes.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {movieShowtimes.slice(0, 6).map((st) => (
                            <ShowtimeButton key={st.id} showtime={st} />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Closing CTA */}
      <ScrollReveal>
        <section className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#11141C] p-6 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-[#EEF0F5]">Cần kiểm tra lại vé đã đặt?</h2>
            <p className="text-sm text-slate-400">
              Tra cứu nhanh vé điện tử QR bằng mã đặt chỗ — không cần đăng nhập
            </p>
          </div>
          <Link to="/lookup" className="w-full sm:w-auto">
            <Button className="w-full rounded-lg bg-rose-600 px-5 font-medium text-white transition-[background-color,transform] duration-150 hover:bg-rose-500 active:scale-[0.97] sm:w-auto">
              <Ticket className="h-4 w-4" aria-hidden="true" />
              <span>Tra cứu vé ngay</span>
            </Button>
          </Link>
        </section>
      </ScrollReveal>
    </div>
  );
}
