import bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { buildEmailVerificationUrl, buildPasswordResetUrl } from '@cinema/shared';
import { db } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/errors.js';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  EMAIL_VERIFY_TTL_MS,
  PASSWORD_RESET_TTL_MS,
  REFRESH_TOKEN_TTL_MS,
  generateOpaqueToken,
  hashToken,
  signAccessToken,
} from './tokens.js';

const BCRYPT_ROUNDS = 10;

const SAFE_USER_COLUMNS = [
  'id',
  'email',
  'full_name',
  'phone',
  'role',
  'cinema_id',
  'status',
  'email_verified_at',
];

/**
 * Explicit DTO mapper that guarantees password_hash and token_hash never leave the server.
 */
export function toSafeUserDto(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phoneNumber: row.phone ?? null,
    role: row.role,
    cinemaId: row.cinema_id ?? null,
    status: row.status,
    emailVerifiedAt: row.email_verified_at ? new Date(row.email_verified_at).toISOString() : null,
  };
}

async function dispatchVerificationNotification(email, fullName, rawToken) {
  try {
    const verifyUrl = buildEmailVerificationUrl(env.CLIENT_URL, rawToken);
    const response = await fetch(`${env.NOTIFICATION_API_URL}/notifications/verify-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Api-Key': env.INTERNAL_API_KEY,
      },
      body: JSON.stringify({ email, fullName, verifyUrl }),
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      logger.warn({ status: response.status }, 'Notification API returned non-OK for verification email');
    }
  } catch (err) {
    logger.warn({ error: err?.message }, 'Could not deliver account verification email');
  }
}

async function dispatchPasswordResetNotification(email, fullName, rawToken) {
  try {
    const resetUrl = buildPasswordResetUrl(env.CLIENT_URL, rawToken);
    const response = await fetch(`${env.NOTIFICATION_API_URL}/notifications/reset-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Api-Key': env.INTERNAL_API_KEY,
      },
      body: JSON.stringify({ email, fullName, resetUrl }),
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      logger.warn({ status: response.status }, 'Notification API returned non-OK for password reset email');
    }
  } catch (err) {
    logger.warn({ error: err?.message }, 'Could not deliver password reset email');
  }
}

async function createSessionForUser(trx, user, existingFamilyId = null) {
  const accessToken = await signAccessToken(user);
  const rawRefreshToken = generateOpaqueToken();
  const familyId = existingFamilyId ?? randomUUID();
  const refreshId = randomUUID();

  await trx('refresh_tokens').insert({
    id: refreshId,
    user_id: user.id,
    family_id: familyId,
    token_hash: hashToken(rawRefreshToken),
    expires_at: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
  });

  return {
    accessToken,
    rawRefreshToken,
    refreshId,
    expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
    user: toSafeUserDto(user),
  };
}

/**
 * Revoke every active refresh token for a user (on password change or account lock).
 */
export async function revokeAllUserRefreshTokens(userId, knexInstance = db) {
  await knexInstance('refresh_tokens')
    .where({ user_id: userId })
    .whereNull('revoked_at')
    .update({ revoked_at: new Date() });
}

