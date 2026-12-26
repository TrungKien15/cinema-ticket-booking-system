import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { schedulingFormSchema } from '@cinema/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useDebounce } from '@/hooks/useDebounce';
import { readSchedulingMovies, readSchedulingRooms, schedulingError } from './showtimeSchedulingApi';

export function SchedulingDialog({ title, onClose, busy, children }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return (
    <dialog ref={dialog} aria-labelledby="showtime-dialog-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto rounded-xl border border-white/[0.08] bg-[#11141C] p-5 text-[#EEF0F5] shadow-xl backdrop:bg-black/70 sm:p-6">
      <h2 id="showtime-dialog-title" className="mb-4 text-xl font-bold">{title}</h2>
      {children}
    </dialog>
  );
}

export function ShowtimeForm({ cinemas, initialCinemaId, accessToken, onSave, onClose }) {
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const query = useDebounce(search.trim());
  const { register, control, setValue, setError: setFieldError, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schedulingFormSchema),
    defaultValues: { cinemaId: initialCinemaId || cinemas[0]?.id || '', movieId: '', roomId: '', startsAtLocal: '', basePriceVnd: 95000 },
  });
  const [cinemaId, movieId, roomId] = useWatch({ control, name: ['cinemaId', 'movieId', 'roomId'] });
  const rooms = useQuery({
    queryKey: ['scheduling-rooms', cinemaId], enabled: Boolean(cinemaId), retry: false, gcTime: 0,
    queryFn: ({ signal }) => readSchedulingRooms(cinemaId, accessToken, signal),
  });
  const movies = useQuery({
    queryKey: ['scheduling-movies', query, page], retry: false, gcTime: 0,
    queryFn: ({ signal }) => readSchedulingMovies({ q: query, page, pageSize: 20 }, accessToken, signal),
  });
  const movie = movies.data?.items.find((item) => item.id === movieId);
  const room = rooms.data?.find((item) => item.id === roomId);
  const loading = movies.isFetching || rooms.isFetching || query !== search.trim();

  async function submit(values) {
    if (loading || movies.isError || rooms.isError || !movie || !room) return;
    setError('');
    const { startsAtLocal, ...data } = values;
    const startsAt = new Date(`${startsAtLocal}:00+07:00`);
    if (startsAt <= new Date()) {
      setFieldError('startsAtLocal', { type: 'past', message: 'Giờ bắt đầu phải ở tương lai.' });
      return;
    }
    try {
      await onSave({ ...data, startsAt: startsAt.toISOString() });
    } catch (failure) { setError(schedulingError(failure)); }
  }

  function field(name) {
    return { id: `showtime-${name}`, ...register(name), 'aria-invalid': Boolean(errors[name]),
      'aria-describedby': errors[name] ? `showtime-${name}-error` : undefined };
  }

  function validation(name) {
    return errors[name] && <p id={`showtime-${name}-error`} className="text-sm text-rose-300">{errors[name].type === 'past' ? errors[name].message : 'Vui lòng kiểm tra giá trị đã nhập.'}</p>;
  }

  return (
    <SchedulingDialog title="Tạo suất chiếu" onClose={onClose} busy={isSubmitting}>
      <form noValidate onSubmit={handleSubmit(submit)} className="space-y-4">
        <p className="text-sm text-slate-400">Suất chiếu được mở bán ngay khi tạo. Giờ kết thúc được tính theo thời lượng phim.</p>
        <fieldset disabled={isSubmitting} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="showtime-cinemaId" className="block text-sm font-medium">Rạp chiếu</label>
            <Select {...field('cinemaId')} onChange={(event) => {
              setValue('cinemaId', event.target.value); setValue('roomId', '');
            }}>
              {cinemas.map((cinema) => <option key={cinema.id} value={cinema.id}>{cinema.name}</option>)}
            </Select>
            {validation('cinemaId')}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="showtime-movie-search" className="block text-sm font-medium">Tìm phim</label>
            <Input id="showtime-movie-search" value={search} maxLength={150} placeholder="Nhập tên phim"
              onChange={(event) => { setSearch(event.target.value); setPage(1); setValue('movieId', ''); }} />
            <label htmlFor="showtime-movieId" className="block text-sm font-medium">Phim</label>
            <Select {...field('movieId')} disabled={movies.isFetching || movies.isError || query !== search.trim()}>
              <option value="">Chọn phim</option>
              {!movies.isError && movies.data?.items.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.durationMinutes} phút</option>)}
            </Select>
            {validation('movieId')}
            {movies.isFetching ? <p role="status" className="text-sm text-slate-400">Đang tải phim…</p>
              : movies.isError ? <p role="alert">Chưa thể tải phim. <Button variant="outline" size="sm" onClick={() => movies.refetch()}>Tải lại phim</Button></p>
                : movies.data?.items.length === 0 && <p className="text-sm text-slate-400">Không tìm thấy phim phù hợp.</p>}
            {movies.data?.meta.totalPages > 1 && (
              <div className="flex items-center justify-between gap-2 text-sm">
                <Button size="sm" variant="outline" disabled={page <= 1 || movies.isFetching} onClick={() => { setPage(page - 1); setValue('movieId', ''); }}>Phim trước</Button>
                <span>Trang phim {page}/{movies.data.meta.totalPages}</span>
                <Button size="sm" variant="outline" disabled={page >= movies.data.meta.totalPages || movies.isFetching} onClick={() => { setPage(page + 1); setValue('movieId', ''); }}>Phim sau</Button>
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="showtime-roomId" className="block text-sm font-medium">Phòng chiếu</label>
            <Select {...field('roomId')} disabled={rooms.isFetching || rooms.isError}>
              <option value="">Chọn phòng</option>
              {!rooms.isError && rooms.data?.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.format}</option>)}
            </Select>
            {validation('roomId')}
            {rooms.isFetching ? <p role="status" className="text-sm text-slate-400">Đang tải phòng…</p>
              : rooms.isError ? <p role="alert">Chưa thể tải phòng. <Button variant="outline" size="sm" onClick={() => rooms.refetch()}>Tải lại phòng</Button></p>
                : rooms.data?.length === 0 && <p className="text-sm text-slate-400">Rạp chưa có phòng đang hoạt động.</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="showtime-startsAtLocal" className="block text-sm font-medium">Giờ bắt đầu (Việt Nam)</label>
              <Input {...field('startsAtLocal')} type="datetime-local" required />
              {validation('startsAtLocal')}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="showtime-basePriceVnd" className="block text-sm font-medium">Giá vé cơ bản (VNĐ)</label>
              <Input {...field('basePriceVnd')} type="number" min={1000} max={10000000} required />
              {validation('basePriceVnd')}
            </div>
          </div>
          <p className="text-sm text-slate-400">Bảng giá vé đang hoạt động được ưu tiên. Giá cơ bản chỉ dùng cho loại ghế chưa có trong bảng giá.</p>
        </fieldset>
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-4">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>Hủy</Button>
          <Button type="submit" disabled={isSubmitting || loading || rooms.isError || movies.isError}>{isSubmitting ? 'Đang tạo…' : 'Tạo và mở bán'}</Button>
        </div>
      </form>
    </SchedulingDialog>
  );
}
