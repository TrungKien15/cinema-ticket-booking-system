import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router';
import { z } from 'zod';
import { adminCatalogMetaSchema, adminCatalogQuerySchema } from '@cinema/shared';
import { apiRequest } from '@/api/client';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { catalogConfig } from './catalogConfig';
import { CatalogForm } from './CatalogForm';
import { readGenres } from './adminApi';

function CatalogFilter({ id, label, value, options, onChange }) {
  return (
    <div className="w-full sm:w-44">
      <label className="mb-1 block text-sm font-medium" htmlFor={id}>{label}</label>
      <Select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {Object.entries(options).map(([option, text]) => <option value={option} key={option}>{text}</option>)}
      </Select>
    </div>
  );
}

export function AdminCatalogPage() {
  const { resource } = useParams();
  const { user } = useOutletContext();
  const config = Object.hasOwn(catalogConfig, resource) ? catalogConfig[resource] : null;
  if (!config || (config.adminOnly && user.role !== 'admin')) return <h1 className="text-2xl font-bold">Không tìm thấy danh mục</h1>;
  return <CatalogTable key={resource} resource={resource} config={config} />;
}

function CatalogTable({ resource, config }) {
  const { user, cinemas, accessToken } = useOutletContext();
  const [search, setSearch] = useSearchParams();
  const parsed = adminCatalogQuerySchema.safeParse(Object.fromEntries(search));
  const params = parsed.success ? parsed.data : adminCatalogQuerySchema.parse({});
  const [editor, setEditor] = useState(null);
  const [notice, setNotice] = useState('');
  const client = useQueryClient();
  const canEdit = user.role === 'admin';
  const key = ['admin-catalog', accessToken, resource];
  const result = useQuery({
    queryKey: [...key, params], retry: false, gcTime: 0,
    queryFn: async ({ signal }) => {
      const payload = await apiRequest(`/admin/${resource}?${new URLSearchParams(params)}`, {
        headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store', signal,
      });
      if (payload?.success !== true) throw new Error('Invalid catalog response');
      return { items: z.array(config.rowSchema).parse(payload.data), meta: adminCatalogMetaSchema.parse(payload.meta) };
    },
  });

  const genres = useQuery({
    queryKey: ['genres'], queryFn: ({ signal }) => readGenres(signal), retry: false,
    enabled: Boolean(config.usesGenres && canEdit),
  });
  // Without the genre list a save would clear the genres of the movie, so the form waits for it.
  const formReady = !config.usesGenres || genres.isSuccess;

  function updateParams(changes) {
    setSearch({ ...Object.fromEntries(search), ...changes, page: String(changes.page ?? 1) });
  }

  function updateCinema(cinemaId) {
    const next = new URLSearchParams(search);
    if (cinemaId) next.set('cinemaId', cinemaId);
    else next.delete('cinemaId');
    next.set('page', '1');
    setSearch(next);
  }

  const totalPages = result.data?.meta.totalPages;
  useEffect(() => {
    if (totalPages !== undefined && params.page > Math.max(1, totalPages)) {
      setSearch((previous) => {
        const next = new URLSearchParams(previous);
        next.set('page', String(Math.max(1, totalPages)));
        return next;
      }, { replace: true });
    }
  }, [totalPages, params.page, setSearch]);

  async function save(values) {
    const payload = await apiRequest(`${config.savePath ?? `/admin/${resource}`}${editor.id ? `/${editor.id}` : ''}`, {
      method: editor.id ? 'PATCH' : 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(config.toPayload?.(values, editor.id ? editor : null) ?? values),
    }).catch((failure) => {
      // The API names the clash after the URL slug derived from the movie title.
      if (failure.code === 'MOVIE_EXISTS') failure.message = 'Đã có phim trùng tên. Vui lòng chọn tên khác.';
      throw failure;
    });
    if (payload?.success !== true) throw new Error('Invalid save response');
    await client.invalidateQueries({ queryKey: key });
    setEditor(null);
    setNotice('Đã lưu thay đổi.');
  }

  const columns = canEdit || resource === 'rooms' ? [...config.columns, {
    key: 'actions', label: 'Thao tác',
    render: (row) => (
      <div className="flex flex-wrap gap-2">
        {canEdit && (
          <Button variant="outline" size="sm" aria-label={`Sửa ${row.title ?? row.name}`}
            onClick={() => { setNotice(''); setEditor(row); }}>Sửa</Button>
        )}
        {resource === 'rooms' && (
          <Link to={`/admin/rooms/${row.id}/seats`} aria-label={`Sơ đồ ghế ${row.name}`}
            className="inline-flex h-8 items-center rounded-md border border-white/12 px-3 text-sm font-medium hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-rose-500">
            Sơ đồ ghế
          </Link>
        )}
      </div>
    ),
  }] : config.columns;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold sm:text-3xl">{config.title}</h1>
        {canEdit && (
          <Button onClick={() => { setNotice(''); setEditor({}); }} disabled={resource === 'rooms' && cinemas.length === 0}>
            Thêm {config.singular}
          </Button>
        )}
      </div>
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
      <form role="search" aria-label={`Lọc ${config.title.toLocaleLowerCase('vi')}`} className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          updateParams({ q: new FormData(event.currentTarget).get('q').trim() });
        }}>
        <div className="min-w-0 flex-1 basis-52">
          <label className="mb-1 block text-sm font-medium" htmlFor="catalog-search">Tìm kiếm</label>
          <Input id="catalog-search" name="q" key={params.q} defaultValue={params.q} maxLength={150} />
        </div>
        <Button type="submit" variant="outline">Tìm</Button>
        <CatalogFilter id="catalog-status" label="Trạng thái" value={params.status}
          options={{ all: 'Tất cả', ...config.statuses }} onChange={(status) => updateParams({ status })} />
        {config.formats && (
          <CatalogFilter id="catalog-format" label="Định dạng" value={params.format}
            options={{ all: 'Tất cả', ...config.formats }} onChange={(format) => updateParams({ format })} />
        )}
        {resource === 'rooms' && user.role === 'admin' && (
          <CatalogFilter id="catalog-cinema" label="Rạp" value={params.cinemaId ?? ''}
            options={{ '': 'Tất cả rạp', ...Object.fromEntries(cinemas.map((cinema) => [cinema.id, cinema.name])) }} onChange={updateCinema} />
        )}
      </form>
      <DataTable caption={config.title} columns={columns} rows={result.data?.items ?? []}
        isLoading={result.isFetching || result.isPending} error={result.isError}
        meta={result.data?.meta ?? { page: params.page, pageSize: params.pageSize, total: 0, totalPages: 0 }}
        onRetry={() => result.refetch()} onPageChange={(page) => updateParams({ page })} />
      {editor && !formReady && (genres.isError
        ? <div className="flex flex-wrap items-center gap-3"><p role="alert" className="text-sm text-rose-300">Chưa thể tải danh sách thể loại.</p><Button variant="outline" size="sm" onClick={() => genres.refetch()}>Tải lại thể loại</Button></div>
        : <p role="status" className="text-sm text-slate-400">Đang tải danh sách thể loại…</p>)}
      {editor && formReady && <CatalogForm config={config} record={editor.id ? editor : null} cinemas={cinemas} genres={genres.data} onSave={save} onClose={() => setEditor(null)} />}
    </>
  );
}
