import { z } from 'zod';

const passwordRule = z
  .string()
  .min(8, 'Mật khẩu phải có ít nhất 8 ký tự')
  .regex(/[A-Z]/, 'Mật khẩu phải chứa ít nhất 1 chữ hoa')
  .regex(/[0-9]/, 'Mật khẩu phải chứa ít nhất 1 chữ số');

export const registerSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ'),
  password: passwordRule,
  fullName: z.string().trim().min(2, 'Họ tên phải có ít nhất 2 ký tự').max(150),
  phoneNumber: z
    .string()
    .trim()
    .regex(/(84|0[3|5|7|8|9])+([0-9]{8})\b/, 'Số điện thoại không hợp lệ')
    .optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(1, 'Mã xác thực không hợp lệ'),
});

export const sendVerificationEmailSchema = z.object({
  email: z.string().trim().max(254).pipe(z.email()),
  fullName: z.string().trim().min(2).max(150),
  verifyUrl: z.string().max(2048).pipe(z.url({ protocol: /^https?$/ })),
});

export function buildEmailVerificationUrl(clientUrl, token) {
  const url = new URL(clientUrl);
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/verify-email`;
  url.search = new URLSearchParams({ token }).toString();
  url.hash = '';
  return url.href;
}

export const forgotPasswordSchema = z.object({
  email: z.string().trim().max(254).email('Email không hợp lệ'),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(1, 'Mã đặt lại mật khẩu không hợp lệ'),
  newPassword: passwordRule,
});

export const sendPasswordResetEmailSchema = z.object({
  email: z.string().trim().max(254).pipe(z.email()),
  fullName: z.string().trim().min(2).max(150),
  resetUrl: z.string().max(2048).pipe(z.url({ protocol: /^https?$/ })),
});

export function buildPasswordResetUrl(clientUrl, token) {
  const url = new URL(clientUrl);
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/reset-password`;
  url.search = new URLSearchParams({ token }).toString();
  url.hash = '';
  return url.href;
}

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại'),
  newPassword: passwordRule,
});

export const updateProfileSchema = z
  .object({
    fullName: registerSchema.shape.fullName.optional(),
    phoneNumber: z.union([z.null(), registerSchema.shape.phoneNumber]).optional(),
  })
  .refine((data) => data.fullName !== undefined || data.phoneNumber !== undefined, {
    message: 'Vui lòng cung cấp ít nhất một thông tin cần cập nhật.',
  });

export const authUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string(),
  phoneNumber: z.string().nullable(),
  role: z.enum(['customer', 'staff', 'manager', 'admin']),
  cinemaId: z.string().uuid().nullable(),
  status: z.enum(['active', 'locked']),
  emailVerifiedAt: z.string().datetime().nullable(),
});

export const authSessionSchema = z.object({
  accessToken: z.string().min(1),
  expiresInSeconds: z.number().int().positive(),
  user: authUserSchema,
});
