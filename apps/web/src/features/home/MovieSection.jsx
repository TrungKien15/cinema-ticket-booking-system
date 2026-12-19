import { useState } from 'react';
import { Link } from 'react-router-dom';
import { m } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { SPRING_TAB } from '@/components/motion';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MovieCard } from './MovieCard';

function MovieGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#11141C] p-4">
          <Skeleton className="aspect-[2/3] w-full bg-white/10" />
          <Skeleton className="h-5 w-3/4 bg-white/10" />
          <Skeleton className="h-4 w-1/2 bg-white/10" />
          <Skeleton className="h-10 w-full rounded-lg bg-white/10" />
        </div>
      ))}
    </div>
  );
}

function MovieGrid({ movies, emptyMessage }) {
  if (movies.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-white/15 bg-[#11141C] px-6 py-12 text-center text-sm text-slate-400">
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
  const [activeTab, setActiveTab] = useState('now_showing');
  const nowShowing = movies.filter((m) => m.status === 'now_showing');
  const upcoming = movies.filter((m) => m.status === 'upcoming');

  const triggerClass =
    'relative overflow-hidden rounded-md text-slate-300 hover:text-white data-[state=active]:bg-transparent data-[state=active]:text-white data-[state=active]:shadow-none';

  return (
    <section aria-labelledby="movie-section-heading" className="space-y-5">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="movie-section-heading"
              className="text-xl font-semibold tracking-tight text-[#EEF0F5] sm:text-2xl"
            >
              Danh sách phim
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Cập nhật lịch chiếu 2D, 3D, IMAX mới nhất tại hệ thống rạp
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
            <TabsList className="rounded-lg border border-white/[0.08] bg-[#11141C] p-1">
              <TabsTrigger value="now_showing" className={triggerClass}>
                {activeTab === 'now_showing' && (
                  <m.span
                    layoutId="home-movie-tab-pill"
                    transition={SPRING_TAB}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-md bg-rose-600"
                  />
                )}
                <span className="relative z-10">Đang chiếu ({nowShowing.length})</span>
              </TabsTrigger>
              <TabsTrigger value="upcoming" className={triggerClass}>
                {activeTab === 'upcoming' && (
                  <m.span
                    layoutId="home-movie-tab-pill"
                    transition={SPRING_TAB}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-md bg-rose-600"
                  />
                )}
                <span className="relative z-10">Sắp chiếu ({upcoming.length})</span>
              </TabsTrigger>
            </TabsList>

            <Link to="/movies">
              <Button
                variant="ghost"
                size="sm"
                className="rounded-lg text-slate-300 hover:bg-white/[0.06] hover:text-white"
              >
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
