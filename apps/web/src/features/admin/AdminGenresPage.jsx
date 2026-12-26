import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useOutletContext } from 'react-router';
import { adminGenreCreateSchema } from '@cinema/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { createGenre, readGenres } from './adminApi';

function GenreForm({ onSave }) {
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(adminGenreCreateSchema), defaultValues: { name: '' },
  });

  async function submit(values) {
    try {
      await onSave(values);
      reset();
    } catch (failure) {
      setError('name', { message: [409, 422].includes(failure.status) ? failure.message : 'Chưa thể lưu thể loại. Vui lòng thử lại.' });
    }
  }

  return (
    <form noValidate aria-label="Thêm thể loại" onSubmit={handleSubmit(submit)} className="space-y-1.5">
      <label htmlFor="genre-name" className="block text-sm font-medium">Tên thể loại</label>
      <div className="flex flex-wrap gap-3">
        <Input id="genre-name" maxLength={100} autoComplete="off" className="min-w-0 flex-1 basis-52" aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'genre-name-error' : undefined} {...register('name')} />
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Đang lưu…' : 'Thêm thể loại'}</Button>
      </div>
      {errors.name && <p id="genre-name-error" role="alert" className="text-sm text-rose-300">{errors.name.message}</p>}
    </form>
  );
}

export function AdminGenresPage() {
  const { user, accessToken } = useOutletContext();
  const client = useQueryClient();
  const [notice, setNotice] = useState('');
  const admin = user.role === 'admin';
  const genres = useQuery({
    queryKey: ['genres'], queryFn: ({ signal }) => readGenres(signal), retry: false, enabled: admin,
  });
  if (!admin) return <h1 className="text-2xl font-bold">Không có quyền truy cập</h1>;

  async function save(values) {
    setNotice('');
    const genre = await createGenre(values, accessToken);
    setNotice(`Đã thêm thể loại ${genre.name}.`);
    // The movie form reads the same list.
    await client.invalidateQueries({ queryKey: ['genres'] });
  }

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Thể loại</h1>
        <p className="mt-1 text-sm text-slate-400">Thể loại dùng để gán cho phim trong mục Phim.</p>
      </div>
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
      <Card className="p-5 sm:p-6"><GenreForm onSave={save} /></Card>
      <section aria-labelledby="genre-list-title" className="space-y-3">
        <h2 id="genre-list-title" className="text-lg font-semibold">Thể loại hiện có{genres.isSuccess && ` (${genres.data.length})`}</h2>
        {genres.isPending ? <p role="status" className="text-sm text-slate-400">Đang tải danh sách thể loại…</p>
          : genres.isError ? (
            <div className="space-y-3">
              <p role="alert" className="text-sm text-rose-300">Chưa thể tải danh sách thể loại.</p>
              <Button variant="outline" onClick={() => genres.refetch()}>Thử lại</Button>
            </div>
          ) : genres.data.length === 0 ? <p className="text-sm text-slate-400">Chưa có thể loại nào.</p> : (
            <ul className="flex flex-wrap gap-2">
              {genres.data.map((genre) => (
                <li key={genre.id} className="max-w-full break-words rounded-lg border border-white/12 bg-[#11141C] px-3 py-2 text-sm">{genre.name}</li>
              ))}
            </ul>
          )}
      </section>
    </>
  );
}
