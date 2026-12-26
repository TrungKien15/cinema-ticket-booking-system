import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useOutletContext, useSearchParams } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/DataTable';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatDateVN } from '@/lib/utils';
import {
  CINEMA_ROLES, readAdminUsers, updateAdminUser, updateUserErrorMessage, USER_ROLES, USER_STATUSES, usersFilterSchema,
} from './adminUsersApi';
import { SchedulingDialog } from './ShowtimeForm';

const columns = [
  { key: 'user', label: 'Người dùng', render: (row) => (
    <><p className="font-medium">{row.fullName}</p><p className="break-all text-slate-400">{row.email}</p><p className="text-slate-400">{row.phoneNumber}</p></>
  ) },
  { key: 'role', label: 'Vai trò / Rạp', render: (row) => (
    <><p className="whitespace-nowrap">{USER_ROLES[row.role]}</p><p className="text-slate-400">{row.cinemaName}</p></>
  ) },
  { key: 'status', label: 'Trạng thái', render: (row) => (
    <>
      <Badge className="whitespace-nowrap" variant={row.status === 'active' ? 'success' : 'destructive'}>{USER_STATUSES[row.status]}</Badge>
      {!row.emailVerifiedAt && <p className="mt-1 whitespace-nowrap text-slate-400">Chưa xác thực email</p>}
    </>
  ) },
  { key: 'createdAt', label: 'Ngày tạo', render: (row) => formatDateVN(row.createdAt) },
];

function Filter({ id, label, value, options, onChange }) {
  return (
    <div className="w-full sm:w-48">
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
      <Select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([option, text]) => <option key={option} value={option}>{text}</option>)}
      </Select>
    </div>
  );
}

/** A dialog that saves one change to an account. `getChanges` returns null when a field is missing. */
function UserDialog({ title, user, submitLabel, getChanges = () => ({}), onSave, onClose, children }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const changes = getChanges();
    if (!changes) {
      setError('Vui lòng chọn rạp làm việc.');
      return;
    }
    setPending(true);
    setError('');
    try {
      await onSave(changes);
    } catch (failure) {
      setError(updateUserErrorMessage(failure));
      setPending(false);
    }
  }

  return (
    <SchedulingDialog title={title} onClose={onClose} busy={pending}>
      <form noValidate onSubmit={submit} className="space-y-4">
        <div>
          <p className="font-medium">{user.fullName}</p>
          <p className="break-all text-sm text-slate-400">{user.email}</p>
        </div>
        {children}
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-4">
          <Button variant="outline" onClick={onClose} disabled={pending}>Hủy</Button>
          <Button type="submit" disabled={pending}>{pending ? 'Đang lưu…' : submitLabel}</Button>
        </div>
      </form>
    </SchedulingDialog>
  );
}

