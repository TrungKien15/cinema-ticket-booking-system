import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Film, Loader2, Search, UserCheck, X } from 'lucide-react';
import { useSearchMovies } from '@/api/movieApi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent } from '@/components/ui/popover';
import { useDebounce } from '@/hooks/useDebounce';
import { cn, formatCurrencyVND } from '@/lib/utils';

function HighlightText({ text, keyword }) {
  if (!keyword) return text;
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = String(text).split(regex);

  return parts.map((part, idx) =>
    part.toLowerCase() === keyword.toLowerCase() ? (
      <mark key={idx} className="rounded bg-indigo-100 px-0.5 font-semibold text-indigo-900">
        {part}
      </mark>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

function getMatchHint(movie, keyword) {
  const lower = keyword.toLowerCase();
  const matchedCast = movie.cast?.filter((actor) => actor.toLowerCase().includes(lower)) || [];
  if (matchedCast.length > 0) {
    return { type: 'cast', label: `Diễn viên: ${matchedCast.join(', ')}` };
  }
  if (movie.director?.toLowerCase().includes(lower)) {
    return { type: 'director', label: `Đạo diễn: ${movie.director}` };
  }
  if (movie.genres?.length > 0) {
    return { type: 'genre', label: movie.genres.slice(0, 2).join(' • ') };
  }
  return null;
}

export function SearchAutocomplete({
  variant = 'inline',
  inputId,
  placeholder = 'Tìm tên phim, thể loại hoặc diễn viên...',
  className,
  onNavigate,
}) {
  const generatedId = useId();
  const resolvedInputId = inputId || `movie-search-${generatedId}`;
  const listboxId = `${resolvedInputId}-listbox`;

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const navigate = useNavigate();

  const trimmedQuery = query.trim();
  const debouncedQuery = useDebounce(trimmedQuery, 300);
  const { data: suggestions = [], isFetching, isError } = useSearchMovies(debouncedQuery);

  const isWaitingDebounce = trimmedQuery.length >= 2 && trimmedQuery !== debouncedQuery;
  const isDropdownOpen = open && trimmedQuery.length >= 2;
  const isCompact = variant === 'compact';

  const selectMovie = (movie) => {
    setOpen(false);
    setActiveIndex(-1);
    setQuery(movie.title);
    navigate(`/movies/${movie.id}`);
    onNavigate?.();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isDropdownOpen && activeIndex >= 0 && suggestions[activeIndex]) {
      selectMovie(suggestions[activeIndex]);
      return;
    }

    setOpen(false);
    setActiveIndex(-1);
    navigate(trimmedQuery ? `/movies?q=${encodeURIComponent(trimmedQuery)}` : '/movies');
    onNavigate?.();
  };

  const handleKeyDown = (e) => {
    if (!isDropdownOpen) {
      if (e.key === 'ArrowDown' && trimmedQuery.length >= 2) {
        setOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const handleClear = () => {
    setQuery('');
    setOpen(false);
    setActiveIndex(-1);
  };

  return (
    <Popover open={isDropdownOpen} onOpenChange={setOpen} className={className}>
      <form
        onSubmit={handleSubmit}
        role="search"
        className={cn(
          'flex gap-2',
          isCompact ? 'items-center' : 'flex-col sm:flex-row sm:gap-3'
        )}
      >
        <div className="relative flex-1">
          <label htmlFor={resolvedInputId} className="sr-only">
            Tìm kiếm phim hoặc diễn viên
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <Input
            id={resolvedInputId}
            type="text"
            role="combobox"
            autoComplete="off"
            aria-expanded={isDropdownOpen}
            aria-controls={isDropdownOpen ? listboxId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={
              isDropdownOpen && activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(-1);
              setOpen(true);
            }}
            onFocus={() => {
              if (trimmedQuery.length >= 2) setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className={cn(
              'pl-9',
              query ? 'pr-9' : 'pr-3',
              isCompact && 'h-9 bg-slate-50 text-sm'
            )}
          />
          {query && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {!isCompact && (
          <Button type="submit" className="w-full sm:w-auto">
            Tìm phim & lịch chiếu
          </Button>
        )}
      </form>

      <PopoverContent
        open={isDropdownOpen}
        className={cn(isCompact && 'md:left-auto md:w-[340px] lg:w-[380px]')}
      >
        {isWaitingDebounce || isFetching ? (
          <div className="flex items-center gap-2 px-4 py-3 text-sm text-slate-600" role="status">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-600" aria-hidden="true" />
            <span>Đang tìm gợi ý phim và diễn viên...</span>
          </div>
        ) : isError ? (
          <div className="px-4 py-3 text-sm text-rose-700">
            Không thể tải gợi ý tìm kiếm. Vui lòng thử lại.
          </div>
        ) : suggestions.length === 0 ? (
          <div className="px-4 py-4 text-center space-y-2">
            <p className="text-sm text-slate-600">
              Không tìm thấy phim hoặc diễn viên phù hợp với &ldquo;{trimmedQuery}&rdquo;.
            </p>
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={() => {
                setOpen(false);
                navigate('/movies');
                onNavigate?.();
              }}
            >
              Xem toàn bộ phim đang chiếu
            </Button>
          </div>
        ) : (
          <div>
            <ul id={listboxId} role="listbox" aria-label="Gợi ý phim" className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {suggestions.map((movie, index) => {
                const isActive = index === activeIndex;
                const hint = getMatchHint(movie, debouncedQuery);

                return (
                  <li
                    key={movie.id}
                    id={`${listboxId}-option-${index}`}
                    role="option"
                    aria-selected={isActive}
                  >
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => selectMovie(movie)}
                      className={cn(
                        'flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer',
                        isActive ? 'bg-indigo-50' : 'hover:bg-slate-50'
                      )}
                    >
                      <img
                        src={movie.posterUrl}
                        alt=""
                        width={36}
                        height={54}
                        loading="lazy"
                        decoding="async"
                        className="h-12 w-8 shrink-0 rounded object-cover bg-slate-200"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            <HighlightText text={movie.title} keyword={debouncedQuery} />
                          </span>
                          <Badge variant="outline" className="shrink-0 text-[10px] px-1.5 py-0">
                            {movie.ageRating}
                          </Badge>
                        </div>
                        {hint && (
                          <p className="flex items-center gap-1 truncate text-xs text-slate-600">
                            {hint.type === 'cast' ? (
                              <UserCheck className="h-3 w-3 shrink-0 text-indigo-600" aria-hidden="true" />
                            ) : (
                              <Film className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                            )}
                            <span className="truncate">
                              <HighlightText text={hint.label} keyword={debouncedQuery} />
                            </span>
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-indigo-700">
                        {formatCurrencyVND(movie.basePrice)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-slate-100 bg-slate-50 px-3.5 py-2 text-right">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate(`/movies?q=${encodeURIComponent(trimmedQuery)}`);
                  onNavigate?.();
                }}
                className="text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
              >
                Xem tất cả kết quả cho &ldquo;{trimmedQuery}&rdquo; →
              </button>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
