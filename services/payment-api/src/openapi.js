import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { apiResponseSchema, createPaymentIntentSchema, paymentIntentSchema } from '@cinema/shared';
import { z } from 'zod';

export const API_BASE_PATH = '/api/v1';
export const CREATE_INTENT_PATH = '/payments/create-intent';
export const INTERNAL_API_KEY_HEADER = 'X-Internal-Api-Key';

const registry = new OpenAPIRegistry();
registry.registerComponent('securitySchemes', 'InternalApiKey', {
  type: 'apiKey',
  in: 'header',
  name: INTERNAL_API_KEY_HEADER,
});

const json = (schema) => ({ 'application/json': { schema } });
const success = (description) => ({
  description,
  content: json(z.object({ success: z.literal(true), data: paymentIntentSchema })),
});
const error = (description) => ({
  description,
  content: json(z.object({
    success: z.literal(false),
    error: apiResponseSchema.shape.error.unwrap().omit({ details: true }),
  })),
});

registry.registerPath({
  method: 'post',
  path: CREATE_INTENT_PATH,
  summary: 'Create a 15-minute payment intent for a Core booking',
  security: [{ InternalApiKey: [] }],
  request: { body: { required: true, content: json(createPaymentIntentSchema) } },
  responses: {
    200: success('Existing intent with the same amount and an active deadline'),
    201: success('New intent'),
    400: error('Malformed JSON'),
    401: error('Missing or invalid internal API key'),
    403: error('Origin not allowed'),
    409: error('Booking already has an expired, closed or different intent'),
    413: error('Request body exceeds 16 KiB'),
    415: error('Unsupported body encoding'),
    422: error('Request data does not match the contract'),
    429: error('Request rate limit exceeded'),
    500: error('Internal server error'),
  },
});

export const openApiDocument = new OpenApiGeneratorV31(registry.definitions).generateDocument({
  openapi: '3.1.0',
  info: { title: 'Cinema Payment API', version: '1.0.0' },
  servers: [{ url: API_BASE_PATH }, { url: '/' }],
});
