import { z } from 'zod';
import { PAYMENT_METHODS } from './payment.js';

export const checkoutComboItemSchema = z.object({
  concessionId: z.uuid('Mã combo không hợp lệ'),
  quantity: z.coerce.number().int().min(1).max(20),
});

export const checkoutBookingSchema = z.object({
  holdToken: z.string().trim().min(1, 'Thiếu mã giữ ghế').max(64),
  customerName: z.string().trim().min(2, 'Họ tên phải có ít nhất 2 ký tự').max(150),
  customerEmail: z.string().trim().email('Email không hợp lệ').max(255),
  customerPhone: z
    .string()
    .trim()
    .regex(
      /^(84|0[3|5|7|8|9])[0-9]{8}$|^\+84[3|5|7|8|9][0-9]{8}$/,
      'Số điện thoại Việt Nam không hợp lệ'
    )
    .max(20),
  combos: z.array(checkoutComboItemSchema).max(20).default([]),
});

export const bookingPaySchema = z.object({
  holdToken: z.string().trim().min(1).max(64).optional(),
  attemptId: z.uuid().optional(),
  method: z.enum(PAYMENT_METHODS),
  outcome: z.enum(['succeeded', 'failed', 'insufficient_funds']).default('succeeded'),
});
