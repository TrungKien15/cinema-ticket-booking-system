import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Clock, MapPin, Ticket } from 'lucide-react';
import { useShowtime, useShowtimeSeats } from '@/api/showtimeApi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { formatCurrencyVND, formatDateVN, formatTimeVN } from '@/lib/utils';
import { SeatMap } from './seat-selection/SeatMap';

export function BookingPage() {
  const { showtimeId } = useParams();
  const [selectedSeatIds, setSelectedSeatIds] = useState([]);

  const { data: showtime, isLoading: showtimeLoading } = useShowtime(showtimeId);
  const { data: seatsData, isLoading: seatsLoading } = useShowtimeSeats(showtimeId);

  const seats = useMemo(() => seatsData?.seats ?? [], [seatsData]);

  const handleToggleSeat = (seat) => {
    setSelectedSeatIds((prev) =>
      prev.includes(seat.id) ? prev.filter((id) => id !== seat.id) : [...prev, seat.id]
    );
  };

  const selectedSeats = useMemo(
    () => seats.filter((s) => selectedSeatIds.includes(s.id)),
    [seats, selectedSeatIds]
  );

  const seatTotal = useMemo(
    () => selectedSeats.reduce((sum, s) => sum + s.priceVnd, 0),
    [selectedSeats]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={showtime?.movieId ? `/movies/${showtime.movieId}` : '/movies'}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Chọn suất chiếu khác</span>
        </Link>
        {showtime && <Badge variant="outline">{showtime.format}</Badge>}
      </div>

      {/* Showtime info banner */}
      {showtime && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                {showtime.movieTitle}
              </h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 sm:text-sm">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  {showtime.cinemaName} • {showtime.roomName}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  {formatDateVN(showtime.startsAt)}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                  <Clock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  {formatTimeVN(showtime.startsAt)}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Main content: SeatMap + Sticky Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <SeatMap
          seats={seats}
          selectedSeatIds={selectedSeatIds}
          onToggleSeat={handleToggleSeat}
          roomName={seatsData?.roomName || showtime?.roomName}
          isLoading={showtimeLoading || seatsLoading}
        />

        <div className="lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Ticket className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <span>Tóm tắt chọn ghế</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-600">Ghế đã chọn</span>
                <span className="text-right font-semibold text-slate-900">
                  {selectedSeats.length > 0
                    ? selectedSeats.map((s) => s.seatCode).join(', ')
                    : 'Chưa chọn ghế'}
                </span>
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-700">Tạm tính</span>
                <span className="text-lg font-bold text-indigo-700">
                  {formatCurrencyVND(seatTotal)}
                </span>
              </div>
            </CardContent>
            <CardFooter>
              <Button className="w-full" disabled={selectedSeats.length === 0}>
                Tiếp tục chọn bắp nước
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
}