export async function registerUser({ email, password, fullName, phoneNumber }) {
  const normalizedEmail = email.toLowerCase();
  const existing = await db('users').where({ email: normalizedEmail }).first('id');
  if (existing) {
    throw new AppError(409, 'EMAIL_ALREADY_EXISTS', 'Email này đã được đăng ký tài khoản');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const rawVerifyToken = generateOpaqueToken(32);

  const createdUser = await db.transaction(async (trx) => {
    const [user] = await trx('users')
      .insert({
        email: normalizedEmail,
        password_hash: passwordHash,
        full_name: fullName,
        phone: phoneNumber ?? null,
        role: 'customer',
        status: 'active',
      })
      .returning(SAFE_USER_COLUMNS);

    await trx('email_verification_tokens').insert({
      user_id: user.id,
      token_hash: hashToken(rawVerifyToken),
      purpose: 'verify_email',
      expires_at: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
    });

    return user;
  });

  await dispatchVerificationNotification(createdUser.email, createdUser.full_name, rawVerifyToken);

  return {
    user: toSafeUserDto(createdUser),
    verificationRequired: true,
  };
}

export async function verifyUserEmail(rawToken) {
  const tokenHash = hashToken(rawToken);
  const tokenRecord = await db('email_verification_tokens')
    .where({ token_hash: tokenHash, purpose: 'verify_email' })
    .first('id', 'user_id', 'expires_at', 'used_at');

  if (!tokenRecord) {
    throw new AppError(400, 'INVALID_TOKEN', 'Liên kết xác thực không hợp lệ');
  }

  if (tokenRecord.used_at || new Date(tokenRecord.expires_at).getTime() <= Date.now()) {
    throw new AppError(410, 'TOKEN_EXPIRED', 'Liên kết xác thực đã hết hạn hoặc đã được sử dụng');
  }

  const now = new Date();
  await db.transaction(async (trx) => {
    await trx('email_verification_tokens')
      .where({ id: tokenRecord.id })
      .update({ used_at: now });

    await trx('users')
      .where({ id: tokenRecord.user_id })
      .whereNull('email_verified_at')
      .update({ email_verified_at: now, updated_at: now });
  });

  return { verified: true };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.toLowerCase();
  const user = await db('users')
    .where({ email: normalizedEmail })
    .first(...SAFE_USER_COLUMNS, 'password_hash');

  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng');
  }

  const isPasswordValid = await bcrypt.compare(password, user.password_hash);
  if (!isPasswordValid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng');
  }

  if (user.status === 'locked') {
    throw new AppError(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa, vui lòng liên hệ quản trị viên');
  }

  if (!user.email_verified_at) {
    throw new AppError(403, 'EMAIL_NOT_VERIFIED', 'Vui lòng xác thực email trước khi đăng nhập');
  }

  return db.transaction((trx) => createSessionForUser(trx, user));
}

export async function rotateRefreshToken(rawToken) {
  if (!rawToken) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Phiên đăng nhập không hợp lệ');
  }

  const tokenHash = hashToken(rawToken);
  const tokenRow = await db('refresh_tokens')
    .where({ token_hash: tokenHash })
    .first('id', 'user_id', 'family_id', 'expires_at', 'revoked_at');

  if (!tokenRow) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Phiên đăng nhập không hợp lệ');
  }

  // Reuse detection: revoke the entire token family immediately
  if (tokenRow.revoked_at) {
    await db('refresh_tokens')
      .where({ family_id: tokenRow.family_id })
      .whereNull('revoked_at')
      .update({ revoked_at: new Date() });

    throw new AppError(401, 'REFRESH_TOKEN_REUSED', 'Phát hiện phiên đăng nhập bất thường, vui lòng đăng nhập lại');
  }

  if (new Date(tokenRow.expires_at).getTime() <= Date.now()) {
    throw new AppError(401, 'REFRESH_TOKEN_EXPIRED', 'Phiên đăng nhập đã hết hạn');
  }

  const user = await db('users').where({ id: tokenRow.user_id }).first(...SAFE_USER_COLUMNS);
  if (!user || user.status === 'locked') {
    await revokeAllUserRefreshTokens(tokenRow.user_id);
    throw new AppError(401, 'ACCOUNT_UNAVAILABLE', 'Tài khoản không khả dụng');
  }

  return db.transaction(async (trx) => {
    const newSession = await createSessionForUser(trx, user, tokenRow.family_id);

    await trx('refresh_tokens')
      .where({ id: tokenRow.id })
      .update({
        revoked_at: new Date(),
        replaced_by_id: newSession.refreshId,
      });

    return newSession;
  });
}

