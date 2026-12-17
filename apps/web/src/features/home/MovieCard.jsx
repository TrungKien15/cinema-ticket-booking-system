import { Link } from 'react-router-dom';
import { Calendar, Clock, Star, Ticket } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { formatCurrencyVND, formatDateVN } from '@/lib/utils';

export function MovieCard({ movie }) {
  const isNowShowing = movie.status === 'now_showing';

  return (
    <Card className="group flex h-full flex-col overflow-hidden transition-shadow hover:shadow-md">
      <Link
        to={`/movies/${movie.id}`}
        className="relative block aspect-[2/3] w-full overflow-hidden bg-slate-900"
      >
        <img
          src={movie.posterUrl}
          alt={`Poster phim ${movie.title}`}
          width={400}
          height={600}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <div className="absolute left-3 top-3 flex items-center gap-1.5">
          <Badge variant={movie.ageRating === 'P' ? 'success' : 'destructive'}>
            {movie.ageRating}
          </Badge>
          {movie.formats?.includes('IMAX') && (
            <Badge className="bg-slate-900/90 text-white border-white/20">IMAX</Badge>
          )}
        </div>
        {movie.rating && (
          <div className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-slate-950/85 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
            <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" aria-hidden="true" />
            <span>{movie.rating}</span>
          </div>
        )}
      </Link>

      <CardContent className="flex flex-1 flex-col gap-2.5 p-4">
        <div className="flex flex-wrap gap-1">
          {movie.genres?.slice(0, 2).map((genre) => (
            <Badge key={genre} variant="secondary" className="text-[11px] font-medium">
              {genre}
            </Badge>
          ))}
        </div>

        <Link to={`/movies/${movie.id}`} className="hover:text-indigo-700 transition-colors">
          <h3 className="text-base font-bold leading-snug text-slate-900 line-clamp-2">
            {movie.title}
          </h3>
        </Link>

        <div className="mt-auto space-y-1 text-xs text-slate-600">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              {movie.durationMinutes} phút
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              {formatDateVN(movie.releaseDate)}
            </span>
          </div>
          <p className="pt-1 text-sm font-semibold text-indigo-700">
            Từ {formatCurrencyVND(movie.basePrice)}
          </p>
        </div>
      </CardContent>

      <CardFooter className="p-4 pt-0">
        <Link to={`/movies/${movie.id}`} className="w-full">
          <Button
            variant={isNowShowing ? 'default' : 'outline'}
            className="w-full"
          >
            <Ticket className="h-4 w-4" aria-hidden="true" />
            <span>{isNowShowing ? 'Chọn suất chiếu' : 'Xem thông tin'}</span>
          </Button>
        </Link>
      </CardFooter>
    </Card>
  );
}
