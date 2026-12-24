import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { m } from 'motion/react';
import { Armchair, ArrowLeft, Calendar, Check, Clock, Heart, Share2, Star, Users } from 'lucide-react';
import { API_BASE_URL } from '@/api/client';
import { useMovie } from '@/api/movieApi';
import { useCinemas, useShowtimes } from '@/api/showtimeApi';
import { CINEMA_EASE, ScrollReveal } from '@/components/motion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatCurrencyVND, formatDateVN, getDateKeyVN } from '@/lib/utils';
import { ShowtimeFilter } from './ShowtimeFilter';
import { ShowtimeList } from './ShowtimeList';

function roundTo5000(amount) {
  return Math.round(amount / 5000) * 5000;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function MovieDetailPage() {
  const { movieId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [copiedShare, setCopiedShare] = useState(false);
  const [selectedTier, setSelectedTier] = useState(null);

  const cinema = searchParams.get('cinema') || 'all';
  const date = searchParams.get('date') || 'all';
  const format = searchParams.get('format') || 'all';
  const slot = searchParams.get('slot') || 'all';

  const { data: movie, isLoading: movieLoading } = useMovie(movieId);
  const resolvedMovieId = movie?.id || (UUID_PATTERN.test(movieId || '') ? movieId : '');
  const { data: cinemas = [] } = useCinemas();
  const { data: allMovieShowtimes = [] } = useShowtimes(
    { movieId: resolvedMovieId },
    { enabled: Boolean(resolvedMovieId) }
  );
  const { data: showtimes = [], isLoading: showtimesLoading } = useShowtimes(
    {
      movieId: resolvedMovieId,
      cinemaId: cinema,
      date,
      format,
      slot,
    },
    { enabled: Boolean(resolvedMovieId) }
  );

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
        <Skeleton className="h-64 w-full bg-white/10" />
        <Skeleton className="h-32 w-full bg-white/10" />
      </div>
    );
  }

  if (!movie) {
    return null;
  }

  const basePrice = Number(movie.basePrice) || 95000;
  const passTiers = [
    {
      key: 'standard',
      name: 'Ghế Thường',
      price: basePrice,
      icon: Armchair,
      accent: 'border-white/[0.08] bg-[#11141C]',
      iconClass: 'border border-white/10 bg-[#1A1E28] text-slate-300',
      description: 'Vị trí tiêu chuẩn, góc nhìn rõ ràng toàn bộ màn hình chiếu',
    },
    {
      key: 'vip',
      name: 'Ghế VIP',
      price: roundTo5000(basePrice * 1.25),
      icon: Star,
      accent: 'border-amber-400/25 bg-[#11141C]',
      iconClass: 'border border-amber-400/20 bg-[#1A1E28] text-amber-300',
      description: 'Hàng ghế trung tâm tầm nhìn đẹp, âm thanh vòm sống động',
    },
    {
      key: 'couple',
      name: 'Ghế Đôi (Couple)',
      price: roundTo5000(basePrice * 2.1),
      icon: Heart,
      accent: 'border-rose-400/25 bg-[#11141C]',
      iconClass: 'border border-rose-400/20 bg-[#1A1E28] text-rose-300',
      description: 'Ghế đôi rộng rãi hàng sau cho 2 người, không áp dụng luật ghế lẻ',
    },
  ];

  return (
    <div className="space-y-8">
      <div>
        <Link
          to="/movies"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white hover:underline"
        >
          <ArrowLeft className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <span>Quay lại danh sách phim</span>
        </Link>
      </div>

      {/* Movie info header with atmospheric poster backdrop */}
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11141C] p-5 sm:p-8">
        <img
          src={movie.posterUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-20 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#090B11]/95 via-[#090B11]/88 to-[#090B11]/72"
        />

        <div className="relative z-10 grid grid-cols-1 gap-6 md:grid-cols-[220px_1fr] lg:grid-cols-[250px_1fr]">
          <div className="mx-auto aspect-[2/3] w-52 overflow-hidden rounded-xl border border-white/12 bg-[#07080D] md:mx-0 md:w-full">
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
                  className="rounded-md border-white/15 bg-white/[0.06] font-normal text-slate-200"
                >
                  {fmt}
                </Badge>
              ))}
              {movie.rating && (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/25 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-300 tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" aria-hidden="true" />
                  {movie.rating}/10
                </span>
              )}
            </div>

            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#EEF0F5] sm:text-3xl lg:text-4xl">
              {movie.title}
            </h1>

            <p className="text-sm leading-relaxed text-slate-300 sm:text-base">{movie.synopsis}</p>

            <div className="grid grid-cols-1 gap-2.5 border-y border-white/[0.08] py-4 text-sm text-slate-300 sm:grid-cols-2">
              <div className="flex items-center gap-2 tabular-nums">
                <Clock className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <span>
                  Thời lượng: <strong className="font-medium text-[#EEF0F5]">{movie.durationMinutes} phút</strong>
                </span>
              </div>
              <div className="flex items-center gap-2 tabular-nums">
                <Calendar className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <span>
                  Khởi chiếu:{' '}
                  <strong className="font-medium text-[#EEF0F5]">{formatDateVN(movie.releaseDate)}</strong>
                </span>
              </div>
              {movie.director && (
                <div>
                  Đạo diễn: <strong className="font-medium text-[#EEF0F5]">{movie.director}</strong>
                </div>
              )}
              {movie.genres?.length > 0 && (
                <div>
                  Thể loại: <strong className="font-medium text-[#EEF0F5]">{movie.genres.join(', ')}</strong>
                </div>
              )}
              {movie.cast?.length > 0 && (
                <div className="flex items-start gap-2 sm:col-span-2">
                  <Users className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  <span>
                    Diễn viên: <strong className="font-medium text-[#EEF0F5]">{movie.cast.join(', ')}</strong>
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-sm text-slate-400 tabular-nums">
                Giá vé từ{' '}
                <strong className="font-mono text-lg font-medium text-[#EEF0F5]">
                  {formatCurrencyVND(movie.basePrice)}
                </strong>
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopyShare}
                  className="rounded-lg border-white/12 bg-[#1A1E28] px-4 text-[#EEF0F5] hover:bg-[#232836] hover:text-white"
                >
                  {copiedShare ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                      <span>Đã chép liên kết chia sẻ</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      <span>Sao chép link chia sẻ</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Ticket Pass Tiers (reference VND pricing) */}
      <ScrollReveal>
        <section aria-labelledby="ticket-tiers-heading" className="space-y-4">
          <div>
            <h2 id="ticket-tiers-heading" className="text-lg font-semibold text-[#EEF0F5] sm:text-xl">
              Hạng vé & bảng giá tham khảo (2D)
            </h2>
            <p className="mt-1 text-xs text-slate-400 sm:text-sm">
              Giá chính xác theo từng định dạng (2D/3D/IMAX) được tính tự động khi chọn ghế
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {passTiers.map(({ key, name, price, icon: Icon, accent, iconClass, description }) => {
              const isTierSelected = selectedTier === key;
              return (
                <m.button
                  key={key}
                  type="button"
                  aria-pressed={isTierSelected}
                  onClick={() => setSelectedTier((prev) => (prev === key ? null : key))}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  transition={{ duration: 0.16, ease: CINEMA_EASE }}
                  className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${accent} ${
                    isTierSelected ? 'border-rose-500/80 bg-[#181C26]' : 'hover:border-white/25'
                  }`}
                >
                  <div className="flex w-full items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h3 className="text-base font-semibold text-[#EEF0F5]">{name}</h3>
                      <p className="text-xs leading-relaxed text-slate-400">{description}</p>
                    </div>
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconClass}`}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="mt-4 flex w-full items-baseline justify-between border-t border-dashed border-white/12 pt-3">
                    <span className="text-xs text-slate-400">Tham khảo</span>
                    <span className="font-mono text-lg font-medium text-[#EEF0F5] tabular-nums">
                      {formatCurrencyVND(price)}
                    </span>
                  </div>
                </m.button>
              );
            })}
          </div>
        </section>
      </ScrollReveal>

      {/* Showtimes filter & list */}
      <ScrollReveal delay={0.04}>
        <section aria-labelledby="movie-showtimes-heading" className="space-y-4">
          <div>
            <h2 id="movie-showtimes-heading" className="text-xl font-semibold text-[#EEF0F5]">
              Lịch chiếu phim
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Chọn cụm rạp, ngày, định dạng và khung giờ phù hợp để đặt vé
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
      </ScrollReveal>
    </div>
  );
}
