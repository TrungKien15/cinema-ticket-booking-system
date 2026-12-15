import { PAYMENT_METHODS } from '@cinema/shared';

export const PAYMENT_METHOD_OPTIONS = [
  {
    id: 'e_wallet',
    label: 'Ví điện tử (MoMo / ZaloPay / VNPay)',
    description: 'Quét mã nhanh trên ứng dụng ví điện tử, xác nhận tức thì.',
  },
  {
    id: 'bank_transfer',
    label: 'Chuyển khoản ngân hàng (VietQR)',
    description: 'Chuyển khoản 24/7 qua mã QR ngân hàng nội địa.',
  },
  {
    id: 'card',
    label: 'Thẻ thanh toán (ATM / Visa / Mastercard)',
    description: 'Thanh toán bằng thẻ nội địa hoặc thẻ quốc tế.',
  },
].filter((item) => PAYMENT_METHODS.includes(item.id));

export const SIMULATION_OUTCOME_OPTIONS = [
  {
    id: 'succeeded',
    label: 'Thanh toán thành công',
    description: 'Mô phỏng giao dịch được cổng thanh toán phê duyệt.',
  },
  {
    id: 'failed',
    label: 'Giao dịch bị từ chối',
    description: 'Mô phỏng ngân hàng hoặc cổng thanh toán từ chối giao dịch.',
  },
  {
    id: 'insufficient_funds',
    label: 'Số dư không đủ',
    description: 'Mô phỏng tài khoản/thẻ không đủ số dư để thanh toán.',
  },
];

export function getPaymentFailureMessage(outcome) {
  if (outcome === 'insufficient_funds') {
    return 'Tài khoản hoặc thẻ của bạn không đủ số dư để hoàn tất giao dịch. Vui lòng đổi phương thức thanh toán hoặc thử lại.';
  }
  return 'Giao dịch bị cổng thanh toán từ chối. Vui lòng kiểm tra lại phương thức thanh toán và thử lại.';
}

export function getConfirmationStorageKey(bookingCode) {
  return `booking_confirmation_${bookingCode}`;
}
