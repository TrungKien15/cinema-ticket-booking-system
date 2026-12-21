import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Building2, CalendarDays, ChartColumn, Film, LayoutDashboard, LogOut, ScanLine } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { readAdminContext } from './adminApi';

export function AdminLayout() {
  const { status, accessToken, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const context = useQuery({
    queryKey: ['admin-context', accessToken],
    queryFn: ({ signal }) => readAdminContext(accessToken, signal),
    enabled: status === 'authenticated',
    retry: false, gcTime: 0, staleTime: 0,
  });
  const login = <Navigate to="/login" replace state={{ returnToAdmin: true }} />;

  if (status === 'loading') return <p role="status" className="p-6 text-slate-600">Đang khôi phục phiên…</p>;
  if (status === 'anonymous' || context.error?.status === 401) return login;
  if (context.isPending || context.isFetching) return <p role="status" className="p-6 text-slate-600">Đang kiểm tra quyền truy cập…</p>;

  if (context.isError || !['admin', 'manager'].includes(context.data?.user.role) ||
      context.data.user.status !== 'active' || (context.data.user.role === 'manager' && !context.data.user.cinemaId)) {
    const denied = context.error?.status === 403 || !context.isError;
    return (
      <main className="mx-auto max-w-lg space-y-4 px-5 py-12">
        <h1 className="text-2xl font-bold">{denied ? 'Không có quyền truy cập' : 'Chưa thể tải trang quản trị'}</h1>
        <p role="alert" className="text-sm text-slate-600">{denied ? 'Trang này dành cho tài khoản Admin và Manager đang được phân công.' : 'Vui lòng kiểm tra kết nối và thử lại.'}</p>
        {!denied && <Button onClick={() => context.refetch()}>Thử lại</Button>}
        <Link to="/" className="block text-sm font-medium text-indigo-700 underline">Về trang đặt vé</Link>
      </main>
    );
  }

  const handleSignOut = () => {
    // Leave the portal first so the anonymous state does not redirect to /login.
    navigate('/', { replace: true });
    void signOut();
  };

  const { user, cinemas } = context.data;
  const manager = user.role === 'manager';
  const scopedCinemas = manager ? cinemas.filter((cinema) => cinema.id === user.cinemaId) : cinemas;
  const links = [
    { to: '/admin', label: 'Tổng quan', icon: LayoutDashboard, end: true },
    { to: '/admin/cinemas', label: manager ? 'Rạp của tôi' : 'Cụm rạp', icon: Building2 },
    { to: '/admin/catalog/movies', label: 'Phim', icon: Film },
    { to: '/admin/catalog/rooms', label: 'Phòng chiếu', icon: Building2 },
    { to: '/admin/catalog/pricing', label: 'Bảng giá vé', icon: LayoutDashboard },
    { to: '/admin/showtimes', label: 'Suất chiếu', icon: CalendarDays },
    { to: '/admin/reports', label: 'Doanh thu', icon: ChartColumn },
    { to: '/staff/check-in', label: 'Soát vé', icon: ScanLine },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="border-b border-slate-200 bg-white p-4 lg:border-b-0 lg:border-r lg:p-6">
        <Link to="/admin" className="flex items-center gap-2 text-lg font-bold text-indigo-700">
          <Film className="size-6" aria-hidden="true" /> Cinema Booking
        </Link>
        <nav aria-label="Quản trị" className="mt-5 flex flex-wrap gap-2 lg:flex-col">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => cn(
              'flex items-center gap-2 rounded-lg px-3 py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-indigo-600',
              isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'
            )}>
              <Icon className="size-4" aria-hidden="true" />{label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4 sm:px-8">
          <div>
            <p className="font-semibold">{user.fullName}</p>
            <p className="text-sm text-slate-600">{manager ? 'Manager · Quản lý rạp' : 'Admin · Quản trị hệ thống'}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50">Về trang đặt vé</Link>
            <button type="button" onClick={handleSignOut} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-indigo-600">
              <LogOut className="size-4" aria-hidden="true" />Đăng xuất
            </button>
          </div>
        </header>
        <main key={location.pathname} className="mx-auto max-w-6xl space-y-6 px-5 py-6 sm:px-8 sm:py-8">
          <Outlet context={{ user, cinemas: scopedCinemas, accessToken }} />
        </main>
      </div>
    </div>
  );
}
