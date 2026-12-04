import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MovieCard } from './MovieCard';

function MovieGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <Skeleton className="aspect-[2/3] w-full" />
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
  );
}

function MovieGrid({ movies, emptyMessage }) {
  if (movies.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-600">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
      {movies.map((movie) => (
        <MovieCard key={movie.id} movie={movie} />
      ))}
    </div>
  );
}

export function MovieSection({ movies = [], isLoading = false }) {
  const nowShowing = movies.filter((m) => m.status === 'now_showing');
  const upcoming = movies.filter((m) => m.status === 'upcoming');

  return (
    <section aria-labelledby="movie-section-heading" className="space-y-5">
      <Tabs defaultValue="now_showing">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="movie-section-heading"
              className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl"
            >
              Danh sách phim
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Cập nhật lịch chiếu 2D, 3D, IMAX mới nhất tại hệ thống rạp.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
            <TabsList>
              <TabsTrigger value="now_showing">
                Đang chiếu ({nowShowing.length})
              </TabsTrigger>
              <TabsTrigger value="upcoming">
                Sắp chiếu ({upcoming.length})
              </TabsTrigger>
            </TabsList>

            <Link to="/movies">
              <Button variant="ghost" size="sm" className="text-indigo-700 hover:text-indigo-800">
                <span>Xem tất cả</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>

        <TabsContent value="now_showing">
          {isLoading ? (
            <MovieGridSkeleton />
          ) : (
            <MovieGrid
              movies={nowShowing}
              emptyMessage="Hiện chưa có phim đang chiếu nào."
            />
          )}
        </TabsContent>

        <TabsContent value="upcoming">
          {isLoading ? (
            <MovieGridSkeleton />
          ) : (
            <MovieGrid
              movies={upcoming}
              emptyMessage="Hiện chưa có phim sắp chiếu nào."
            />
          )}
        </TabsContent>
      </Tabs>
    </section>
  );
}
