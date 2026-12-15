export const PAYMENT_SERVICE_TOKEN = Object.freeze({
  ISSUER: 'cinema-api',
  AUDIENCE: 'cinema-payment-api',
  TTL_SECONDS: 60,
  CREATE_INTENT: 'payments:create-intent',
  CREATE_ATTEMPT: 'payments:attempts:write',
  CREATE_REFUND: 'payments:refunds:write',
});
