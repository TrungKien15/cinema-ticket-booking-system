import { generateKeyPairSync } from 'node:crypto';
import { SignJWT } from 'jose';
import { PAYMENT_SERVICE_TOKEN } from '@cinema/shared';
import { env } from '../../src/config/env.js';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');

export const serviceTokenPublicKey = publicKey.export({ format: 'der', type: 'spki' }).toString('base64');

export async function signTestServiceToken(scope, {
  signer = privateKey,
  issuer = PAYMENT_SERVICE_TOKEN.ISSUER,
  audience = PAYMENT_SERVICE_TOKEN.AUDIENCE,
  issuedAt = Math.floor(Date.now() / 1000),
  lifetimeSeconds = PAYMENT_SERVICE_TOKEN.TTL_SECONDS,
} = {}) {
  return new SignJWT({ scope })
    .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT' })
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + lifetimeSeconds)
    .sign(signer);
}

export async function paymentHeaders(scope) {
  return {
    'X-Internal-Api-Key': env.INTERNAL_API_KEY,
    Authorization: `Bearer ${await signTestServiceToken(scope)}`,
  };
}
