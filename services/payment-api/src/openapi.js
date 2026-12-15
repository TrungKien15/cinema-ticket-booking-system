import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import {
  apiResponseSchema,
  createPaymentAttemptSchema,
  createPaymentIntentSchema,
  createPaymentRefundSchema,
  paymentAttemptParamsSchema,
  paymentAttemptSchema,
  paymentIntentSchema,
  paymentRefundParamsSchema,
  paymentRefundSchema,
  PAYMENT_SERVICE_TOKEN,
} from '@cinema/shared';
import { z } from 'zod';

export const API_BASE_PATH = '/api/v1';
export const CREATE_INTENT_PATH = '/payments/create-intent';
export const PAYMENT_ATTEMPTS_PATH = '/payments/:transactionCode/attempts';
export const PAYMENT_REFUNDS_PATH = '/payments/:transactionCode/refunds';
export const INTERNAL_API_KEY_HEADER = 'X-Internal-Api-Key';

const registry = new OpenAPIRegistry();
registry.registerComponent('securitySchemes', 'InternalApiKey', {
  type: 'apiKey',
  in: 'header',
  name: INTERNAL_API_KEY_HEADER,
});
registry.registerComponent('securitySchemes', 'CoreServiceToken', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
});

const serviceSecurity = [{ InternalApiKey: [], CoreServiceToken: [] }];

const json = (schema) => ({ 'application/json': { schema } });
const success = (schema, description) => ({
  description,
  content: json(z.object({ success: z.literal(true), data: schema })),
});
const error = (description) => ({
  description,
  content: json(z.object({
    success: z.literal(false),
    error: apiResponseSchema.shape.error.unwrap().omit({ details: true }),
  })),
});

const commonErrorResponses = {
  400: error('Malformed JSON'),
  401: error('Missing or invalid internal API key or Core service token'),
  403: error('Origin not allowed or service scope is insufficient'),
  413: error('Request body exceeds 16 KiB'),
  415: error('Unsupported body encoding'),
  422: error('Request data does not match the contract'),
  429: error('Request rate limit exceeded'),
  500: error('Internal server error'),
  503: error('Core service-token verification key is not configured'),
};

registry.registerPath({
  method: 'post',
  path: CREATE_INTENT_PATH,
  summary: 'Create a 15-minute payment intent for a Core booking',
  description: `Required service scope: ${PAYMENT_SERVICE_TOKEN.CREATE_INTENT}`,
  security: serviceSecurity,
  request: { body: { required: true, content: json(createPaymentIntentSchema) } },
  responses: {
    ...commonErrorResponses,
    200: success(paymentIntentSchema, 'Existing intent with the same amount and an active deadline'),
    201: success(paymentIntentSchema, 'New intent'),
    409: error('Booking already has an expired, closed or different intent'),
  },
});

registry.registerPath({
  method: 'post',
  path: PAYMENT_ATTEMPTS_PATH.replace(':transactionCode', '{transactionCode}'),
  summary: 'Simulate one payment attempt for an existing intent',
  description: `Required service scope: ${PAYMENT_SERVICE_TOKEN.CREATE_ATTEMPT}`,
  security: serviceSecurity,
  request: {
    params: paymentAttemptParamsSchema,
    body: { required: true, content: json(createPaymentAttemptSchema) },
  },
  responses: {
    ...commonErrorResponses,
    200: success(paymentAttemptSchema, 'Previously recorded attempt'),
    201: success(paymentAttemptSchema, 'New attempt recorded, including a simulated decline'),
    404: error('Payment intent not found'),
    409: error('Payment intent expired, closed, or attempt ID reused with different data'),
  },
});

registry.registerPath({
  method: 'post',
  path: PAYMENT_REFUNDS_PATH.replace(':transactionCode', '{transactionCode}'),
  summary: 'Refund a succeeded payment transaction idempotently',
  description: `Required service scope: ${PAYMENT_SERVICE_TOKEN.CREATE_REFUND}`,
  security: serviceSecurity,
  request: {
    params: paymentRefundParamsSchema,
    body: { required: true, content: json(createPaymentRefundSchema) },
  },
  responses: {
    ...commonErrorResponses,
    200: success(paymentRefundSchema, 'Previously recorded refund for the same refundRequestId'),
    201: success(paymentRefundSchema, 'Refund processed and recorded'),
    404: error('Payment intent not found'),
    409: error('Payment not refundable, already refunded, refund amount exceeds payment, or refundRequestId conflict'),
  },
});

export const openApiDocument = new OpenApiGeneratorV31(registry.definitions).generateDocument({
  openapi: '3.1.0',
  info: { title: 'Cinema Payment API', version: '1.0.0' },
  servers: [{ url: API_BASE_PATH }, { url: '/' }],
});
