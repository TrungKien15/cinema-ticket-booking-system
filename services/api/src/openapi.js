import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import {
  apiResponseSchema,
  authSessionSchema,
  authUserSchema,
  adminContextSchema,
  managedCinemaSchema,
  changePasswordSchema,
  loginSchema,
  registerSchema,
  verifyEmailSchema,
} from '@cinema/shared';
import { z } from 'zod';

export const API_BASE_PATH = '/api/v1';

const registry = new OpenAPIRegistry();

registry.registerComponent('securitySchemes', 'BearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
});

registry.registerComponent('securitySchemes', 'RefreshCookie', {
  type: 'apiKey',
  in: 'cookie',
  name: 'refresh_token',
});

const json = (schema) => ({ 'application/json': { schema } });

const ok = (description, dataSchema) => ({
  description,
  content: json(z.object({ success: z.literal(true), data: dataSchema })),
});

const err = (description) => ({
  description,
  content: json(
    z.object({
      success: z.literal(false),
      error: apiResponseSchema.shape.error.unwrap(),
    })
  ),
});

registry.registerPath({
  method: 'post',
  path: '/auth/register',
  tags: ['Auth'],
  summary: 'Đăng ký tài khoản khách hàng mới',
  request: { body: { required: true, content: json(registerSchema) } },
  responses: {
    201: ok(
      'Đăng ký thành công, yêu cầu xác thực email',
      z.object({ user: authUserSchema, verificationRequired: z.boolean() })
    ),
    409: err('Email đã được đăng ký'),
    422: err('Dữ liệu đăng ký không hợp lệ'),
    429: err('Vượt quá giới hạn yêu cầu'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/verify-email',
  tags: ['Auth'],
  summary: 'Xác thực email kích hoạt tài khoản',
  request: { body: { required: true, content: json(verifyEmailSchema) } },
  responses: {
    200: ok('Xác thực thành công', z.object({ verified: z.boolean() })),
    400: err('Token không hợp lệ'),
    410: err('Token đã hết hạn hoặc đã sử dụng'),
    422: err('Dữ liệu đầu vào không hợp lệ'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/login',
  tags: ['Auth'],
  summary: 'Đăng nhập và cấp JWT Access Token + HttpOnly Refresh Cookie',
  request: { body: { required: true, content: json(loginSchema) } },
  responses: {
    200: ok('Đăng nhập thành công', authSessionSchema),
    401: err('Email hoặc mật khẩu không đúng'),
    403: err('Tài khoản bị khóa hoặc chưa xác thực email'),
    422: err('Dữ liệu đầu vào không hợp lệ'),
    429: err('Vượt quá giới hạn yêu cầu'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/refresh',
  tags: ['Auth'],
  summary: 'Xoay vòng Refresh Token và cấp Access Token mới',
  security: [{ RefreshCookie: [] }],
  responses: {
    200: ok('Cấp mới phiên thành công', authSessionSchema),
    401: err('Refresh token không hợp lệ, hết hạn hoặc bị dùng lại'),
    403: err('Origin không hợp lệ (CSRF protection)'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/logout',
  tags: ['Auth'],
  summary: 'Đăng xuất và thu hồi họ Refresh Token hiện tại',
  security: [{ RefreshCookie: [] }],
  responses: {
    200: ok('Đăng xuất thành công', z.object({ loggedOut: z.boolean() })),
    403: err('Origin không hợp lệ (CSRF protection)'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/auth/me',
  tags: ['Auth'],
  summary: 'Lấy thông tin người dùng hiện tại',
  security: [{ BearerAuth: [] }],
  responses: {
    200: ok('Thông tin hồ sơ', z.object({ user: authUserSchema })),
    401: err('Chưa đăng nhập hoặc token không hợp lệ'),
    404: err('Không tìm thấy người dùng'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/change-password',
  tags: ['Auth'],
  summary: 'Đổi mật khẩu và thu hồi toàn bộ Refresh Token của tài khoản',
  security: [{ BearerAuth: [] }],
  request: { body: { required: true, content: json(changePasswordSchema) } },
  responses: {
    200: ok('Đổi mật khẩu thành công', z.object({ passwordChanged: z.boolean() })),
    401: err('Chưa đăng nhập hoặc mật khẩu hiện tại không đúng'),
    422: err('Mật khẩu mới không hợp lệ'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/admin/context',
  tags: ['Administration'],
  summary: 'Lấy tài khoản hiện tại và danh sách rạp trong phạm vi quản trị',
  security: [{ BearerAuth: [] }],
  responses: {
    200: ok('Admin nhận toàn bộ rạp, Manager nhận rạp được phân công', adminContextSchema),
    401: err('Chưa đăng nhập'),
    403: err('Tài khoản bị khóa hoặc thiếu quyền quản trị'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/admin/cinemas/{cinemaId}',
  tags: ['Administration'],
  summary: 'Xem thông tin rạp trong phạm vi quản trị',
  security: [{ BearerAuth: [] }],
  request: { params: z.object({ cinemaId: z.uuid() }) },
  responses: {
    200: ok('Thông tin rạp', managedCinemaSchema),
    401: err('Chưa đăng nhập'),
    403: err('Thiếu quyền quản trị'),
    404: err('Rạp không tồn tại hoặc ngoài phạm vi quản lý'),
  },
});

export const openApiDocument = new OpenApiGeneratorV31(registry.definitions).generateDocument({
  openapi: '3.1.0',
  info: {
    title: 'Cinema Ticket Booking Core API',
    version: '1.0.0',
    description: 'Đặc tả OpenAPI 3.1 tự động sinh từ Zod schemas cho dịch vụ lõi services/api.',
  },
  servers: [{ url: API_BASE_PATH }],
});
