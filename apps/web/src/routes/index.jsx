import { createBrowserRouter, Navigate } from 'react-router';
import { RootLayout } from '@/components/layout/RootLayout';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { HomePage } from '@/features/home/HomePage';
import { homeLoader } from '@/features/home/homeLoader';
import { RouteFallback } from './RouteElements';

export const router = createBrowserRouter([
  {
    path: '/admin',
    lazy: async () => ({ Component: (await import('@/features/admin/AdminLayout')).AdminLayout }),
    errorElement: <ErrorBoundary />,
    HydrateFallback: RouteFallback,
    children: [
      { index: true, lazy: async () => ({ Component: (await import('@/features/admin/AdminPages')).AdminOverview }) },
      { path: 'catalog/:resource', lazy: async () => ({ Component: (await import('@/features/admin/AdminCatalogPage')).AdminCatalogPage }) },
      { path: 'genres', lazy: async () => ({ Component: (await import('@/features/admin/AdminGenresPage')).AdminGenresPage }) },
      { path: 'rooms/:roomId/seats', lazy: async () => ({ Component: (await import('@/features/admin/RoomSeatsPage')).RoomSeatsPage }) },
      { path: 'showtimes', lazy: async () => ({ Component: (await import('@/features/admin/AdminShowtimesPage')).AdminShowtimesPage }) },
      { path: 'bookings', lazy: async () => ({ Component: (await import('@/features/admin/AdminBookingsPage')).AdminBookingsPage }) },
      { path: 'users', lazy: async () => ({ Component: (await import('@/features/admin/AdminUsersPage')).AdminUsersPage }) },
      { path: 'reports', lazy: async () => ({ Component: (await import('@/features/admin/reports/AdminRevenuePage')).AdminRevenuePage }) },
      { path: 'cinemas', lazy: async () => ({ Component: (await import('@/features/admin/AdminPages')).AdminCinemas }) },
      { path: 'cinemas/:cinemaId', lazy: async () => ({ Component: (await import('@/features/admin/AdminPages')).AdminCinema }) },
    ],
  },
  {
    path: '/staff',
    lazy: async () => ({ Component: (await import('@/features/staff/StaffLayout')).StaffLayout }),
    errorElement: <ErrorBoundary />,
    HydrateFallback: RouteFallback,
    children: [
      { index: true, element: <Navigate to="/staff/check-in" replace /> },
      { path: 'check-in', lazy: async () => ({ Component: (await import('@/features/staff/StaffCheckInPage')).StaffCheckInPage }) },
      { path: 'showtimes', lazy: async () => ({ Component: (await import('@/features/staff/StaffShowtimesPage')).StaffShowtimesPage }) },
      { path: 'showtimes/:showtimeId', lazy: async () => ({ Component: (await import('@/features/staff/AttendeesPage')).AttendeesPage }) },
    ],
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
        lazy: async () => {
          const [{ MoviesPage }, { moviesLoader }] = await Promise.all([
            import('@/features/movies/MoviesPage'),
            import('@/features/movies/moviesLoader'),
          ]);
          return { Component: MoviesPage, loader: moviesLoader };
        },
      },
      {
        path: 'movies/:movieId',
        lazy: async () => {
          const [{ MovieDetailPage }, { movieDetailLoader }] = await Promise.all([
            import('@/features/movies/MovieDetailPage'),
            import('@/features/movies/movieDetailLoader'),
          ]);
          return { Component: MovieDetailPage, loader: movieDetailLoader };
        },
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
        lazy: async () => {
          const [{ BookingPage }, { bookingLoader }] = await Promise.all([
            import('@/features/booking/BookingPage'),
            import('@/features/booking/bookingLoader'),
          ]);
          return { Component: BookingPage, loader: bookingLoader };
        },
      },
      {
        path: 'lookup',
        lazy: async () => {
          const [{ TicketLookupPage }, { ticketLookupAction }] = await Promise.all([
            import('@/features/booking/TicketLookupPage'),
            import('@/features/booking/ticketLookupAction'),
          ]);
          return { Component: TicketLookupPage, action: ticketLookupAction };
        },
      },
      {
        path: 'account',
        lazy: async () => ({ Component: (await import('@/features/account/AccountLayout')).AccountLayout }),
        children: [
          { index: true, lazy: async () => ({ Component: (await import('@/features/account/ProfilePage')).ProfilePage }) },
          { path: 'bookings', lazy: async () => ({ Component: (await import('@/features/account/BookingHistoryPage')).BookingHistoryPage }) },
        ],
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
        path: 'forgot-password',
        lazy: async () => ({ Component: (await import('@/features/auth/ForgotPasswordPage')).ForgotPasswordPage }),
      },
      {
        path: 'reset-password',
        lazy: async () => ({ Component: (await import('@/features/auth/ResetPasswordPage')).ResetPasswordPage }),
      },
      {
        path: '*',
        lazy: async () => ({ Component: (await import('@/features/error/NotFoundPage')).NotFoundPage }),
      },
    ],
  },
]);
