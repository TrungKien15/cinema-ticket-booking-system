import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Film, Menu, Search, Ticket, User, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/', label: 'Trang chủ', end: true },
  { to: '/movies', label: 'Phim & Lịch chiếu' },
  { to: '/lookup', label: 'Tra cứu vé', icon: Ticket },
];

export function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();

  const handleQuickSearch = (e) => {
    e.preventDefault();
    const trimmed = searchTerm.trim();
    if (!trimmed) {
      navigate('/movies');
    } else {
      navigate(`/movies?q=${encodeURIComponent(trimmed)}`);
    }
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

        {/* Compact search + auth (Desktop & Tablet) */}
        <div className="hidden items-center gap-3 md:flex">
          <form onSubmit={handleQuickSearch} className="relative w-48 lg:w-64" role="search">
            <label htmlFor="header-movie-search" className="sr-only">
              Tìm kiếm phim
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <Input
              id="header-movie-search"
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm phim, diễn viên..."
              className="h-9 pl-9 pr-3 text-sm bg-slate-50"
            />
          </form>

          <Link to="/login">
            <Button size="sm" className="gap-1.5">
              <User className="h-4 w-4" aria-hidden="true" />
              <span>Đăng nhập</span>
            </Button>
          </Link>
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

      {/* Mobile collapsible search */}
      {mobileSearchOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
          <form onSubmit={handleQuickSearch} className="flex items-center gap-2" role="search">
            <label htmlFor="mobile-movie-search" className="sr-only">
              Tìm kiếm phim
            </label>
            <Input
              id="mobile-movie-search"
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Nhập tên phim, diễn viên..."
              className="h-10 flex-1"
            />
            <Button type="submit" size="default">
              Tìm
            </Button>
          </form>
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
            <Link to="/login" onClick={() => setMobileMenuOpen(false)} className="block">
              <Button className="w-full gap-2">
                <User className="h-4 w-4" aria-hidden="true" />
                <span>Đăng nhập</span>
              </Button>
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
