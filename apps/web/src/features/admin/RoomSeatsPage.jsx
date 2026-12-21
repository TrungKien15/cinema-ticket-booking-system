import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { Ban } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { readRoomSeats, saveRoomSeats } from './adminApi';
import { seatTypes } from './catalogConfig';

const TOOLS = [
  { value: 'standard', label: seatTypes.standard },
  { value: 'vip', label: seatTypes.vip },
  { value: 'couple', label: seatTypes.couple },
  { value: 'inactive', label: 'Ngừng sử dụng' },
];

const SEAT_STYLES = {
  standard: 'border-white/15 bg-[#1A1E28] text-slate-200',
  vip: 'border-amber-400/60 bg-amber-400/15 text-amber-200',
  couple: 'border-pink-400/60 bg-pink-500/15 text-pink-200',
};

function applyTool(seat, tool) {
  return tool === 'inactive'
    ? { ...seat, isActive: false }
    : { ...seat, seatType: tool, isActive: true };
}

function describeSeat(seat) {
  return `Ghế ${seat.seatCode}, ${seat.isActive ? seatTypes[seat.seatType] : 'ngừng sử dụng'}`;
}

export function RoomSeatsPage() {
  const { user, cinemas, accessToken } = useOutletContext();
  const { roomId } = useParams();
  const client = useQueryClient();
  const key = ['admin-room-seats', accessToken, roomId];
  const result = useQuery({
    queryKey: key, retry: false, gcTime: 0,
    queryFn: ({ signal }) => readRoomSeats(roomId, signal),
  });
  // Edits are kept as overrides on top of the server layout until they are saved.
  const [edits, setEdits] = useState({});
  const [tool, setTool] = useState('vip');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const canEdit = user.role === 'admin';

  const seats = useMemo(
    () => (result.data?.seats ?? []).map((seat) => edits[seat.seatCode] ?? seat),
    [result.data, edits]
  );
  const rows = useMemo(() => {
    const grouped = new Map();
    for (const seat of seats) grouped.set(seat.rowLabel, [...(grouped.get(seat.rowLabel) ?? []), seat]);
    return [...grouped].map(([label, rowSeats]) => [label, rowSeats.sort((a, b) => a.seatNumber - b.seatNumber)]);
  }, [seats]);
  const changed = useMemo(() => (result.data?.seats ?? []).flatMap((seat) => {
    const edit = edits[seat.seatCode];
    return edit && (edit.seatType !== seat.seatType || edit.isActive !== seat.isActive)
      ? [{ seatCode: seat.seatCode, seatType: edit.seatType, isActive: edit.isActive }]
      : [];
  }), [result.data, edits]);

  const changedCodes = new Set(changed.map((seat) => seat.seatCode));
  const room = result.data?.room;
  const cinema = room && cinemas.find((item) => item.id === room.cinemaId);

  if (result.error?.status === 404 || (room && !cinema)) return <h1 className="text-2xl font-bold">Không tìm thấy phòng chiếu</h1>;
  if (result.isPending) return <p role="status">Đang tải sơ đồ ghế…</p>;
  if (result.isError) {
    return <div className="space-y-4"><p role="alert">Chưa thể tải sơ đồ ghế.</p><Button onClick={() => result.refetch()}>Thử lại</Button></div>;
  }

  function paint(targets) {
    setMessage(null);
    setEdits((previous) => {
      const next = { ...previous };
      for (const seat of targets) next[seat.seatCode] = applyTool(seat, tool);
      return next;
    });
  }

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const data = await saveRoomSeats(roomId, changed, accessToken);
      client.setQueryData(key, data);
      setEdits({});
      setMessage({ tone: 'success', text: `Đã lưu ${changed.length} ghế.` });
    } catch {
      setMessage({ tone: 'error', text: 'Chưa thể lưu sơ đồ ghế. Vui lòng thử lại.' });
    } finally {
      setSaving(false);
    }
  }

  const counts = seats.reduce((total, seat) => {
    const type = seat.isActive ? seat.seatType : 'inactive';
    return { ...total, [type]: (total[type] ?? 0) + 1 };
  }, {});

  return (
    <>
      <Link to="/admin/catalog/rooms" className="text-sm font-medium text-rose-400 hover:underline">← Danh sách phòng chiếu</Link>
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Sơ đồ ghế · {room.name}</h1>
        <p className="mt-2 text-sm text-slate-400">
          {cinema.name} · {room.format} · {room.totalRows} hàng × {room.totalCols} ghế
        </p>
      </div>

      {canEdit ? (
        <Card className="space-y-3 p-4 sm:p-5">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Công cụ: chọn loại rồi bấm vào ghế, hoặc bấm tên hàng để áp dụng cho cả hàng</legend>
            <div className="flex flex-wrap gap-2">
              {TOOLS.map((option) => (
                <label key={option.value} className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-rose-500',
                  tool === option.value ? 'border-rose-500 bg-rose-500/10 text-rose-400' : 'border-white/12 hover:bg-white/[0.05]'
                )}>
                  <input type="radio" name="seat-tool" value={option.value} checked={tool === option.value}
                    onChange={() => setTool(option.value)} className="sr-only" />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>
        </Card>
      ) : (
        <p className="text-sm text-slate-400">Chỉ quản trị viên được chỉnh sửa sơ đồ ghế. Bạn đang xem ở chế độ chỉ đọc.</p>
      )}

      <Card className="space-y-5 p-4 sm:p-6">
        <div className="mx-auto w-full max-w-md">
          <div className="h-1.5 rounded-full bg-gradient-to-r from-transparent via-white/40 to-transparent" />
          <p className="mt-1 text-center text-xs uppercase tracking-widest text-slate-400">Màn hình</p>
        </div>
        <div className="overflow-x-auto pb-2">
          <div role="grid" aria-label={`Sơ đồ ghế ${room.name}`} className="mx-auto w-max space-y-1.5">
            {rows.map(([label, rowSeats]) => (
              <div role="row" key={label} className="flex items-center gap-1.5">
                <div role="rowheader" className="w-8 shrink-0">
                  {canEdit ? (
                    <button type="button" onClick={() => paint(rowSeats)} aria-label={`Áp dụng cho cả hàng ${label}`}
                      className="h-8 w-8 cursor-pointer rounded-md text-sm font-semibold text-slate-400 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-rose-500">
                      {label}
                    </button>
                  ) : <span className="block text-center text-sm font-semibold text-slate-400">{label}</span>}
                </div>
                {rowSeats.map((seat) => (
                  <div role="gridcell" key={seat.seatCode}>
                    <button type="button" disabled={!canEdit} onClick={() => paint([seat])}
                      aria-label={describeSeat(seat)} title={describeSeat(seat)}
                      data-seat-type={seat.seatType} data-active={seat.isActive}
                      className={cn(
                        'grid h-8 w-8 place-items-center rounded-md border text-[11px] font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-rose-500 enabled:cursor-pointer enabled:hover:brightness-95',
                        seat.isActive ? SEAT_STYLES[seat.seatType] : 'border-dashed border-white/15 bg-white/[0.02] text-slate-500',
                        changedCodes.has(seat.seatCode) && 'ring-2 ring-rose-500 ring-offset-1 ring-offset-[#11141C]'
                      )}>
                      {seat.isActive ? seat.seatNumber : <Ban className="h-3.5 w-3.5" aria-hidden="true" />}
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
        <ul aria-label="Thống kê ghế" className="flex flex-wrap gap-x-5 gap-y-2 border-t border-white/[0.08] pt-4 text-sm">
          {TOOLS.map((option) => (
            <li key={option.value} className="flex items-center gap-2">
              <span aria-hidden="true" className={cn('h-4 w-4 rounded border',
                option.value === 'inactive' ? 'border-dashed border-white/15 bg-white/[0.02]' : SEAT_STYLES[option.value])} />
              {option.label}: <span className="font-semibold tabular-nums">{counts[option.value] ?? 0}</span>
            </li>
          ))}
        </ul>
      </Card>

      {canEdit && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {message && (
            <p role={message.tone === 'error' ? 'alert' : 'status'}
              className={cn('mr-auto text-sm', message.tone === 'error' ? 'text-rose-300' : 'text-emerald-300')}>
              {message.text}
            </p>
          )}
          {changed.length > 0 && <p className="text-sm text-slate-400">{changed.length} ghế chưa lưu</p>}
          <Button variant="outline" onClick={() => { setEdits({}); setMessage(null); }} disabled={saving || changed.length === 0}>Hoàn tác</Button>
          <Button onClick={save} disabled={saving || changed.length === 0}>{saving ? 'Đang lưu…' : 'Lưu sơ đồ ghế'}</Button>
        </div>
      )}
    </>
  );
}
