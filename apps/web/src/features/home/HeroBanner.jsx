import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Clock, Star, Ticket } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatCurrencyVND } from '@/lib/utils';

export function HeroBanner({ featuredMovies = [] }) {
  const [activeIndex, setActiveIndex] = useState(0);

  if (featuredMovies.length === 0) {
    return null;
  }

  const safeIndex = activeIndex % featuredMovies.length;
  const current = featuredMovies[safeIndex];

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + featuredMovies.length) % featuredMovies.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % featuredMovies.length);
  };

  return (
    <section
      aria-label="Phim nổi bật"
      className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white shadow-lg"
    >
      <div className="grid grid-cols-1 items-center gap-6 p-5 sm:p-8 md:grid-cols-[1fr_210px] lg:grid-cols-[1fr_240px] lg:p-10">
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
              Giá vé từ <strong className="text-white">{formatCurrencyVND(current.basePrice)}</strong>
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

      {/* Carousel controls */}
      {featuredMovies.length > 1 && (
        <div className="flex items-center justify-between border-t border-white/10 bg-black/20 px-5 py-3 sm:px-8 lg:px-10">
          <div className="flex items-center gap-2" role="group" aria-label="Chọn phim nổi bật">
            {featuredMovies.map((movie, idx) => (
              <button
                key={movie.id}
                type="button"
                aria-label={`Xem phim nổi bật ${idx + 1}: ${movie.title}`}
                aria-current={idx === safeIndex ? 'true' : undefined}
                onClick={() => setActiveIndex(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === safeIndex ? 'w-7 bg-white' : 'w-2 bg-white/40 hover:bg-white/70'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={handlePrev}
              aria-label="Phim nổi bật trước"
              className="h-8 w-8 text-white hover:bg-white/15 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleNext}
              aria-label="Phim nổi bật tiếp theo"
              className="h-8 w-8 text-white hover:bg-white/15 hover:text-white"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
