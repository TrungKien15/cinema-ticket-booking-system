import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Check, Clock, Share2, Star, Users } from 'lucide-react';
import { API_BASE_URL } from '@/api/client';
import { useMovie } from '@/api/movieApi';
import { useCinemas, useShowtimes } from '@/api/showtimeApi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatCurrencyVND, formatDateVN, getDateKeyVN } from '@/lib/utils';
import { ShowtimeFilter } from './ShowtimeFilter';
import { ShowtimeList } from './ShowtimeList';

export function MovieDetailPage() {
  const { movieId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [copiedShare, setCopiedShare] = useState(false);

  const cinema = searchParams.get('cinema') || 'all';
  const date = searchParams.get('date') || 'all';
  const format = searchParams.get('format') || 'all';
  const slot = searchParams.get('slot') || 'all';

  const { data: movie, isLoading: movieLoading } = useMovie(movieId);
  const { data: cinemas = [] } = useCinemas();
  const { data: allMovieShowtimes = [] } = useShowtimes({ movieId });
  const { data: showtimes = [], isLoading: showtimesLoading } = useShowtimes({
    movieId,
    cinemaId: cinema,
    date,
    format,
    slot,
  });

  const availableDates = useMemo(() => {
    const unique = new Set(allMovieShowtimes.map((s) => getDateKeyVN(s.startsAt)));
    return Array.from(unique).sort();
  }, [allMovieShowtimes]);

  const updateFilterParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'all') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next);
  };

  const resetFilters = () => {
    setSearchParams({});
  };

  const apiOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  const shareUrl = `${apiOrigin}/share/movies/${encodeURIComponent(movieId)}`;

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard?.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      setCopiedShare(false);
    }
  };

  if (movieLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (!movie) {
    return null;
  }

  return (
    <div className="space-y-8">
      <div>
        <Link
          to="/movies"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Quay lại danh sách phim</span>
        </Link>
      </div>

      {/* Movie info header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[220px_1fr] lg:grid-cols-[250px_1fr]">
          <div className="mx-auto aspect-[2/3] w-52 overflow-hidden rounded-xl bg-slate-900 shadow-md md:mx-0 md:w-full">
            <img
              src={movie.posterUrl}
              alt={`Poster phim ${movie.title}`}
              width={400}
              height={600}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="h-full w-full object-cover"
            />
          </div>

          <div className="space-y-4">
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
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                  {movie.rating}/10
                </span>
              )}
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {movie.title}
            </h1>

            <p className="text-sm leading-relaxed text-slate-700 sm:text-base">{movie.synopsis}</p>

            <div className="grid grid-cols-1 gap-2.5 border-y border-slate-100 py-4 text-sm text-slate-700 sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <span>
                  Thời lượng: <strong>{movie.durationMinutes} phút</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <span>
                  Khởi chiếu: <strong>{formatDateVN(movie.releaseDate)}</strong>
                </span>
              </div>
              {movie.director && (
                <div>
                  Đạo diễn: <strong>{movie.director}</strong>
                </div>
              )}
              {movie.genres?.length > 0 && (
                <div>
                  Thể loại: <strong>{movie.genres.join(', ')}</strong>
                </div>
              )}
              {movie.cast?.length > 0 && (
                <div className="flex items-start gap-2 sm:col-span-2">
                  <Users className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
                  <span>
                    Diễn viên: <strong>{movie.cast.join(', ')}</strong>
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-sm text-slate-600">
                Giá vé từ{' '}
                <strong className="text-base text-indigo-700">
                  {formatCurrencyVND(movie.basePrice)}
                </strong>
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handleCopyShare}>
                  {copiedShare ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      <span>Đã chép liên kết chia sẻ</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="h-4 w-4" aria-hidden="true" />
                      <span>Sao chép link chia sẻ (SSR)</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Showtimes filter & list */}
      <section aria-labelledby="movie-showtimes-heading" className="space-y-4">
        <div>
          <h2 id="movie-showtimes-heading" className="text-xl font-bold text-slate-900">
            Lịch chiếu phim
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Chọn cụm rạp, ngày, định dạng và khung giờ phù hợp để đặt vé.
          </p>
        </div>

        <ShowtimeFilter
          cinemas={cinemas}
          availableDates={availableDates}
          filters={{ cinema, date, format, slot }}
          onChange={updateFilterParam}
          onReset={resetFilters}
        />

        <ShowtimeList
          showtimes={showtimes}
          cinemas={cinemas}
          isLoading={showtimesLoading}
          onResetFilters={resetFilters}
        />
      </section>
    </div>
  );
}
