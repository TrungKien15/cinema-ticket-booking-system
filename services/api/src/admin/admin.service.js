import { db } from '../config/db.js';

const cinemaColumns = { id: 'id', name: 'name', address: 'address', city: 'city', isActive: 'is_active' };

export function listManagedCinemas(user) {
  const query = db('cinemas').select(cinemaColumns).orderBy('name').orderBy('id');
  if (user.role === 'manager') query.where('id', user.cinemaId);
  return query;
}

export function getManagedCinema(cinemaId) {
  return db('cinemas').select(cinemaColumns).where('id', cinemaId).first();
}
