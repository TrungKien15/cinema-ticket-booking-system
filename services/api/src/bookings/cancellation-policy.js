const MS_PER_HOUR = 60 * 60 * 1000;

export function evaluateCancellationPolicy({
  bookingStatus,
  showtimeStatus,
  showtimeStartsAt,
  totalAmountVnd,
  now = new Date(),
}) {
  if (bookingStatus === 'cancelled') {
    return {
      eligible: false,
      code: 'BOOKING_ALREADY_CANCELLED',
      message: 'Đơn đặt vé đã được hủy trước đó',
    };
  }

  if (bookingStatus === 'checked_in') {
    return {
      eligible: false,
      code: 'BOOKING_ALREADY_CHECKED_IN',
      message: 'Vé đã soát vào rạp nên không thể hủy',
    };
  }

  if (bookingStatus !== 'confirmed') {
    return {
      eligible: false,
      code: 'BOOKING_NOT_CANCELLABLE',
      message: 'Chỉ có thể hủy đơn đặt vé đã thanh toán thành công',
    };
  }

  if (showtimeStatus === 'cancelled') {
    return {
      eligible: true,
      refundPercentage: 100,
      refundAmountVnd: totalAmountVnd,
      policyApplied: 'SHOWTIME_CANCELLED_FULL_REFUND',
    };
  }

  if (showtimeStatus !== 'on_sale') {
    return {
      eligible: false,
      code: 'SHOWTIME_NOT_CANCELLABLE',
      message: 'Suất chiếu đã bắt đầu hoặc kết thúc nên không thể hủy vé',
    };
  }

  const hoursUntilShowtime = (new Date(showtimeStartsAt).getTime() - now.getTime()) / MS_PER_HOUR;

  if (hoursUntilShowtime >= 24) {
    return {
      eligible: true,
      refundPercentage: 100,
      refundAmountVnd: totalAmountVnd,
      policyApplied: 'BEFORE_24H_FULL_REFUND',
    };
  }

  if (hoursUntilShowtime >= 2) {
    return {
      eligible: true,
      refundPercentage: 50,
      refundAmountVnd: Math.max(1, Math.round(totalAmountVnd / 2)),
      policyApplied: 'BEFORE_2H_PARTIAL_REFUND',
    };
  }

  return {
    eligible: false,
    code: 'CANCELLATION_WINDOW_CLOSED',
    message: 'Chỉ có thể hủy vé trước giờ chiếu tối thiểu 2 giờ',
  };
}
