import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { createCinema, readAdminCinema } from './adminApi';
import { cinemaFormConfig } from './catalogConfig';
import { CatalogForm } from './CatalogForm';

export function AdminOverview() {
  const { user, cinemas } = useOutletContext();
  const manager = user.role === 'manager';
  return (
    <>
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Tổng quan</h1>
        <p className="mt-2 text-sm text-slate-600">{manager ? 'Phạm vi rạp được phân công cho bạn.' : 'Toàn hệ thống'}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-5"><p className="text-sm text-slate-600">{manager ? 'Rạp được phân công' : 'Tổng số cụm rạp'}</p><p className="mt-2 text-3xl font-bold">{cinemas.length}</p></Card>
        <Card className="p-5"><p className="text-sm text-slate-600">Rạp đang hoạt động</p><p className="mt-2 text-3xl font-bold">{cinemas.filter((cinema) => cinema.isActive).length}</p></Card>
      </div>
      <Card className="space-y-3 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">{manager ? 'Quản lý rạp của bạn' : 'Quản lý cụm rạp'}</h2>
        <p className="text-sm text-slate-600">{manager ? cinemas[0]?.name ?? 'Chưa tìm thấy thông tin rạp được phân công.' : 'Xem thông tin và trạng thái hoạt động của các rạp trong hệ thống.'}</p>
        <Link to="/admin/cinemas" className="inline-block text-sm font-semibold text-indigo-700 underline-offset-4 hover:underline">Xem thông tin rạp →</Link>
      </Card>
    </>
  );
}

export function AdminCinemas() {
  const { user, cinemas, accessToken } = useOutletContext();
  const client = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');
  const admin = user.role === 'admin';

  async function save(values) {
    const cinema = await createCinema(values, accessToken);
    // Add the cinema to the portal context in place: refetching it would replace the page with a loading state.
    client.setQueryData(['admin-context', accessToken], (context) => context && {
      ...context,
      cinemas: [...context.cinemas, cinema].sort((a, b) => a.name.localeCompare(b.name, 'vi')),
    });
    setCreating(false);
    setNotice(`Đã thêm cụm rạp ${cinema.name}.`);
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{admin ? 'Cụm rạp' : 'Rạp của tôi'}</h1>
        {admin && <Button onClick={() => { setNotice(''); setCreating(true); }}>Thêm cụm rạp</Button>}
      </div>
      {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
      {cinemas.length === 0 && <p className="text-slate-600">Chưa có rạp trong phạm vi quản lý.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {cinemas.map((cinema) => (
          <Card key={cinema.id} className="space-y-3 p-5 sm:p-6">
            <Badge variant={cinema.isActive ? 'success' : 'secondary'}>{cinema.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động'}</Badge>
            <h2 className="text-lg font-semibold">{cinema.name}</h2>
            <p className="text-sm leading-6 text-slate-600">{cinema.address}</p>
            <p className="text-sm text-slate-600">{cinema.city}</p>
            <Link to={`/admin/cinemas/${cinema.id}`} className="inline-block text-sm font-semibold text-indigo-700 hover:underline">Xem chi tiết →</Link>
          </Card>
        ))}
      </div>
      {creating && <CatalogForm config={cinemaFormConfig} record={null} cinemas={cinemas} onSave={save} onClose={() => setCreating(false)} />}
    </>
  );
}

export function AdminCinema() {
  const { cinemas, accessToken } = useOutletContext();
  const { cinemaId } = useParams();
  const inScope = cinemas.some((cinema) => cinema.id === cinemaId);
  const result = useQuery({
    queryKey: ['admin-cinema', accessToken, cinemaId],
    queryFn: ({ signal }) => readAdminCinema(cinemaId, accessToken, signal),
    enabled: inScope, retry: false, gcTime: 0,
  });
  if (!inScope || result.error?.status === 404) return <h1 className="text-2xl font-bold">Không tìm thấy rạp</h1>;
  if (result.isPending || result.isFetching) return <p role="status">Đang tải thông tin rạp…</p>;
  if (result.isError) return <div className="space-y-4"><p role="alert">Chưa thể tải thông tin rạp.</p><Button onClick={() => result.refetch()}>Thử lại</Button></div>;
  const cinema = result.data;
  return (
    <>
      <Link to="/admin/cinemas" className="text-sm font-medium text-indigo-700 hover:underline">← Danh sách rạp</Link>
      <h1 className="text-2xl font-bold sm:text-3xl">{cinema.name}</h1>
      <Card className="space-y-4 p-5 sm:p-6">
        <Badge variant={cinema.isActive ? 'success' : 'secondary'}>{cinema.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động'}</Badge>
        <dl className="space-y-4">
          <div><dt className="text-sm text-slate-600">Địa chỉ</dt><dd className="mt-1">{cinema.address}</dd></div>
          <div><dt className="text-sm text-slate-600">Thành phố</dt><dd className="mt-1">{cinema.city}</dd></div>
        </dl>
      </Card>
    </>
  );
}
