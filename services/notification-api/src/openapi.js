import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import {
  apiResponseSchema,
  sendCancellationSchema,
  sendPasswordResetEmailSchema,
  sendTicketSchema,
  sendVerificationEmailSchema,
} from '@cinema/shared';
import { z } from 'zod';

export const API_BASE_PATH = '/api/v1';
export const INTERNAL_API_KEY_HEADER = 'X-Internal-Api-Key';

const registry = new OpenAPIRegistry();

registry.registerComponent('securitySchemes', 'InternalApiKey', {
  type: 'apiKey',
  in: 'header',
  name: INTERNAL_API_KEY_HEADER,
});

const serviceSecurity = [{ InternalApiKey: [] }];
const json = (schema) => ({ 'application/json': { schema } });

const ok = (description) => ({
  description,
  content: json(
    z.object({
      success: z.literal(true),
      data: z.object({ messageId: z.string() }),
    })
  ),
});

const err = (description) => ({
  description,
  content: json(
    z.object({
      success: z.literal(false),
      error: apiResponseSchema.shape.error.unwrap().omit({ details: true }),
    })
  ),
});

const commonResponses = {
  400: err('Dữ liệu đầu vào hoặc URL không hợp lệ'),
  401: err('Thiếu hoặc sai X-Internal-Api-Key'),
  403: err('Origin không được phép bởi CORS'),
  413: err('Kích thước yêu cầu vượt quá 64 KiB'),
  429: err('Vượt quá giới hạn tần suất yêu cầu'),
  502: err('Gửi email qua SMTP hoặc Mailtrap API thất bại'),
};

registry.registerPath({
  method: 'post',
  path: '/notifications/send-ticket',
  tags: ['Notifications'],
  summary: 'Gửi email vé điện tử tiếng Việt kèm ảnh mã QR CID',
  security: serviceSecurity,
  request: { body: { required: true, content: json(sendTicketSchema) } },
  responses: {
    ...commonResponses,
    200: ok('Đã gửi email vé điện tử thành công'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/notifications/verify-email',
  tags: ['Notifications'],
  summary: 'Gửi email xác thực tài khoản (hạn 24 giờ)',
  security: serviceSecurity,
  request: { body: { required: true, content: json(sendVerificationEmailSchema) } },
  responses: {
    ...commonResponses,
    200: ok('Đã gửi email xác thực tài khoản thành công'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/notifications/send-cancellation',
  tags: ['Notifications'],
  summary: 'Gửi email xác nhận hủy vé và hoàn tiền VND',
  security: serviceSecurity,
  request: { body: { required: true, content: json(sendCancellationSchema) } },
  responses: {
    ...commonResponses,
    200: ok('Đã gửi email xác nhận hủy vé thành công'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/notifications/reset-password',
  tags: ['Notifications'],
  summary: 'Gửi email đặt lại mật khẩu (hạn 30 phút)',
  security: serviceSecurity,
  request: { body: { required: true, content: json(sendPasswordResetEmailSchema) } },
  responses: {
    ...commonResponses,
    200: ok('Đã gửi email đặt lại mật khẩu thành công'),
  },
});

export const openApiDocument = new OpenApiGeneratorV31(registry.definitions).generateDocument({
  openapi: '3.1.0',
  info: {
    title: 'Cinema Notification API',
    version: '1.0.0',
    description: 'Dịch vụ gửi email vé điện tử QR, xác thực tài khoản, hủy vé/hoàn tiền và đặt lại mật khẩu.',
  },
  servers: [{ url: API_BASE_PATH }],
});
