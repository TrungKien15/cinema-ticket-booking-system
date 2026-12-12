import { createPublicKey } from 'node:crypto';
import { PAYMENT_SERVICE_TOKEN } from '@cinema/shared';
import { jwtVerify } from 'jose';

export function loadServiceTokenPublicKey(encodedKey) {
  if (!encodedKey) return null;

  const publicKey = createPublicKey({ key: Buffer.from(encodedKey, 'base64'), format: 'der', type: 'spki' });
  if (publicKey.asymmetricKeyType !== 'ed25519') {
    throw new Error('PAYMENT_SERVICE_TOKEN_PUBLIC_KEY must be an Ed25519 public key');
  }
  return publicKey;
}

export async function readServiceTokenScopes(token, publicKey) {
  const { payload } = await jwtVerify(token, publicKey, {
    algorithms: ['EdDSA'],
    typ: 'JWT',
    issuer: PAYMENT_SERVICE_TOKEN.ISSUER,
    audience: PAYMENT_SERVICE_TOKEN.AUDIENCE,
    requiredClaims: ['iat', 'exp', 'scope'],
    maxTokenAge: PAYMENT_SERVICE_TOKEN.TTL_SECONDS,
  });

  const lifetime = payload.exp - payload.iat;
  if (lifetime <= 0 || lifetime > PAYMENT_SERVICE_TOKEN.TTL_SECONDS || typeof payload.scope !== 'string') {
    throw new Error('Invalid service token claims');
  }
  return payload.scope.split(/\s+/);
}
