import { createBrowserRouter } from 'react-router-dom';
import { RootLayout } from '@/components/layout/RootLayout';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { HomePage } from '@/features/home/HomePage';
import { homeLoader } from '@/features/home/homeLoader';
import { NotFoundRoute, RouteFallback } from './RouteElements';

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
        element: (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <h1 className="text-xl font-bold text-slate-900">Danh sách phim & Lịch chiếu</h1>
            <p className="mt-2 text-sm text-slate-600">
              Tính năng tìm kiếm Autocomplete & bộ lọc suất chiếu sẽ được hoàn thiện trong Ng1.2 – Ng1.3.
            </p>
          </div>
        ),
      },
      {
        path: 'movies/:movieId',
        element: (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <h1 className="text-xl font-bold text-slate-900">Chi tiết phim & Chọn suất chiếu</h1>
            <p className="mt-2 text-sm text-slate-600">
              Trang chi tiết phim và chọn suất chiếu sẽ được hoàn thiện trong Ng1.3.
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
        element: (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <h1 className="text-xl font-bold text-slate-900">Đăng nhập</h1>
            <p className="mt-2 text-sm text-slate-600">
              Trang đăng nhập thành viên / quản trị viên.
            </p>
          </div>
        ),
      },
      {
        path: '*',
        element: <NotFoundRoute />,
      },
    ],
  },
]);
