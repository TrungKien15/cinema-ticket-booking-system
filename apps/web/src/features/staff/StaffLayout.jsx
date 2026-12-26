import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { QrCode, Users } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { canCheckIn, readCinemaName, readCurrentUser } from './staffApi';

const TABS = [
  { to: '/staff/check-in', label: 'Soát vé', icon: QrCode },
  { to: '/staff/showtimes', label: 'Khán giả', icon: Users },
];

/** Frame of the staff pages. Child routes get the account and its access token as outlet context. */
export function StaffLayout() {
  const { status, accessToken } = useAuth();
  const { pathname } = useLocation();
  const me = useQuery({
    queryKey: ['auth-me', accessToken],
    queryFn: ({ signal }) => readCurrentUser(accessToken, signal),
    enabled: status === 'authenticated',
    retry: false, gcTime: 0, staleTime: 0,
  });
  const cinemaId = me.data?.cinemaId;
  const cinemaName = useQuery({
    queryKey: ['cinema-name', cinemaId],
    queryFn: ({ signal }) => readCinemaName(cinemaId, signal),
    enabled: Boolean(cinemaId),
    retry: false,
  });

  const returnTo = pathname.startsWith('/staff/showtimes') ? '/staff/showtimes' : '/staff/check-in';
  if (status === 'loading') return <p role="status" className="p-6 text-slate-400">Đang khôi phục phiên…</p>;
  if (status === 'anonymous' || me.error?.status === 401) return <Navigate to="/login" replace state={{ returnTo }} />;
  if (me.isPending) return <p role="status" className="p-6 text-slate-400">Đang kiểm tra quyền truy cập…</p>;

  if (me.isError || !canCheckIn(me.data)) {
    const denied = !me.isError || me.error?.status === 403;
    return (
      <main className="mx-auto max-w-lg space-y-4 px-5 py-12">
        <h1 className="text-2xl font-bold">{denied ? 'Không có quyền truy cập' : 'Chưa thể tải trang nhân viên'}</h1>
        <p role="alert" className="text-sm text-slate-400">
          {denied ? 'Trang này dành cho nhân viên soát vé, quản lý rạp và quản trị viên đang hoạt động.' : 'Vui lòng kiểm tra kết nối và thử lại.'}
        </p>
        {!denied && <Button onClick={() => me.refetch()}>Thử lại</Button>}
        <Link to="/" className="block text-sm font-medium text-rose-400 underline">Về trang đặt vé</Link>
      </main>
    );
  }

  const user = me.data;
  const cinemaLabel = user.role === 'admin' && !cinemaId ? 'Tất cả cụm rạp' : cinemaName.data;
  const canManage = ['manager', 'admin'].includes(user.role);

  return (
    <div className="min-h-screen bg-[#090B11] text-[#EEF0F5]">
      <header className="border-b border-white/[0.08] bg-[#11141C] px-5 pt-4 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-400">{[user.fullName, cinemaLabel].filter(Boolean).join(' · ')}</p>
          <Link to={canManage ? '/admin' : '/'} className="rounded-lg border border-white/12 px-3 py-2 text-sm font-medium hover:bg-white/[0.05]">
            {canManage ? 'Về trang quản trị' : 'Về trang đặt vé'}
          </Link>
        </div>
        <nav aria-label="Nhân viên" className="mt-2 flex gap-1">
          {TABS.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => cn(
              '-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-rose-500',
              isActive ? 'border-rose-500 text-white' : 'border-transparent text-slate-400 hover:text-slate-100',
            )}>
              <Icon className="size-4" aria-hidden="true" />{label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-5 py-6 sm:px-8">
        <Outlet context={{ user, accessToken }} />
      </main>
    </div>
  );
}
