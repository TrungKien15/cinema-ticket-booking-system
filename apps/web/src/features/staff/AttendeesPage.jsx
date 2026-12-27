import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useOutletContext, useParams } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { SHOWTIME_STATUSES } from '@/lib/showtimeStatus';
import { formatDateTimeVN, formatTimeVN, getDateKeyVN } from '@/lib/utils';
import { readAttendees } from './staffApi';

const REFRESH_MS = 30_000;
const STATUSES = { confirmed: 'Chưa soát', checked_in: 'Đã soát' };

function Count({ label, value }) {
  return (
    <Card className="p-4 sm:p-5">
      <dt className="text-sm text-slate-400">{label}</dt>
      <dd className="mt-1 text-2xl font-bold tabular-nums">{value}</dd>
    </Card>
  );
}

function matches(attendee, text) {
  const term = text.trim().toLocaleLowerCase('vi');
  return !term || [attendee.bookingCode, attendee.customerName, ...attendee.seats]
    .some((value) => value.toLocaleLowerCase('vi').includes(term));
}

export function AttendeesPage() {
  const { showtimeId } = useParams();
  const { user, accessToken } = useOutletContext();
  const [text, setText] = useState('');
  const [status, setStatus] = useState('all');
  const attendees = useQuery({
    queryKey: ['staff-attendees', user.id, showtimeId],
    queryFn: ({ signal }) => readAttendees(showtimeId, accessToken, signal),
    // Guests are checked in at the door while this list is open.
    refetchInterval: REFRESH_MS,
    retry: false, gcTime: 0, staleTime: 0,
  });

  if (attendees.isPending) return <p role="status" className="text-slate-400">Đang tải danh sách khán giả…</p>;
  if (!attendees.data) {
    const missing = attendees.error?.status === 404;
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">{missing ? 'Không tìm thấy suất chiếu' : 'Chưa thể tải danh sách khán giả'}</h1>
        <p role="alert" className="text-sm text-slate-400">
          {missing ? 'Suất chiếu không tồn tại hoặc không thuộc rạp của bạn.' : 'Vui lòng kiểm tra kết nối và thử lại.'}
        </p>
        {!missing && <Button onClick={() => attendees.refetch()}>Thử lại</Button>}
        <Link to="/staff/showtimes" className="block text-sm font-medium text-rose-400 hover:underline">← Danh sách suất chiếu</Link>
      </div>
    );
  }

  const { showtime, summary, attendees: all } = attendees.data;
  const rows = all.filter((attendee) => (status === 'all' || attendee.status === status) && matches(attendee, text));

  return (
    <>
      <Link to={`/staff/showtimes?date=${getDateKeyVN(showtime.startsAt)}`} className="inline-block text-sm font-medium text-rose-400 hover:underline">← Danh sách suất chiếu</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{showtime.movieTitle}</h1>
          <p className="mt-1 text-sm text-slate-400">
            {[formatDateTimeVN(showtime.startsAt), showtime.roomName, showtime.format, SHOWTIME_STATUSES[showtime.status]].join(' · ')}
          </p>
        </div>
        <Button variant="outline" disabled={attendees.isFetching} onClick={() => attendees.refetch()}>
          {attendees.isFetching ? 'Đang tải…' : 'Tải lại'}
        </Button>
      </div>
      {attendees.isError && <p role="alert" className="text-sm text-rose-300">Chưa thể cập nhật. Danh sách bên dưới có thể đã cũ.</p>}
      <dl aria-label="Tổng hợp vé" className="grid grid-cols-3 gap-3 sm:gap-4">
        <Count label="Vé đã bán" value={summary.ticketsSold} />
        <Count label="Đã soát" value={summary.checkedIn} />
        <Count label="Chưa soát" value={summary.ticketsSold - summary.checkedIn} />
      </dl>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <label htmlFor="attendees-search" className="mb-1 block text-sm font-medium">Tìm kiếm</label>
          <Input id="attendees-search" type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder="Tên khách, mã đặt chỗ hoặc ghế" />
        </div>
        <div className="w-full sm:w-44">
          <label htmlFor="attendees-status" className="mb-1 block text-sm font-medium">Trạng thái</label>
          <Select id="attendees-status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">Tất cả</option>
            {Object.entries(STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </div>
      </div>
      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11141C]">
        <Table aria-label="Khán giả">
          <TableHeader>
            <TableRow><TableHead>Khán giả</TableHead><TableHead>Ghế</TableHead><TableHead>Trạng thái</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow><TableCell colSpan={3}>
                <p className="py-8 text-center">{all.length === 0 ? 'Suất chiếu chưa có khán giả.' : 'Không có khán giả phù hợp.'}</p>
              </TableCell></TableRow>
            ) : rows.map((attendee) => (
              <TableRow key={attendee.bookingCode}>
                <TableCell><p className="font-medium">{attendee.customerName}</p><p className="font-mono text-slate-400">{attendee.bookingCode}</p></TableCell>
                <TableCell><span className="font-semibold">{attendee.seats.join(', ') || '—'}</span></TableCell>
                <TableCell>
                  <Badge className="whitespace-nowrap" variant={attendee.status === 'checked_in' ? 'success' : 'secondary'}>{STATUSES[attendee.status]}</Badge>
                  {attendee.checkedInAt && <p className="mt-1 whitespace-nowrap text-slate-400">lúc {formatTimeVN(attendee.checkedInAt)}</p>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
