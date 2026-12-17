import { z } from 'zod';
import { checkoutBookingSchema } from '@cinema/shared';

export const checkoutSchema = z.object({
  fullName: checkoutBookingSchema.shape.customerName,
  email: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập email để nhận vé điện tử')
    .pipe(checkoutBookingSchema.shape.customerEmail),
  phoneNumber: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập số điện thoại')
    .superRefine((val, ctx) => {
      const result = checkoutBookingSchema.shape.customerPhone.safeParse(val);
      if (!result.success) {
        ctx.addIssue({
          code: 'custom',
          message: 'Số điện thoại không hợp lệ (VD: 0912345678)',
        });
      }
    }),
  acceptTerms: z.boolean().refine((value) => value === true, {
    message: 'Vui lòng xác nhận thông tin đặt vé chính xác',
  }),
});

export const CHECKOUT_DEFAULT_VALUES = {
  fullName: '',
  email: '',
  phoneNumber: '',
  acceptTerms: true,
};
