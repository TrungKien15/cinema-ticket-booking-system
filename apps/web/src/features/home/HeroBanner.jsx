import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Clock, Star, Ticket } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn, formatCurrencyVND } from '@/lib/utils';

const AUTO_SLIDE_INTERVAL_MS = 4500;

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function HeroBanner({ featuredMovies = [] }) {
  const [slideState, setSlideState] = useState({
    index: 0,
    direction: 'next',
    animated: false,
  });
  const [isReducedMotion] = useState(() => prefersReducedMotion());
  const [isHovered, setIsHovered] = useState(false);
  const [isFocusWithin, setIsFocusWithin] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  );

  const slideCount = featuredMovies.length;
  const shouldAutoAdvance =
    slideCount > 1 && !isReducedMotion && !isHovered && !isFocusWithin && !isTabHidden;

  useEffect(() => {
    if (typeof document === 'undefined') {
      return undefined;
    }

    const handleVisibilityChange = () => {
      setIsTabHidden(document.visibilityState === 'hidden');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (!shouldAutoAdvance) {
      return undefined;
    }

    const timer = globalThis.setInterval(() => {
      setSlideState((prev) => ({
        index: (prev.index + 1) % slideCount,
        direction: 'next',
        animated: true,
      }));
    }, AUTO_SLIDE_INTERVAL_MS);

    return () => {
      globalThis.clearInterval(timer);
    };
  }, [shouldAutoAdvance, slideCount]);

  if (slideCount === 0) {
    return null;
  }

  const safeIndex = slideState.index % slideCount;
  const current = featuredMovies[safeIndex];
  const slideAnimationClass = slideState.animated
    ? slideState.direction === 'prev'
      ? 'hero-slide-prev'
      : 'hero-slide-next'
    : undefined;

  const handlePrev = () => {
    setSlideState((prev) => ({
      index: (prev.index - 1 + slideCount) % slideCount,
      direction: 'prev',
      animated: true,
    }));
  };

  const handleNext = () => {
    setSlideState((prev) => ({
      index: (prev.index + 1) % slideCount,
      direction: 'next',
      animated: true,
    }));
  };

  const handleSelectIndex = (targetIdx) => {
    if (targetIdx === safeIndex) {
      return;
    }
    setSlideState({
      index: targetIdx,
      direction: targetIdx < safeIndex ? 'prev' : 'next',
      animated: true,
    });
  };

  const handleBlur = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setIsFocusWithin(false);
    }
  };

  return (
    <section
      aria-label="Phim nổi bật"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocusWithin(true)}
      onBlur={handleBlur}
      className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white shadow-lg"
    >
      <div className="relative">
        {slideCount > 1 && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handlePrev}
              aria-label="Phim nổi bật trước"
              className="absolute left-2 top-1/2 z-10 h-9 w-9 -translate-y-1/2 rounded-full border border-white/15 bg-black/35 text-white hover:bg-black/60 hover:text-white focus-visible:ring-2 focus-visible:ring-white sm:left-3 sm:h-10 sm:w-10"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleNext}
              aria-label="Phim nổi bật tiếp theo"
              className="absolute right-2 top-1/2 z-10 h-9 w-9 -translate-y-1/2 rounded-full border border-white/15 bg-black/35 text-white hover:bg-black/60 hover:text-white focus-visible:ring-2 focus-visible:ring-white sm:right-3 sm:h-10 sm:w-10"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </Button>
          </>
        )}

        <div
          key={current.id}
          className={cn(
            'grid grid-cols-1 items-center gap-6 px-12 py-6 sm:px-14 sm:py-8 md:grid-cols-[1fr_210px] lg:grid-cols-[1fr_240px] lg:px-16 lg:py-10',
            slideAnimationClass
          )}
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-rose-600 text-white border-transparent">
                Phim nổi bật tuần
              </Badge>
              <Badge className="bg-white/15 text-slate-100 border-white/20">
                {current.ageRating}
              </Badge>
              {current.formats?.map((fmt) => (
                <Badge key={fmt} className="bg-indigo-500/30 text-indigo-100 border-indigo-400/30">
                  {fmt}
                </Badge>
              ))}
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl lg:text-4xl">
              {current.title}
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-base line-clamp-3">
              {current.synopsis}
            </p>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-200 sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-indigo-300" aria-hidden="true" />
                {current.durationMinutes} phút
              </span>
              {current.rating && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                  <Star className="h-4 w-4 fill-amber-300 text-amber-300" aria-hidden="true" />
                  {current.rating}/10
                </span>
              )}
              <span>
                Giá vé từ{' '}
                <strong className="text-white">{formatCurrencyVND(current.basePrice)}</strong>
              </span>
            </div>

            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
              <Link to={`/movies/${current.id}`} className="w-full sm:w-auto">
                <Button size="lg" className="w-full bg-rose-600 hover:bg-rose-700 text-white sm:w-auto">
                  <Ticket className="h-4 w-4" aria-hidden="true" />
                  <span>Đặt vé ngay</span>
                </Button>
              </Link>
              <Link to="/movies" className="w-full sm:w-auto">
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full border-white/30 bg-white/10 text-white hover:bg-white/20 sm:w-auto"
                >
                  Xem lịch chiếu
                </Button>
              </Link>
            </div>
          </div>

          {/* Poster spotlight (visible from tablet upward) */}
          <div className="hidden md:block">
            <div className="aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/15 shadow-2xl">
              <img
                src={current.posterUrl}
                alt={`Poster phim ${current.title}`}
                width={400}
                height={600}
                loading="eager"
                fetchPriority="high"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Pagination dots */}
      {slideCount > 1 && (
        <div className="flex items-center justify-center border-t border-white/10 bg-black/20 px-5 py-3 sm:px-8 lg:px-10">
          <div className="flex items-center gap-2" role="group" aria-label="Chọn phim nổi bật">
            {featuredMovies.map((movie, idx) => (
              <button
                key={movie.id}
                type="button"
                aria-label={`Xem phim nổi bật ${idx + 1}: ${movie.title}`}
                aria-current={idx === safeIndex ? 'true' : undefined}
                onClick={() => handleSelectIndex(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === safeIndex ? 'w-7 bg-white' : 'w-2 bg-white/40 hover:bg-white/70'
                }`}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
