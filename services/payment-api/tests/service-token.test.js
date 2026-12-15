import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { PAYMENT_SERVICE_TOKEN } from '@cinema/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { serviceTokenPublicKey, signTestServiceToken } from './fixtures/service-token.js';

const createIntent = '/api/v1/payments/create-intent';
const createAttempt = `/api/v1/payments/${randomUUID()}/attempts`;
const createRefund = `/api/v1/payments/${randomUUID()}/refunds`;

describe('Core service token for Payment writes', () => {
  let api;

  beforeEach(() => {
    api = request(createApp({ serviceTokenPublicKey }));
  });

  function post(path, token) {
    const req = api.post(path).set('X-Internal-Api-Key', env.INTERNAL_API_KEY);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  }

  it('rejects a missing token even with the correct API key', async () => {
    const response = await post(createIntent).send({});
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_SERVICE_TOKEN');
  });

  it('requires the API key even with a valid token', async () => {
    const token = await signTestServiceToken(PAYMENT_SERVICE_TOKEN.CREATE_INTENT);
    const response = await api.post(createIntent).set('Authorization', `Bearer ${token}`).send({});
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it.each([
    ['wrong signer', () => ({ signer: generateKeyPairSync('ed25519').privateKey })],
    ['wrong issuer', () => ({ issuer: 'other-service' })],
    ['wrong audience', () => ({ audience: 'cinema-notification-api' })],
    ['expired token', () => ({ issuedAt: Math.floor(Date.now() / 1000) - 120 })],
    ['more than 60 seconds lifetime', () => ({ lifetimeSeconds: 61 })],
    ['future issuance time', () => ({ issuedAt: Math.floor(Date.now() / 1000) + 120 })],
  ])('rejects %s with 401', async (_case, overrides) => {
    const token = await signTestServiceToken(PAYMENT_SERVICE_TOKEN.CREATE_INTENT, overrides());
    const response = await post(createIntent, token).send({});
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_SERVICE_TOKEN');
  });

  it('rejects the create-intent scope on the attempts endpoint', async () => {
    const token = await signTestServiceToken(PAYMENT_SERVICE_TOKEN.CREATE_INTENT);
    const response = await post(createAttempt, token).send({});
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('INSUFFICIENT_SERVICE_SCOPE');
  });

  it.each([
    [createIntent, PAYMENT_SERVICE_TOKEN.CREATE_INTENT],
    [createAttempt, PAYMENT_SERVICE_TOKEN.CREATE_ATTEMPT],
    [createRefund, PAYMENT_SERVICE_TOKEN.CREATE_REFUND],
  ])('allows the matching scope to reach body validation for %s', async (path, scope) => {
    const token = await signTestServiceToken(scope);
    expect((await post(path, token).send({})).status).toBe(422);
  });

  it('keeps health available and refuses writes when the public key is unconfigured', async () => {
    api = request(createApp({ serviceTokenPublicKey: '' }));
    const token = await signTestServiceToken(PAYMENT_SERVICE_TOKEN.CREATE_INTENT);
    const response = await post(createIntent, token).send({});
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('SERVICE_TOKEN_UNCONFIGURED');
    expect((await api.get('/health')).status).toBe(200);
  });

  it('protects the unversioned aliases with the same token requirement', async () => {
    for (const path of [createIntent, createAttempt, createRefund]) {
      expect((await post(path.replace('/api/v1', '')).send({})).status).toBe(401);
    }
  });
});
