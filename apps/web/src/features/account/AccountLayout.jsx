import { useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { Ticket, User } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { cn } from '@/lib/utils';

const TABS = [
  { to: '/account', label: 'Hồ sơ', icon: User, end: true },
  { to: '/account/bookings', label: 'Lịch sử đặt vé', icon: Ticket },
];

/**
 * Frame of the signed-in customer's pages. Child routes get the access token as outlet context,
 * and `endSession(state)` to sign out and hand `state` to the login page this layout redirects to.
 */
export function AccountLayout() {
  const { status, accessToken, userId, signOut } = useAuth();
  const { pathname } = useLocation();
  const [loginState, setLoginState] = useState(null);

  if (status === 'loading') return <p role="status" className="py-10 text-slate-400">Đang khôi phục phiên…</p>;
  if (status !== 'authenticated') return <Navigate to="/login" replace state={loginState ?? { returnTo: pathname }} />;

  const endSession = (state) => {
    setLoginState(state);
    return signOut();
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Tài khoản của tôi</h1>
        <nav aria-label="Tài khoản" className="flex gap-1 border-b border-white/[0.08]">
          {TABS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => cn(
                '-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-rose-500',
                isActive ? 'border-rose-500 text-white' : 'border-transparent text-slate-400 hover:text-slate-100'
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
      <Outlet context={{ accessToken, userId, endSession }} />
    </div>
  );
}