function RoleDialog({ user, cinemas, onSave, onClose }) {
  const [role, setRole] = useState(user.role);
  const [cinemaId, setCinemaId] = useState(user.cinemaId ?? '');
  const needsCinema = CINEMA_ROLES.includes(role);
  return (
    <UserDialog title="Phân quyền" user={user} submitLabel="Lưu" onSave={onSave} onClose={onClose}
      getChanges={() => (needsCinema && !cinemaId ? null : { role, cinemaId: needsCinema ? cinemaId : null })}>
      <div className="space-y-1.5">
        <label htmlFor="user-role" className="block text-sm font-medium">Vai trò</label>
        <Select id="user-role" value={role} onChange={(event) => setRole(event.target.value)}>
          {Object.entries(USER_ROLES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
      </div>
      {needsCinema && (
        <div className="space-y-1.5">
          <label htmlFor="user-cinema" className="block text-sm font-medium">Rạp làm việc</label>
          <Select id="user-cinema" value={cinemaId} onChange={(event) => setCinemaId(event.target.value)}>
            <option value="">Chọn rạp</option>
            {cinemas.map((cinema) => <option key={cinema.id} value={cinema.id}>{cinema.name}</option>)}
          </Select>
        </div>
      )}
      {role === 'admin' && user.role !== 'admin' && (
        <p className="text-sm text-amber-300">Quản trị viên có toàn quyền trên hệ thống, gồm cả quản lý tài khoản khác.</p>
      )}
    </UserDialog>
  );
}

export function AdminUsersPage() {
  const { user, cinemas, accessToken } = useOutletContext();
  if (user.role !== 'admin') return <h1 className="text-2xl font-bold">Không có quyền truy cập</h1>;
  return <UsersTable self={user} cinemas={cinemas} accessToken={accessToken} />;
}

function UsersTable({ self, cinemas, accessToken }) {
  const [search, setSearch] = useSearchParams();
  const params = usersFilterSchema.parse(Object.fromEntries(search));
  const { page, role, status, q, cinemaId } = params;
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState('');
  const client = useQueryClient();
  const users = useQuery({
    queryKey: ['admin-users', accessToken, params], retry: false, gcTime: 0, staleTime: 0,
    queryFn: ({ signal }) => readAdminUsers(params, accessToken, signal),
  });

  function filter(changes) {
    const next = new URLSearchParams(search);
    for (const [name, value] of Object.entries({ page: 1, ...changes })) {
      if (value) next.set(name, String(value));
      else next.delete(name);
    }
    setSearch(next);
  }

  const totalPages = users.data?.meta.totalPages;
  useEffect(() => {
    if (totalPages !== undefined && page > Math.max(1, totalPages)) {
      setSearch((previous) => {
        const next = new URLSearchParams(previous);
        next.set('page', String(Math.max(1, totalPages)));
        return next;
      }, { replace: true });
    }
  }, [totalPages, page, setSearch]);

  function open(type, target) {
    setNotice('');
    setDialog({ type, target });
  }

  async function save(changes, message) {
    await updateAdminUser(dialog.target.id, changes, accessToken);
    setDialog(null);
    setNotice(message);
    await client.invalidateQueries({ queryKey: ['admin-users'] });
  }

  const actions = {
    key: 'actions', label: 'Thao tác',
    // The API refuses to let admins lock themselves or change their own role.
    render: (row) => (row.id === self.id ? <span className="text-slate-400">Tài khoản của bạn</span> : (
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" aria-label={`Phân quyền ${row.email}`} onClick={() => open('role', row)}>Phân quyền</Button>
        <Button variant="outline" size="sm" aria-label={`${row.status === 'active' ? 'Khóa' : 'Mở khóa'} ${row.email}`}
          onClick={() => open('status', row)}>{row.status === 'active' ? 'Khóa' : 'Mở khóa'}</Button>
      </div>
    )),
  };

  const target = dialog?.target;
  const locking = target?.status === 'active';
  return (
    <>
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Người dùng</h1>
        <p className="mt-1 text-sm text-slate-400">Phân quyền, gán rạp và khóa tài khoản.</p>
      </div>
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
      <form role="search" aria-label="Lọc người dùng" className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          filter({ q: new FormData(event.currentTarget).get('q').trim() });
        }}>
        <div className="min-w-0 flex-1 basis-64">
          <label htmlFor="users-search" className="mb-1 block text-sm font-medium">Tìm kiếm</label>
          <Input id="users-search" name="q" key={q} defaultValue={q} maxLength={150} placeholder="Tên, email hoặc số điện thoại" />
        </div>
        <Button type="submit" variant="outline">Tìm</Button>
        <div className="flex w-full flex-wrap gap-3">
          <Filter id="users-role" label="Vai trò" value={role} options={[['all', 'Tất cả'], ...Object.entries(USER_ROLES)]}
            onChange={(value) => filter({ role: value })} />
          <Filter id="users-status" label="Trạng thái" value={status} options={[['all', 'Tất cả'], ...Object.entries(USER_STATUSES)]}
            onChange={(value) => filter({ status: value })} />
          <Filter id="users-cinema" label="Rạp" value={cinemaId ?? ''} onChange={(value) => filter({ cinemaId: value })}
            options={[['', 'Tất cả rạp'], ...cinemas.map((cinema) => [cinema.id, cinema.name])]} />
        </div>
      </form>
      <DataTable caption="Người dùng" columns={[...columns, actions]} rows={users.data?.items ?? []}
        meta={users.data?.meta ?? { page, pageSize: 20, total: 0, totalPages: 0 }}
        isLoading={users.isFetching || users.isPending} error={users.isError}
        onRetry={() => users.refetch()} onPageChange={(next) => filter({ page: next })} />
      {dialog?.type === 'role' && (
        <RoleDialog user={target} cinemas={cinemas} onClose={() => setDialog(null)}
          onSave={(changes) => save(changes, `Đã cập nhật quyền của ${target.email}.`)} />
      )}
      {dialog?.type === 'status' && (
        <UserDialog title={locking ? 'Khóa tài khoản' : 'Mở khóa tài khoản'} user={target} submitLabel={locking ? 'Khóa' : 'Mở khóa'}
          onClose={() => setDialog(null)}
          onSave={() => save({ status: locking ? 'locked' : 'active' }, `Đã ${locking ? 'khóa' : 'mở khóa'} ${target.email}.`)}>
          <p className="text-sm text-slate-300">
            {locking ? 'Người dùng sẽ bị đăng xuất khỏi mọi thiết bị và không thể đăng nhập cho đến khi được mở khóa.'
              : 'Người dùng sẽ có thể đăng nhập lại.'}
          </p>
        </UserDialog>
      )}
    </>
  );
}
