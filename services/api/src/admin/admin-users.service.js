import { ROLES, adminUserSchema } from '@cinema/shared';
import { revokeAllUserRefreshTokens } from '../auth/auth.service.js';
import { db } from '../config/db.js';
import { buildPaginationMeta, isUuid } from '../catalog/seat-layout.js';
import { AppError } from '../utils/errors.js';

function mapAdminUser(row) {
  return adminUserSchema.parse({
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phoneNumber: row.phone ?? null,
    role: row.role,
    cinemaId: row.cinema_id ?? null,
    status: row.status,
    emailVerifiedAt: row.email_verified_at ? new Date(row.email_verified_at).toISOString() : null,
    cinemaName: row.cinema_name ?? null,
    createdAt: new Date(row.created_at).toISOString(),
  });
}

function userBaseQuery() {
  return db('users as u').leftJoin('cinemas as c', 'c.id', 'u.cinema_id');
}

const ADMIN_USER_SELECT = [
  'u.id',
  'u.email',
  'u.full_name',
  'u.phone',
  'u.role',
  'u.cinema_id',
  'u.status',
  'u.email_verified_at',
  'u.created_at',
  'c.name as cinema_name',
];

export async function listAdminUsers({ page = 1, pageSize = 20, q, role = 'all', status = 'all', cinemaId }) {
  const baseQuery = userBaseQuery();

  if (role && role !== 'all') {
    baseQuery.where('u.role', role);
  }
  if (status && status !== 'all') {
    baseQuery.where('u.status', status);
  }
  if (cinemaId) {
    baseQuery.where('u.cinema_id', cinemaId);
  }
  if (q && q.trim()) {
    const pattern = `%${q.trim()}%`;
    baseQuery.where((qb) => {
      qb.where('u.full_name', 'ilike', pattern)
        .orWhere('u.email', 'ilike', pattern)
        .orWhere('u.phone', 'ilike', pattern);
    });
  }

  const countRow = await baseQuery.clone().count({ total: 'u.id' }).first();
  const rows = await baseQuery
    .select(ADMIN_USER_SELECT)
    .orderBy([
      { column: 'u.created_at', order: 'desc' },
      { column: 'u.id', order: 'desc' },
    ])
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return {
    items: rows.map(mapAdminUser),
    meta: buildPaginationMeta(page, pageSize, countRow?.total),
  };
}

export async function updateAdminUser({ targetUserId, actorUserId, role, cinemaId, status }) {
  if (!isUuid(targetUserId)) {
    throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy người dùng.');
  }

  await db.transaction(async (trx) => {
    const existing = await trx('users')
      .where({ id: targetUserId })
      .forUpdate()
      .first('id', 'role', 'cinema_id', 'status');

    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy người dùng.');
    }

    if (
      targetUserId === actorUserId &&
      (status === 'locked' || (role !== undefined && role !== existing.role))
    ) {
      throw new AppError(
        409,
        'SELF_MODIFICATION_FORBIDDEN',
        'Không thể tự khóa tài khoản hoặc tự thay đổi vai trò của chính mình.'
      );
    }

    const nextRole = role ?? existing.role;
    const nextStatus = status ?? existing.status;
    let nextCinemaId = null;

    if (nextRole === ROLES.STAFF || nextRole === ROLES.MANAGER) {
      const candidateCinemaId = cinemaId !== undefined ? cinemaId : existing.cinema_id;
      if (!candidateCinemaId) {
        throw new AppError(
          422,
          'VALIDATION_ERROR',
          'Nhân viên và quản lý bắt buộc phải được gán một cụm rạp.'
        );
      }
      const cinema = await trx('cinemas').where({ id: candidateCinemaId }).first('id');
      if (!cinema) {
        throw new AppError(422, 'INVALID_CINEMA', 'Cụm rạp được gán không tồn tại.');
      }
      nextCinemaId = candidateCinemaId;
    } else if (cinemaId !== undefined && cinemaId !== null) {
      throw new AppError(
        422,
        'VALIDATION_ERROR',
        'Tài khoản khách hàng và quản trị viên phải có cinemaId là null.'
      );
    }

    await trx('users').where({ id: targetUserId }).update({
      role: nextRole,
      cinema_id: nextCinemaId,
      status: nextStatus,
      updated_at: new Date(),
    });

    if (nextStatus === 'locked') {
      await revokeAllUserRefreshTokens(targetUserId, trx);
    }
  });

  const updated = await userBaseQuery().where('u.id', targetUserId).first(ADMIN_USER_SELECT);
  return mapAdminUser(updated);
}
