import { createBrowserRouter } from 'react-router-dom';
import { RootLayout } from '@/components/layout/RootLayout';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { HomePage } from '@/features/home/HomePage';
import { homeLoader } from '@/features/home/homeLoader';
import { moviesLoader } from '@/features/movies/moviesLoader';
import { movieDetailLoader } from '@/features/movies/movieDetailLoader';
import { bookingLoader } from '@/features/booking/bookingLoader';
import {
  BookingRoute,
  MovieDetailRoute,
  MoviesRoute,
  NotFoundRoute,
  RouteFallback,
} from './RouteElements';

export const router = createBrowserRouter([
  {
    path: '/admin',
    lazy: async () => ({ Component: (await import('@/features/admin/AdminLayout')).AdminLayout }),
    errorElement: <ErrorBoundary />,
    HydrateFallback: RouteFallback,
    children: [
      { index: true, lazy: async () => ({ Component: (await import('@/features/admin/AdminPages')).AdminOverview }) },
      { path: 'catalog/:resource', lazy: async () => ({ Component: (await import('@/features/admin/AdminCatalogPage')).AdminCatalogPage }) },
      { path: 'showtimes', lazy: async () => ({ Component: (await import('@/features/admin/AdminShowtimesPage')).AdminShowtimesPage }) },
      { path: 'cinemas', lazy: async () => ({ Component: (await import('@/features/admin/AdminPages')).AdminCinemas }) },
      { path: 'cinemas/:cinemaId', lazy: async () => ({ Component: (await import('@/features/admin/AdminPages')).AdminCinema }) },
    ],
  },
  {
    path: '/staff/check-in',
    lazy: async () => ({ Component: (await import('@/features/staff/StaffCheckInPage')).StaffCheckInPage }),
    errorElement: <ErrorBoundary />,
    HydrateFallback: RouteFallback,
  },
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
        path: 'booking/payment-return',
        lazy: async () => ({
          Component: (await import('@/features/booking/payment/PaymentReturnPage'))
            .PaymentReturnPage,
        }),
      },
      {
        path: 'booking/confirmation/:bookingCode',
        lazy: async () => ({
          Component: (await import('@/features/booking/confirmation/ConfirmationPage'))
            .ConfirmationPage,
        }),
      },
      {
        path: 'booking/:showtimeId',
        element: <BookingRoute />,
        loader: bookingLoader,
      },
      {
        path: 'lookup',
        lazy: async () => ({ Component: (await import('@/features/booking/TicketLookupPage')).TicketLookupPage }),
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
