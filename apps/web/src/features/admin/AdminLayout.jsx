import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Building2, CalendarDays, ChartColumn, Film, LayoutDashboard, LogOut, Popcorn, ScanLine, Tags, Ticket, Users } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { readAdminContext } from './adminApi';

export function AdminLayout() {
  const { status, accessToken, userId, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const context = useQuery({
    queryKey: ['admin-context', userId],
    queryFn: ({ signal }) => readAdminContext(accessToken, signal),
    enabled: status === 'authenticated',
    retry: false, gcTime: 0, staleTime: 0,
  });
  const login = <Navigate to="/login" replace state={{ returnTo: location.pathname + location.search }} />;

  if (status === 'loading') return <p role="status" className="p-6 text-slate-400">Đang khôi phục phiên…</p>;
  if (status === 'anonymous' || context.error?.status === 401) return login;
  if (context.isPending || (context.isFetching && !context.data)) return <p role="status" className="p-6 text-slate-400">Đang kiểm tra quyền truy cập…</p>;

  if (context.isError || !['admin', 'manager'].includes(context.data?.user.role) ||
      context.data.user.status !== 'active' || (context.data.user.role === 'manager' && !context.data.user.cinemaId)) {
    const denied = context.error?.status === 403 || !context.isError;
    return (
      <main className="mx-auto max-w-lg space-y-4 px-5 py-12">
        <h1 className="text-2xl font-bold">{denied ? 'Không có quyền truy cập' : 'Chưa thể tải trang quản trị'}</h1>
        <p role="alert" className="text-sm text-slate-400">{denied ? 'Trang này dành cho tài khoản Admin và Manager đang được phân công.' : 'Vui lòng kiểm tra kết nối và thử lại.'}</p>
        {!denied && <Button onClick={() => context.refetch()}>Thử lại</Button>}
        <Link to="/" className="block text-sm font-medium text-rose-400 underline">Về trang đặt vé</Link>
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
    ...(manager ? [] : [{ to: '/admin/genres', label: 'Thể loại', icon: Tags }]),
    { to: '/admin/catalog/movies', label: 'Phim', icon: Film },
    { to: '/admin/catalog/rooms', label: 'Phòng chiếu', icon: Building2 },
    { to: '/admin/catalog/pricing', label: 'Bảng giá vé', icon: LayoutDashboard },
    // Combos are shared by every cinema, so only an admin sets them up.
    ...(manager ? [] : [{ to: '/admin/catalog/combos', label: 'Combo bắp nước', icon: Popcorn }]),
    { to: '/admin/showtimes', label: 'Suất chiếu', icon: CalendarDays },
    { to: '/admin/bookings', label: 'Đặt chỗ', icon: Ticket },
    ...(manager ? [] : [{ to: '/admin/users', label: 'Người dùng', icon: Users }]),
    { to: '/admin/reports', label: 'Doanh thu', icon: ChartColumn },
    { to: '/staff/check-in', label: 'Soát vé', icon: ScanLine },
  ];

  return (
    <div className="min-h-screen bg-[#090B11] text-[#EEF0F5] lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="border-b border-white/[0.08] bg-[#0B0D14] p-4 lg:border-b-0 lg:border-r lg:p-6">
        <Link to="/admin" className="flex items-center gap-2.5 text-lg font-semibold text-[#EEF0F5]">
          <span className="flex size-8 items-center justify-center rounded-lg bg-rose-600 text-white">
            <Film className="size-4" aria-hidden="true" />
          </span>
          Cinema Booking
        </Link>
        <nav aria-label="Quản trị" className="mt-5 flex flex-wrap gap-2 lg:flex-col">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => cn(
              'flex items-center gap-2 rounded-lg px-3 py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-rose-500',
              isActive ? 'bg-white/[0.08] text-white' : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
            )}>
              <Icon className="size-4" aria-hidden="true" />{label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#090B11]/90 px-5 py-4 backdrop-blur-md sm:px-8">
          <div>
            <p className="font-semibold">{user.fullName}</p>
            <p className="text-sm text-slate-400">{manager ? 'Manager · Quản lý rạp' : 'Admin · Quản trị hệ thống'}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/" className="rounded-lg border border-white/12 bg-[#1A1E28] px-3 py-2 text-sm font-medium hover:bg-[#232836]">Về trang đặt vé</Link>
            <button type="button" onClick={handleSignOut} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/12 bg-[#1A1E28] px-3 py-2 text-sm font-medium hover:bg-[#232836] focus-visible:outline-2 focus-visible:outline-rose-500">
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
