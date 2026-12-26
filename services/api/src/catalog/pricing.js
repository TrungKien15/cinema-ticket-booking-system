import { db } from '../config/db.js';

const SEAT_MULTIPLIERS = { standard: 1, vip: 1.25, couple: 2.1 };

// Days off with pay under article 112 of the Labour Code and Resolution 28/2026/QH16 (24/11).
const SOLAR_HOLIDAYS = new Set(['01-01', '04-30', '05-01', '09-02', '11-24']);
// Lunar holidays by year: the first day of Tết and the Hùng Kings' day (10/3), in the Vietnamese calendar.
// Add a line before 2036; without one, those days are priced as an ordinary weekday or weekend.
const LUNAR_HOLIDAYS = {
  2026: { tet: '2026-02-17', hungKings: '2026-04-26' },
  2027: { tet: '2027-02-06', hungKings: '2027-04-16' },
  2028: { tet: '2028-01-26', hungKings: '2028-04-04' },
  2029: { tet: '2029-02-13', hungKings: '2029-04-23' },
  2030: { tet: '2030-02-02', hungKings: '2030-04-12' },
  2031: { tet: '2031-01-23', hungKings: '2031-04-01' },
  2032: { tet: '2032-02-11', hungKings: '2032-04-19' },
  2033: { tet: '2033-01-31', hungKings: '2033-04-09' },
  2034: { tet: '2034-02-19', hungKings: '2034-04-28' },
  2035: { tet: '2035-02-08', hungKings: '2035-04-17' },
};

const vnDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' });

function isHoliday(day) {
  if (SOLAR_HOLIDAYS.has(day.slice(5))) return true;
  const lunar = LUNAR_HOLIDAYS[day.slice(0, 4)];
  if (!lunar) return false;
  // Tết lasts five days: New Year's Eve and the first four days of the year.
  const daysFromTet = (Date.parse(day) - Date.parse(lunar.tet)) / 86_400_000;
  return day === lunar.hungKings || (daysFromTet >= -1 && daysFromTet <= 3);
}

/** The day types whose price applies on the Vietnam date of `date`, most specific first. */
export function getDayTypesVN(date) {
  const day = vnDate.format(new Date(date));
  const weekday = new Date(day).getUTCDay();
  const ordinary = weekday === 0 || weekday === 6 ? 'weekend' : 'weekday';
  // A holiday without its own price costs the same as that day of the week.
  return isHoliday(day) ? ['holiday', ordinary] : [ordinary];
}

/** Active pricing rules, for one room format or for all of them. */
export function loadPricingRules(format) {
  return db('pricing_rules')
    .where({ is_active: true, ...(format && { format }) })
    .select('format', 'seat_type', 'day_type', 'price_vnd');
}

/** What a seat costs at a showtime row. Pricing rules win over the base price of the showtime. */
export function seatPriceVnd(rules, showtime, seatType) {
  for (const dayType of getDayTypesVN(showtime.starts_at)) {
    const rule = rules.find((item) =>
      item.format === showtime.format && item.seat_type === seatType && item.day_type === dayType);
    if (rule) return rule.price_vnd;
  }
  return Math.round((showtime.base_price_vnd * (SEAT_MULTIPLIERS[seatType] ?? 1)) / 5000) * 5000;
}

/** The cheapest seat of each showtime row, by showtime id. Rooms without seats have no price. */
export async function getLowestPrices(showtimes) {
  if (showtimes.length === 0) return new Map();
  const [rules, seatTypes] = await Promise.all([
    loadPricingRules(),
    db('seats')
      .whereIn('room_id', [...new Set(showtimes.map((row) => row.room_id))])
      .where('is_active', true)
      .distinct('room_id', 'seat_type'),
  ]);
  return new Map(showtimes.map((row) => {
    const prices = seatTypes
      .filter((seat) => seat.room_id === row.room_id)
      .map((seat) => seatPriceVnd(rules, row, seat.seat_type));
    return [row.id, prices.length > 0 ? Math.min(...prices) : null];
  }));
}
