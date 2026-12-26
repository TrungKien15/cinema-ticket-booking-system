import { useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '@/features/auth/AuthContext';
import { Header } from './Header';
import { Footer } from './Footer';

export function RootLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, role, signOut } = useAuth();

  const handleSignOut = async () => {
    await signOut();
    // The account pages send signed-out visitors to the login page themselves.
    if (!pathname.startsWith('/account')) navigate('/', { replace: true });
  };

  useEffect(() => {
    window.scrollTo?.(0, 0);
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col bg-[#090B11] text-[#EEF0F5] print:bg-white print:bg-none print:text-slate-900">
      <Header isSignedIn={isAuthenticated} role={role} onSignOut={handleSignOut} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
