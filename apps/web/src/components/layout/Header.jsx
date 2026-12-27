import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { Briefcase, Film, LogOut, Menu, Search, Ticket, User, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SearchAutocomplete } from '@/features/movies/SearchAutocomplete';
import { workspaceFor } from '@/features/auth/workspace';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/', label: 'Trang chủ', end: true },
  { to: '/movies', label: 'Phim & Lịch chiếu' },
  { to: '/lookup', label: 'Tra cứu vé', icon: Ticket },
];

function HeaderAccount({ isSignedIn, role, compact = false, signingOut = false, onSignOut, onClick }) {
  const className = cn(
    'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-white/12 bg-[#1A1E28] px-3 font-medium text-slate-100 transition-colors hover:bg-[#232836] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090B11]',
    compact ? 'h-9 text-sm' : 'h-10 w-full text-sm'
  );

  const location = useLocation();
  const workspace = workspaceFor(role);
  // Lets the login page bring the visitor back, above all to a booking in progress.
  const loginState = location.pathname === '/login' ? location.state : { returnTo: location.pathname + location.search };

  return isSignedIn ? (
    <div className={cn('flex gap-2', !compact && 'flex-col')}>
      {workspace && (
        <Link to={workspace.to} onClick={onClick} className={className}>
          <Briefcase className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <span>{workspace.label}</span>
        </Link>
      )}
      <Link to="/account" onClick={onClick} className={className}>
        <User className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        {/* The compact header only has room for the labels on wider screens. */}
        <span className={cn(compact && 'sr-only xl:not-sr-only')}>Tài khoản</span>
      </Link>
      <button
        type="button"
        onClick={onSignOut}
        disabled={signingOut}
        className={cn(className, 'cursor-pointer disabled:cursor-wait disabled:opacity-70')}
      >
        <LogOut className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        <span className={cn(compact && 'sr-only lg:not-sr-only')}>{signingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}</span>
      </button>
    </div>
  ) : (
    <Link to="/login" state={loginState} onClick={onClick} className={className}>
      <User className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      <span>Đăng nhập</span>
    </Link>
  );
}

export function Header({ isSignedIn = false, role = null, onSignOut }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    setMobileMenuOpen(false);
    try {
      await onSignOut?.();
    } finally {
      setSigningOut(false);
    }
  };

  const closeMobilePanels = () => {
    setMobileSearchOpen(false);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#090B11]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-base font-semibold tracking-normal text-[#EEF0F5] sm:text-lg"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600 text-white">
            <Film className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>Cinema Booking</span>
        </Link>

        {/* Desktop navigation */}
        <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map(({ to, label, end, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-white/[0.08] text-white'
                    : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
                )
              }
            >
              {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Right controls: desktop search, tablet/mobile search toggle, auth & mobile menu */}
        <div className="flex shrink-0 items-center gap-2">
          <SearchAutocomplete
            variant="compact"
            inputId="header-movie-search"
            placeholder="Tìm phim, diễn viên"
            className="hidden lg:block lg:w-56 xl:w-64"
          />

          <Button
            variant="ghost"
            size="icon"
            aria-label={mobileSearchOpen ? 'Đóng tìm kiếm' : 'Mở tìm kiếm phim'}
            aria-expanded={mobileSearchOpen}
            className="text-slate-200 hover:bg-white/10 hover:text-white lg:hidden"
            onClick={() => {
              setMobileSearchOpen((prev) => !prev);
              setMobileMenuOpen(false);
            }}
          >
            <Search className="h-5 w-5" aria-hidden="true" />
          </Button>

          <div className="hidden md:block">
            <HeaderAccount
              isSignedIn={isSignedIn}
              role={role}
              compact
              signingOut={signingOut}
              onSignOut={handleSignOut}
            />
          </div>

          <Button
            variant="ghost"
            size="icon"
            aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={mobileMenuOpen}
            className="text-slate-200 hover:bg-white/10 hover:text-white md:hidden"
            onClick={() => {
              setMobileMenuOpen((prev) => !prev);
              setMobileSearchOpen(false);
            }}
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>

      {/* Collapsible autocomplete search (< 1024px) */}
      {mobileSearchOpen && (
        <div className="border-t border-white/[0.08] bg-[#0B0D14]/95 px-4 py-3 backdrop-blur-md lg:hidden">
          <SearchAutocomplete
            variant="compact"
            inputId="mobile-movie-search"
            placeholder="Nhập tên phim, diễn viên..."
            onNavigate={closeMobilePanels}
          />
        </div>
      )}

      {/* Mobile collapsible navigation */}
      {mobileMenuOpen && (
        <nav
          aria-label="Điều hướng di động"
          className="space-y-1 border-t border-white/[0.08] bg-[#0B0D14]/95 px-4 py-3 backdrop-blur-md md:hidden"
        >
          {NAV_ITEMS.map(({ to, label, end, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-white/[0.08] text-white'
                    : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
                )
              }
            >
              {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
              <span>{label}</span>
            </NavLink>
          ))}
          <div className="border-t border-white/[0.08] pt-2">
            <HeaderAccount
              isSignedIn={isSignedIn}
              role={role}
              signingOut={signingOut}
              onSignOut={handleSignOut}
              onClick={() => setMobileMenuOpen(false)}
            />
          </div>
        </nav>
      )}
    </header>
  );
}
