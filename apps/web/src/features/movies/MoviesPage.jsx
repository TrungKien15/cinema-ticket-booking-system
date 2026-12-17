import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Calendar, Clock, Film, RotateCcw, Star } from 'lucide-react';
import { useMovies } from '@/api/movieApi';
import { useCinemas, useShowtimes } from '@/api/showtimeApi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatCurrencyVND, formatDateVN, formatTimeVN, getDateKeyVN } from '@/lib/utils';
import { SearchAutocomplete } from './SearchAutocomplete';
import { ShowtimeFilter } from './ShowtimeFilter';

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Phim & Lịch chiếu
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tìm phim và lọc suất chiếu theo cụm rạp, ngày, định dạng 2D/3D/IMAX và khung giờ.
          </p>
        </div>

        <Tabs value={status} onValueChange={(val) => updateFilterParam('status', val)} className="w-auto">
          <TabsList>
            <TabsTrigger value="all">Tất cả</TabsTrigger>
            <TabsTrigger value="now_showing">Đang chiếu</TabsTrigger>
            <TabsTrigger value="upcoming">Sắp chiếu</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <SearchAutocomplete
          variant="inline"
          inputId="movies-page-search"
          placeholder="Tìm theo tên phim, diễn viên, đạo diễn..."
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
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm text-indigo-900">
          <span>
            Kết quả tìm kiếm cho từ khóa: <strong>&ldquo;{q}&rdquo;</strong> ({displayedMovies.length}{' '}
            phim)
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => updateFilterParam('q', '')}
            className="h-7 text-indigo-700 hover:bg-indigo-100"
          >
            Xóa từ khóa
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-52 w-full" />
          <Skeleton className="h-52 w-full" />
        </div>
      ) : displayedMovies.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center space-y-3">
          <Film className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-slate-900">Không tìm thấy phim phù hợp</h2>
          <p className="text-sm text-slate-600">
            Thử thay đổi cụm rạp, ngày chiếu, định dạng hoặc từ khóa tìm kiếm khác.
          </p>
          <Button type="button" variant="outline" onClick={resetAllFilters}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Xem tất cả phim</span>
          </Button>
        </div>
      ) : (
        <div className="space-y-5">
          {displayedMovies.map((movie) => {
            const movieShowtimes = showtimesByMovie.get(movie.id) || [];

            return (
              <Card key={movie.id} className="overflow-hidden">
                <div className="grid grid-cols-1 gap-5 p-4 sm:p-5 md:grid-cols-[170px_1fr]">
                  <Link
                    to={`/movies/${movie.id}`}
                    className="mx-auto aspect-[2/3] w-44 overflow-hidden rounded-xl bg-slate-900 md:mx-0 md:w-full"
                  >
                    <img
                      src={movie.posterUrl}
                      alt={`Poster phim ${movie.title}`}
                      width={400}
                      height={600}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                    />
                  </Link>

                  <div className="flex flex-col justify-between space-y-4">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={movie.ageRating === 'P' ? 'success' : 'destructive'}>
                          {movie.ageRating}
                        </Badge>
                        {movie.formats?.map((fmt) => (
                          <Badge key={fmt} variant="outline">
                            {fmt}
                          </Badge>
                        ))}
                        {movie.rating && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                            <Star
                              className="h-3.5 w-3.5 fill-amber-400 text-amber-500"
                              aria-hidden="true"
                            />
                            {movie.rating}/10
                          </span>
                        )}
                      </div>

                      <Link
                        to={`/movies/${movie.id}`}
                        className="block hover:text-indigo-700 transition-colors"
                      >
                        <h2 className="text-xl font-bold text-slate-900">{movie.title}</h2>
                      </Link>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {movie.durationMinutes} phút
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          Khởi chiếu: {formatDateVN(movie.releaseDate)}
                        </span>
                        <span>Thể loại: {movie.genres?.join(', ')}</span>
                      </div>

                      <p className="text-sm leading-relaxed text-slate-600 line-clamp-2">
                        {movie.synopsis}
                      </p>
                    </div>

                    {/* Quick clickable showtimes */}
                    <div className="space-y-2 border-t border-slate-100 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                          {movieShowtimes.length > 0
                            ? `Suất chiếu khả dụng (${movieShowtimes.length})`
                            : 'Chưa mở suất chiếu cho bộ lọc này'}
                        </span>
                        <Link
                          to={`/movies/${movie.id}`}
                          className="text-xs font-semibold text-indigo-700 hover:underline"
                        >
                          Xem tất cả suất chiếu →
                        </Link>
                      </div>

                      {movieShowtimes.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {movieShowtimes.slice(0, 6).map((st) => (
                            <Link
                              key={st.id}
                              to={`/booking/${st.id}`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-indigo-500 hover:bg-indigo-50 hover:text-indigo-700"
                            >
                              <span className="font-bold">{formatTimeVN(st.startsAt)}</span>
                              <span className="text-slate-400">•</span>
                              <span>{st.format}</span>
                              <span className="text-slate-400">•</span>
                              <span className="text-slate-600">
                                {formatCurrencyVND(st.basePriceVnd)}
                              </span>
                            </Link>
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
    </div>
  );
}
