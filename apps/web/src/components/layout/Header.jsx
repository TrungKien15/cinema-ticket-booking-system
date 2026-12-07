import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Film, Menu, Search, Ticket, User, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SearchAutocomplete } from '@/features/movies/SearchAutocomplete';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/', label: 'Trang chủ', end: true },
  { to: '/movies', label: 'Phim & Lịch chiếu' },
  { to: '/lookup', label: 'Tra cứu vé', icon: Ticket },
];

function HeaderAccount({ isSignedIn, compact = false, onClick }) {
  const className = cn(
    'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 font-medium',
    compact ? 'h-8 text-xs' : 'h-10 w-full text-sm'
  );

  return isSignedIn ? (
    <span className={cn(className, 'bg-indigo-50 text-indigo-700')}>
      <User className="h-4 w-4" aria-hidden="true" />
      <span>Đã đăng nhập</span>
    </span>
  ) : (
    <Link
      to="/login"
      onClick={onClick}
      className={cn(className, 'bg-indigo-600 text-white shadow-xs transition-colors hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2')}
    >
      <User className="h-4 w-4" aria-hidden="true" />
      <span>Đăng nhập</span>
    </Link>
  );
}

export function Header({ isSignedIn = false }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const closeMobilePanels = () => {
    setMobileSearchOpen(false);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2 text-lg font-bold tracking-tight text-indigo-700 sm:text-xl"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
            <Film className="h-5 w-5" aria-hidden="true" />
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
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 font-semibold'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                )
              }
            >
              {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Compact autocomplete search + auth (Desktop & Tablet) */}
        <div className="hidden items-center gap-3 md:flex">
          <SearchAutocomplete
            variant="compact"
            inputId="header-movie-search"
            placeholder="Tìm phim, diễn viên..."
            className="w-48 lg:w-64"
          />

          <HeaderAccount isSignedIn={isSignedIn} compact />
        </div>

        {/* Mobile controls (< 768px) */}
        <div className="flex items-center gap-1.5 md:hidden">
          <Button
            variant="ghost"
            size="icon"
            aria-label={mobileSearchOpen ? 'Đóng tìm kiếm' : 'Mở tìm kiếm phim'}
            aria-expanded={mobileSearchOpen}
            onClick={() => {
              setMobileSearchOpen((prev) => !prev);
              setMobileMenuOpen(false);
            }}
          >
            <Search className="h-5 w-5" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={mobileMenuOpen}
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

      {/* Mobile collapsible autocomplete search */}
      {mobileSearchOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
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
          className="border-t border-slate-200 bg-white px-4 py-3 space-y-1 md:hidden"
        >
          {NAV_ITEMS.map(({ to, label, end, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 font-semibold'
                    : 'text-slate-700 hover:bg-slate-100'
                )
              }
            >
              {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
              <span>{label}</span>
            </NavLink>
          ))}
          <div className="pt-2">
            <HeaderAccount isSignedIn={isSignedIn} onClick={closeMobilePanels} />
          </div>
        </nav>
      )}
    </header>
  );
}
