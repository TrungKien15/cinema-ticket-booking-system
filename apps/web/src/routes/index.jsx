import { createBrowserRouter } from 'react-router-dom';
import { RootLayout } from '../components/layout/RootLayout';
import { HomePage } from '../features/home/HomePage';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    children: [
      {
        index: true,
        element: <HomePage />,
      },
      {
        path: 'movies',
        element: (
          <div className="bg-white p-8 rounded-xl border border-slate-200 text-center">
            <h2 className="text-xl font-bold">Danh sách phim đang chiếu</h2>
            <p className="text-slate-500 mt-2">Trang danh sách phim và lịch chiếu đang được phát triển.</p>
          </div>
        ),
      },
      {
        path: 'lookup',
        element: (
          <div className="bg-white p-8 rounded-xl border border-slate-200 text-center">
            <h2 className="text-xl font-bold">Tra cứu vé đặt</h2>
            <p className="text-slate-500 mt-2">Tính năng tra cứu theo mã đặt chỗ cho khách vãng lai và thành viên.</p>
          </div>
        ),
      },
      {
        path: 'login',
        element: (
          <div className="bg-white p-8 rounded-xl border border-slate-200 text-center">
            <h2 className="text-xl font-bold">Đăng nhập</h2>
            <p className="text-slate-500 mt-2">Trang đăng nhập thành viên / quản trị viên.</p>
          </div>
        ),
      },
    ],
  },
]);