export async function logoutSession(rawToken) {
  if (!rawToken) {
    return { loggedOut: true };
  }

  const tokenHash = hashToken(rawToken);
  const tokenRow = await db('refresh_tokens')
    .where({ token_hash: tokenHash })
    .first('family_id');

  if (tokenRow) {
    await db('refresh_tokens')
      .where({ family_id: tokenRow.family_id })
      .whereNull('revoked_at')
      .update({ revoked_at: new Date() });
  }

  return { loggedOut: true };
}

export async function getUserProfile(userId) {
  const user = await db('users').where({ id: userId }).first(...SAFE_USER_COLUMNS);
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy người dùng');
  }
  return toSafeUserDto(user);
}

export async function updateUserProfile(userId, { fullName, phoneNumber }) {
  const updates = { updated_at: new Date() };
  if (fullName !== undefined) updates.full_name = fullName;
  if (phoneNumber !== undefined) updates.phone = phoneNumber;

  const updatedCount = await db('users').where({ id: userId }).update(updates);
  if (!updatedCount) {
    throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy người dùng');
  }
  return getUserProfile(userId);
}

export async function requestPasswordReset({ email }) {
  const normalizedEmail = email.trim().toLowerCase();
  const genericResponse = {
    message: 'Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được gửi.',
  };

  const user = await db('users')
    .where({ email: normalizedEmail })
    .first('id', 'email', 'full_name', 'status');

  if (!user || user.status !== 'active') {
    return genericResponse;
  }

  // Khang's notification endpoint requires a 64-character lowercase hex token.
  const rawToken = generateOpaqueToken(32);
  const now = new Date();

  await db.transaction(async (trx) => {
    await trx('email_verification_tokens')
      .where({ user_id: user.id, purpose: 'reset_password' })
      .whereNull('used_at')
      .update({ used_at: now });

    await trx('email_verification_tokens').insert({
      user_id: user.id,
      token_hash: hashToken(rawToken),
      purpose: 'reset_password',
      expires_at: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
    });
  });

  await dispatchPasswordResetNotification(user.email, user.full_name, rawToken);
  return genericResponse;
}

export async function resetUserPassword({ token, newPassword }) {
  const tokenHash = hashToken(token);
  const now = new Date();
  const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

  await db.transaction(async (trx) => {
    const tokenRecord = await trx('email_verification_tokens')
      .where({ token_hash: tokenHash, purpose: 'reset_password' })
      .forUpdate()
      .first('id', 'user_id', 'expires_at', 'used_at');

    if (!tokenRecord) {
      throw new AppError(400, 'INVALID_TOKEN', 'Liên kết đặt lại mật khẩu không hợp lệ');
    }

    if (tokenRecord.used_at || new Date(tokenRecord.expires_at).getTime() <= now.getTime()) {
      throw new AppError(410, 'TOKEN_EXPIRED', 'Liên kết đặt lại mật khẩu đã hết hạn hoặc đã được sử dụng');
    }

    const user = await trx('users').where({ id: tokenRecord.user_id }).first('id', 'status');
    if (!user || user.status === 'locked') {
      throw new AppError(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa, vui lòng liên hệ quản trị viên');
    }

    await trx('email_verification_tokens')
      .where({ user_id: user.id, purpose: 'reset_password' })
      .whereNull('used_at')
      .update({ used_at: now });

    await trx('users')
      .where({ id: user.id })
      .update({ password_hash: newHash, updated_at: now });

    await revokeAllUserRefreshTokens(user.id, trx);
  });

  return { passwordReset: true };
}

export async function changeUserPassword(userId, { currentPassword, newPassword }) {
  const user = await db('users').where({ id: userId }).first('id', 'password_hash');
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy người dùng');
  }

  const matches = await bcrypt.compare(currentPassword, user.password_hash);
  if (!matches) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Mật khẩu hiện tại không đúng');
  }

  const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await db.transaction(async (trx) => {
    await trx('users')
      .where({ id: userId })
      .update({ password_hash: newHash, updated_at: new Date() });

    await revokeAllUserRefreshTokens(userId, trx);
  });

  return { passwordChanged: true };
}
