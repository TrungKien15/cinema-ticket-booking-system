import { Link } from 'react-router';
import { m } from 'motion/react';
import { Calendar, Clock, Star, Ticket } from 'lucide-react';
import { CINEMA_EASE } from '@/components/motion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { formatCurrencyVND, formatDateVN } from '@/lib/utils';

export function MovieCard({ movie }) {
  const isNowShowing = movie.status === 'now_showing';

  return (
    <m.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.18, ease: CINEMA_EASE }}
      className="h-full"
    >
      <Card className="group flex h-full flex-col overflow-hidden rounded-2xl border-white/[0.08] bg-[#11141C] text-[#EEF0F5] shadow-none transition-colors duration-150 hover:border-white/20">
        <Link
          to={`/movies/${movie.id}`}
          className="relative block aspect-[2/3] w-full overflow-hidden bg-[#07080D]"
        >
          <img
            src={movie.posterUrl}
            alt={`Poster phim ${movie.title}`}
            width={400}
            height={600}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#11141C] to-transparent"
          />
          <div className="absolute left-3 top-3 flex items-center gap-1.5">
            <Badge
              variant={movie.ageRating === 'P' ? 'success' : 'destructive'}
              className="rounded-md"
            >
              {movie.ageRating}
            </Badge>
            {movie.formats?.includes('IMAX') && (
              <Badge className="rounded-md border-white/15 bg-[#090B11]/80 text-white backdrop-blur-sm">
                IMAX
              </Badge>
            )}
          </div>
          {movie.rating && (
            <div className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-md border border-white/12 bg-[#090B11]/80 px-2 py-0.5 text-xs font-medium text-amber-300 backdrop-blur-sm tabular-nums">
              <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" aria-hidden="true" />
              <span>{movie.rating}</span>
            </div>
          )}
        </Link>

        <CardContent className="flex flex-1 flex-col gap-2.5 p-4">
          <div className="flex flex-wrap gap-1">
            {movie.genres?.slice(0, 2).map((genre) => (
              <Badge
                key={genre}
                variant="secondary"
                className="rounded-md border-white/[0.08] bg-white/[0.05] text-[11px] font-normal text-slate-300"
              >
                {genre}
              </Badge>
            ))}
          </div>

          <Link to={`/movies/${movie.id}`} className="transition-colors hover:text-rose-400">
            <h3 className="line-clamp-2 text-base font-semibold leading-snug text-[#EEF0F5]">
              {movie.title}
            </h3>
          </Link>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-400 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {movie.durationMinutes} phút
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {formatDateVN(movie.releaseDate)}
            </span>
          </div>

          {movie.minPriceVnd && (
            <p className="font-mono text-sm font-medium text-[#EEF0F5] tabular-nums">Từ {formatCurrencyVND(movie.minPriceVnd)}</p>
          )}
        </CardContent>

        <CardFooter className="p-4 pt-0">
          <Link to={`/movies/${movie.id}`} className="w-full">
            {isNowShowing ? (
              <Button className="w-full rounded-lg bg-rose-600 font-medium text-white transition-[background-color,transform] duration-150 hover:bg-rose-500 active:scale-[0.97]">
                <Ticket className="h-4 w-4" aria-hidden="true" />
                <span>Chọn suất chiếu</span>
              </Button>
            ) : (
              <Button
                variant="outline"
                className="w-full rounded-lg border-white/12 bg-[#1A1E28] font-medium text-[#EEF0F5] transition-[background-color,transform] duration-150 hover:bg-[#232836] hover:text-white active:scale-[0.97]"
              >
                <span>Xem thông tin</span>
              </Button>
            )}
          </Link>
        </CardFooter>
      </Card>
    </m.div>
  );
}
