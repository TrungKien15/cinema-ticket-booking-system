import { useId, useState } from 'react';
import { useNavigate } from 'react-router';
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
      <mark key={idx} className="rounded bg-rose-500/30 px-0.5 font-semibold text-rose-200">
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
  placeholder = 'Tìm phim, thể loại, diễn viên',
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
              'rounded-lg border-white/12 bg-[#0B0D14] pl-9 text-[#EEF0F5] placeholder:text-slate-500 focus-visible:ring-rose-500',
              query ? 'pr-9' : 'pr-3',
              isCompact && 'h-9 text-sm'
            )}
          />
          {query && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {!isCompact && (
          <Button
            type="submit"
            className="w-full rounded-lg bg-rose-600 px-5 font-medium text-white hover:bg-rose-500 sm:w-auto"
          >
            Tìm phim & lịch chiếu
          </Button>
        )}
      </form>

      <PopoverContent
        open={isDropdownOpen}
        className={cn(
          'border-white/12 bg-[#11141C] text-[#EEF0F5] shadow-xl shadow-black/40',
          isCompact && 'md:left-auto md:w-[340px] lg:w-[380px]'
        )}
      >
        {isWaitingDebounce || isFetching ? (
          <div className="flex items-center gap-2 px-4 py-3 text-sm text-slate-300" role="status">
            <Loader2 className="h-4 w-4 animate-spin text-rose-400" aria-hidden="true" />
            <span>Đang tìm gợi ý phim và diễn viên...</span>
          </div>
        ) : isError ? (
          <div className="px-4 py-3 text-sm text-rose-300">
            Không thể tải gợi ý tìm kiếm. Vui lòng thử lại.
          </div>
        ) : suggestions.length === 0 ? (
          <div className="space-y-2 px-4 py-4 text-center">
            <p className="text-sm text-slate-300">
              Không tìm thấy phim hoặc diễn viên phù hợp với &ldquo;{trimmedQuery}&rdquo;.
            </p>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="text-rose-400 hover:text-rose-300"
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
            <ul
              id={listboxId}
              role="listbox"
              aria-label="Gợi ý phim"
              className="max-h-80 divide-y divide-white/10 overflow-y-auto"
            >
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
                        'flex w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left transition-colors',
                        isActive ? 'bg-rose-500/15' : 'hover:bg-white/[0.06]'
                      )}
                    >
                      <img
                        src={movie.posterUrl}
                        alt=""
                        width={36}
                        height={54}
                        loading="lazy"
                        decoding="async"
                        className="h-12 w-8 shrink-0 rounded bg-slate-800 object-cover"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-white">
                            <HighlightText text={movie.title} keyword={debouncedQuery} />
                          </span>
                          <Badge
                            variant="outline"
                            className="shrink-0 border-white/20 bg-white/10 px-1.5 py-0 text-[10px] text-slate-200"
                          >
                            {movie.ageRating}
                          </Badge>
                        </div>
                        {hint && (
                          <p className="flex items-center gap-1 truncate text-xs text-slate-400">
                            {hint.type === 'cast' ? (
                              <UserCheck className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                            ) : (
                              <Film className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                            )}
                            <span className="truncate">
                              <HighlightText text={hint.label} keyword={debouncedQuery} />
                            </span>
                          </p>
                        )}
                      </div>
                      {movie.minPriceVnd && (
                        <span className="shrink-0 font-mono text-xs font-medium text-slate-200 tabular-nums">
                          Từ {formatCurrencyVND(movie.minPriceVnd)}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-white/[0.08] bg-[#0B0D14] px-3.5 py-2 text-right">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate(`/movies?q=${encodeURIComponent(trimmedQuery)}`);
                  onNavigate?.();
                }}
                className="cursor-pointer text-xs font-semibold text-rose-400 hover:text-rose-300 hover:underline"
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
