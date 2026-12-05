import { createBrowserRouter } from 'react-router-dom';
import { RootLayout } from '@/components/layout/RootLayout';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { HomePage } from '@/features/home/HomePage';
import { homeLoader } from '@/features/home/homeLoader';
import { moviesLoader } from '@/features/movies/moviesLoader';
import { movieDetailLoader } from '@/features/movies/movieDetailLoader';
import {
  MovieDetailRoute,
  MoviesRoute,
  NotFoundRoute,
  RouteFallback,
} from './RouteElements';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    errorElement: <ErrorBoundary />,
    HydrateFallback: RouteFallback,
    children: [
      {
        index: true,
        element: <HomePage />,
        loader: homeLoader,
      },
      {
        path: 'movies',
        element: <MoviesRoute />,
        loader: moviesLoader,
      },
      {
        path: 'movies/:movieId',
        element: <MovieDetailRoute />,
        loader: movieDetailLoader,
      },
      {
        path: 'booking/:showtimeId',
        element: (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <h1 className="text-xl font-bold text-slate-900">Chọn ghế & Đặt vé</h1>
            <p className="mt-2 text-sm text-slate-600">
              Sơ đồ ghế trực quan (SeatMap) và luồng đặt vé sẽ được hoàn thiện trong Tuần 2.
            </p>
          </div>
        ),
      },
      {
        path: 'lookup',
        element: (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <h1 className="text-xl font-bold text-slate-900">Tra cứu vé đặt</h1>
            <p className="mt-2 text-sm text-slate-600">
              Tính năng tra cứu và hủy vé theo mã đặt chỗ cho khách vãng lai và thành viên.
            </p>
          </div>
        ),
      },
      {
        path: 'login',
        lazy: async () => ({ Component: (await import('@/features/auth/LoginPage')).LoginPage }),
      },
      {
        path: 'register',
        lazy: async () => ({ Component: (await import('@/features/auth/RegisterPage')).RegisterPage }),
      },
      {
        path: 'verify-email',
        lazy: async () => ({ Component: (await import('@/features/auth/VerifyEmailPage')).VerifyEmailPage }),
      },
      {
        path: '*',
        element: <NotFoundRoute />,
      },
    ],
  },
]);
