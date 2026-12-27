import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, m } from 'motion/react';
import { ChevronLeft, ChevronRight, Clock, Star, Ticket } from 'lucide-react';
import { CINEMA_EASE } from '@/components/motion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn, formatCurrencyVND } from '@/lib/utils';

const AUTO_SLIDE_INTERVAL_MS = 4500;

const SLIDE_VARIANTS = {
  enter: (direction) => ({
    x: direction === 'prev' ? '-24%' : '24%',
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
    transition: { duration: 0.42, ease: CINEMA_EASE },
  },
  exit: (direction) => ({
    x: direction === 'prev' ? '24%' : '-24%',
    opacity: 0,
    transition: { duration: 0.34, ease: CINEMA_EASE },
  }),
};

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
      className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11141C] text-[#EEF0F5]"
    >
      {/* Atmospheric blurred poster backdrop */}
      <AnimatePresence initial={false}>
        <m.img
          key={`backdrop-${current.id}`}
          src={current.posterUrl}
          alt=""
          aria-hidden="true"
          initial={{ opacity: 0, scale: 1.05 }}
          animate={{ opacity: 0.25, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.42, ease: CINEMA_EASE }}
          className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover blur-3xl"
        />
      </AnimatePresence>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#090B11] via-[#090B11]/88 to-[#090B11]/55"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090B11] via-transparent to-[#090B11]/35"
      />

      <div className="relative z-10">
        {slideCount > 1 && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handlePrev}
              aria-label="Phim nổi bật trước"
              className="absolute left-2 top-1/2 z-20 h-9 w-9 -translate-y-1/2 rounded-lg border border-white/12 bg-[#11141C]/85 text-slate-100 hover:bg-[#1A1E28] hover:text-white focus-visible:ring-2 focus-visible:ring-rose-500 sm:left-3 sm:h-10 sm:w-10"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleNext}
              aria-label="Phim nổi bật tiếp theo"
              className="absolute right-2 top-1/2 z-20 h-9 w-9 -translate-y-1/2 rounded-lg border border-white/12 bg-[#11141C]/85 text-slate-100 hover:bg-[#1A1E28] hover:text-white focus-visible:ring-2 focus-visible:ring-rose-500 sm:right-3 sm:h-10 sm:w-10"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </Button>
          </>
        )}

        <div className="relative overflow-hidden">
          <AnimatePresence mode="popLayout" initial={false} custom={slideState.direction}>
            <m.div
              key={current.id}
              custom={slideState.direction}
              variants={SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              className={cn(
                'grid grid-cols-1 items-center gap-6 px-12 py-8 sm:px-16 sm:py-10 md:grid-cols-[1fr_220px] lg:grid-cols-[1fr_260px] lg:px-16 lg:py-12',
                slideAnimationClass
              )}
            >
              <div className="space-y-4 sm:space-y-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="rounded-md border-transparent bg-rose-600/90 px-2.5 py-0.5 text-xs font-medium text-white">
                    Phim nổi bật tuần
                  </Badge>
                  <Badge className="rounded-md border-white/15 bg-white/[0.06] text-xs font-medium text-slate-200">
                    {current.ageRating}
                  </Badge>
                  {current.formats?.map((fmt) => (
                    <Badge
                      key={fmt}
                      className="rounded-md border-white/10 bg-white/[0.04] text-xs font-normal text-slate-300"
                    >
                      {fmt}
                    </Badge>
                  ))}
                </div>

                <h1 className="text-3xl font-semibold tracking-[-0.02em] text-[#EEF0F5] sm:text-4xl lg:text-5xl lg:leading-[1.08]">
                  {current.title}
                </h1>

                <p className="line-clamp-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
                  {current.synopsis}
                </p>

                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 sm:text-sm">
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Clock className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    {current.durationMinutes} phút
                  </span>
                  {current.rating && (
                    <span className="inline-flex items-center gap-1.5 font-medium text-amber-300 tabular-nums">
                      <Star className="h-4 w-4 fill-amber-300 text-amber-300" aria-hidden="true" />
                      {current.rating}/10
                    </span>
                  )}
                  {current.minPriceVnd && (
                    <span className="tabular-nums">
                      Giá vé từ{' '}
                      <strong className="font-mono font-medium text-[#EEF0F5]">{formatCurrencyVND(current.minPriceVnd)}</strong>
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
                  <Link to={`/movies/${current.id}`} className="w-full sm:w-auto">
                    <Button
                      size="lg"
                      className="w-full rounded-lg bg-[#EEF0F5] px-6 font-medium text-[#090B11] shadow-none transition-[background-color,transform] duration-150 hover:bg-white active:scale-[0.97] sm:w-auto"
                    >
                      <Ticket className="h-4 w-4" aria-hidden="true" />
                      <span>Đặt vé ngay</span>
                    </Button>
                  </Link>
                  <Link to="/movies" className="w-full sm:w-auto">
                    <Button
                      size="lg"
                      variant="ghost"
                      className="w-full rounded-lg border border-white/12 bg-[#1A1E28]/90 px-6 font-medium text-[#EEF0F5] transition-[background-color,transform] duration-150 hover:bg-[#232836] hover:text-white active:scale-[0.97] sm:w-auto"
                    >
                      Xem lịch chiếu
                    </Button>
                  </Link>
                </div>
              </div>

              {/* Poster spotlight (visible from tablet upward) */}
              <div className="hidden md:block">
                <div className="aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/15">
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
            </m.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Pagination dots (accessible touch target size) */}
      {slideCount > 1 && (
        <div className="relative z-10 flex items-center justify-center border-t border-white/[0.08] bg-[#090B11]/60 px-5 py-1.5 backdrop-blur-sm sm:px-8 lg:px-10">
          <div className="flex items-center gap-1" role="group" aria-label="Chọn phim nổi bật">
            {featuredMovies.map((movie, idx) => (
              <button
                key={movie.id}
                type="button"
                aria-label={`Xem phim nổi bật ${idx + 1}: ${movie.title}`}
                aria-current={idx === safeIndex ? 'true' : undefined}
                onClick={() => handleSelectIndex(idx)}
                className="group flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-md px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'block h-1.5 rounded-full transition-[width,background-color] duration-200',
                    idx === safeIndex
                      ? 'w-7 bg-rose-500'
                      : 'w-2 bg-white/30 group-hover:bg-white/60'
                  )}
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
