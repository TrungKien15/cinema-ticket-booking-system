import { z } from 'zod';

export const VIETNAMESE_PHONE_REGEX = /^(84|0[35789])[0-9]{8}$|^\+84[35789][0-9]{8}$/;

export const checkoutSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Họ tên phải có ít nhất 2 ký tự')
    .max(150, 'Họ tên tối đa 150 ký tự'),
  email: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập email để nhận vé điện tử')
    .email('Email không hợp lệ')
    .max(255, 'Email tối đa 255 ký tự'),
  phoneNumber: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập số điện thoại')
    .regex(VIETNAMESE_PHONE_REGEX, 'Số điện thoại không hợp lệ (VD: 0912345678)')
    .max(20, 'Số điện thoại tối đa 20 ký tự'),
  acceptTerms: z
    .boolean()
    .refine((value) => value === true, {
      message: 'Vui lòng xác nhận thông tin đặt vé chính xác',
    }),
});

export const CHECKOUT_DEFAULT_VALUES = {
  fullName: '',
  email: '',
  phoneNumber: '',
  acceptTerms: true,
};
