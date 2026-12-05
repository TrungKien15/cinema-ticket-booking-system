import bcrypt from 'bcrypt';

/**
 * Generate seat layout rows for a cinema room.
 * Last row uses couple seats; middle rows use VIP seats; front rows use standard seats.
 */
export function buildRoomSeats(roomId, totalRows, totalCols) {
  const seats = [];
  for (let r = 0; r < totalRows; r += 1) {
    const rowLabel = String.fromCharCode(65 + r); // A, B, C...
    const isLastRow = r === totalRows - 1;
    const isVipRow = r >= Math.floor(totalRows / 2) - 1 && !isLastRow;

    const seatType = isLastRow ? 'couple' : isVipRow ? 'vip' : 'standard';
    const colsCount = isLastRow ? Math.floor(totalCols / 2) : totalCols;

    for (let c = 1; c <= colsCount; c += 1) {
      seats.push({
        room_id: roomId,
        row_label: rowLabel,
        seat_number: c,
        seat_code: `${rowLabel}${c}`,
        seat_type: seatType,
        is_active: true,
      });
    }
  }
  return seats;
}

const IDS = {
  CINEMA_HCM: '11111111-1111-4111-8111-111111111101',
  CINEMA_HN: '11111111-1111-4111-8111-111111111102',

  USER_ADMIN: '22222222-2222-4222-8222-222222222201',
  USER_MANAGER_HCM: '22222222-2222-4222-8222-222222222202',
  USER_STAFF_HCM: '22222222-2222-4222-8222-222222222203',
  USER_CUSTOMER: '22222222-2222-4222-8222-222222222204',

  ROOM_HCM_1: '33333333-3333-4333-8333-333333333301',
  ROOM_HCM_IMAX: '33333333-3333-4333-8333-333333333302',
  ROOM_HN_1: '33333333-3333-4333-8333-333333333303',

  GENRE_ACTION: '44444444-4444-4444-8444-444444444401',
  GENRE_DRAMA: '44444444-4444-4444-8444-444444444402',
  GENRE_SCIFI: '44444444-4444-4444-8444-444444444403',
  GENRE_ANIMATION: '44444444-4444-4444-8444-444444444404',

  MOVIE_MAI: '55555555-5555-4555-8555-555555555501',
  MOVIE_DUNE: '55555555-5555-4555-8555-555555555502',
  MOVIE_INSIDE_OUT: '55555555-5555-4555-8555-555555555503',
  MOVIE_DAO_PHO: '55555555-5555-4555-8555-555555555504',

  SHOWTIME_1: '66666666-6666-4666-8666-666666666601',
  SHOWTIME_2: '66666666-6666-4666-8666-666666666602',
  SHOWTIME_3: '66666666-6666-4666-8666-666666666603',
  SHOWTIME_4: '66666666-6666-4666-8666-666666666604',

  CONCESSION_SOLO: '77777777-7777-4777-8777-777777777701',
  CONCESSION_COUPLE: '77777777-7777-4777-8777-777777777702',
};

/**
 * @param {import('knex').Knex} knex
 */
export async function seed(knex) {
  const demoPasswordHash = await bcrypt.hash('Cinema@2026', 10);

  await knex.transaction(async (trx) => {
    // Clear in reverse dependency order for clean idempotency
    await trx('booking_concessions').del();
    await trx('booking_seats').del();
    await trx('bookings').del();
    await trx('concessions').del();
    await trx('showtimes').del();
    await trx('pricing_rules').del();
    await trx('movie_genres').del();
    await trx('movies').del();
    await trx('genres').del();
    await trx('seats').del();
    await trx('rooms').del();
    await trx('email_verification_tokens').del();
    await trx('refresh_tokens').del();
    await trx('users').del();
    await trx('cinemas').del();

    // 1. Cinemas
    await trx('cinemas').insert([
      {
        id: IDS.CINEMA_HCM,
        name: 'CinemaHub Nguyễn Văn Cừ',
        slug: 'cinemahub-nguyen-van-cu',
        address: '227 Nguyễn Văn Cừ, Phường 4, Quận 5, TP. Hồ Chí Minh',
        city: 'TP. Hồ Chí Minh',
        phone: '02838354266',
        is_active: true,
      },
      {
        id: IDS.CINEMA_HN,
        name: 'CinemaHub Cầu Giấy',
        slug: 'cinemahub-cau-giay',
        address: '241 Xuân Thủy, Dịch Vọng Hậu, Cầu Giấy, Hà Nội',
        city: 'Hà Nội',
        phone: '02437548899',
        is_active: true,
      },
    ]);

    // 2. Users (Demo accounts for all authenticated roles)
    const now = new Date();
    await trx('users').insert([
      {
        id: IDS.USER_ADMIN,
        email: 'admin@cinema.vn',
        password_hash: demoPasswordHash,
        full_name: 'Quản Trị Viên Hệ Thống',
        phone: '0901000001',
        role: 'admin',
        cinema_id: null,
        status: 'active',
        email_verified_at: now,
      },
      {
        id: IDS.USER_MANAGER_HCM,
        email: 'manager.hcm@cinema.vn',
        password_hash: demoPasswordHash,
        full_name: 'Nguyễn Quản Lý Rạp HCM',
        phone: '0901000002',
        role: 'manager',
        cinema_id: IDS.CINEMA_HCM,
        status: 'active',
        email_verified_at: now,
      },
      {
        id: IDS.USER_STAFF_HCM,
        email: 'staff.hcm@cinema.vn',
        password_hash: demoPasswordHash,
        full_name: 'Trần Nhân Viên Soát Vé',
        phone: '0901000003',
        role: 'staff',
        cinema_id: IDS.CINEMA_HCM,
        status: 'active',
        email_verified_at: now,
      },
      {
        id: IDS.USER_CUSTOMER,
        email: 'customer@cinema.vn',
        password_hash: demoPasswordHash,
        full_name: 'Lê Khách Hàng Thân Thiết',
        phone: '0901000004',
        role: 'customer',
        cinema_id: null,
        status: 'active',
        email_verified_at: now,
      },
    ]);

    // 3. Rooms
    await trx('rooms').insert([
      {
        id: IDS.ROOM_HCM_1,
        cinema_id: IDS.CINEMA_HCM,
        name: 'Phòng Chiếu 01',
        format: '2D',
        total_rows: 6,
        total_cols: 8,
        is_active: true,
      },
      {
        id: IDS.ROOM_HCM_IMAX,
        cinema_id: IDS.CINEMA_HCM,
        name: 'Phòng IMAX Laser',
        format: 'IMAX',
        total_rows: 8,
        total_cols: 10,
        is_active: true,
      },
      {
        id: IDS.ROOM_HN_1,
        cinema_id: IDS.CINEMA_HN,
        name: 'Phòng Chiếu 3D-01',
        format: '3D',
        total_rows: 6,
        total_cols: 8,
        is_active: true,
      },
    ]);

    // 4. Seats
    const allSeats = [
      ...buildRoomSeats(IDS.ROOM_HCM_1, 6, 8),
      ...buildRoomSeats(IDS.ROOM_HCM_IMAX, 8, 10),
      ...buildRoomSeats(IDS.ROOM_HN_1, 6, 8),
    ];
    await trx('seats').insert(allSeats);

    // 5. Genres
    await trx('genres').insert([
      { id: IDS.GENRE_ACTION, name: 'Hành động', slug: 'hanh-dong' },
      { id: IDS.GENRE_DRAMA, name: 'Tâm lý - Tình cảm', slug: 'tam-ly-tinh-cam' },
      { id: IDS.GENRE_SCIFI, name: 'Khoa học viễn tưởng', slug: 'khoa-hoc-vien-tuong' },
      { id: IDS.GENRE_ANIMATION, name: 'Hoạt hình', slug: 'hoat-hinh' },
    ]);

    // 6. Movies
    await trx('movies').insert([
      {
        id: IDS.MOVIE_MAI,
        title: 'Mai',
        slug: 'mai',
        description: 'Câu chuyện sâu sắc về cuộc đời người phụ nữ tên Mai và những ngã rẽ tình cảm giữa thành phố nhộn nhịp.',
        duration_minutes: 131,
        release_date: '2026-11-15',
        age_rating: 'T18',
        poster_url: 'https://placehold.co/400x600/1e1b4b/ffffff?text=MAI',
        trailer_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        director: 'Trấn Thành',
        cast: 'Phương Anh Đào, Tuấn Trần, Hồng Đào',
        status: 'now_showing',
      },
      {
        id: IDS.MOVIE_DUNE,
        title: 'Dune: Hành Tinh Cát - Phần Hai',
        slug: 'dune-hanh-tinh-cat-phan-hai',
        description: 'Paul Atreides hợp lực cùng người Fremen để trả thù những kẻ đã hủy hoại gia tộc mình trên hành tinh Arrakis.',
        duration_minutes: 166,
        release_date: '2026-11-20',
        age_rating: 'T13',
        poster_url: 'https://placehold.co/400x600/78350f/ffffff?text=DUNE+2',
        trailer_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        director: 'Denis Villeneuve',
        cast: 'Timothée Chalamet, Zendaya, Rebecca Ferguson',
        status: 'now_showing',
      },
      {
        id: IDS.MOVIE_INSIDE_OUT,
        title: 'Những Mảnh Ghép Cảm Xúc 2',
        slug: 'nhung-manh-ghep-cam-xuc-2',
        description: 'Trụ sở cảm xúc của Riley đón nhận hàng loạt cảm xúc mới khi cô bước vào tuổi thiếu niên.',
        duration_minutes: 96,
        release_date: '2026-11-25',
        age_rating: 'P',
        poster_url: 'https://placehold.co/400x600/0369a1/ffffff?text=INSIDE+OUT+2',
        trailer_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        director: 'Kelsey Mann',
        cast: 'Amy Poehler, Maya Hawke',
        status: 'now_showing',
      },
      {
        id: IDS.MOVIE_DAO_PHO,
        title: 'Đào, Phở và Piano',
        slug: 'dao-pho-va-piano',
        description: 'Bản hùng ca lãng mạn tái hiện Hà Nội những ngày đông năm 1946 đầy khí phách.',
        duration_minutes: 100,
        release_date: '2026-12-20',
        age_rating: 'T13',
        poster_url: 'https://placehold.co/400x600/991b1b/ffffff?text=DAO+PHO+PIANO',
        trailer_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        director: 'Phi Tiến Sơn',
        cast: 'Doãn Quốc Đam, Cao Thị Thùy Linh',
        status: 'coming_soon',
      },
    ]);

    // 7. Movie Genres
    await trx('movie_genres').insert([
      { movie_id: IDS.MOVIE_MAI, genre_id: IDS.GENRE_DRAMA },
      { movie_id: IDS.MOVIE_DUNE, genre_id: IDS.GENRE_ACTION },
      { movie_id: IDS.MOVIE_DUNE, genre_id: IDS.GENRE_SCIFI },
      { movie_id: IDS.MOVIE_INSIDE_OUT, genre_id: IDS.GENRE_ANIMATION },
      { movie_id: IDS.MOVIE_DAO_PHO, genre_id: IDS.GENRE_DRAMA },
    ]);

    // 8. Pricing Rules (VND)
    await trx('pricing_rules').insert([
      { name: '2D Thường Ngày thường', format: '2D', seat_type: 'standard', day_type: 'weekday', price_vnd: 85000 },
      { name: '2D VIP Ngày thường', format: '2D', seat_type: 'vip', day_type: 'weekday', price_vnd: 105000 },
      { name: '2D Đôi Ngày thường', format: '2D', seat_type: 'couple', day_type: 'weekday', price_vnd: 190000 },
      { name: '2D Thường Cuối tuần', format: '2D', seat_type: 'standard', day_type: 'weekend', price_vnd: 95000 },
      { name: '2D VIP Cuối tuần', format: '2D', seat_type: 'vip', day_type: 'weekend', price_vnd: 120000 },
      { name: '2D Đôi Cuối tuần', format: '2D', seat_type: 'couple', day_type: 'weekend', price_vnd: 220000 },
      { name: '3D Thường Ngày thường', format: '3D', seat_type: 'standard', day_type: 'weekday', price_vnd: 110000 },
      { name: '3D VIP Ngày thường', format: '3D', seat_type: 'vip', day_type: 'weekday', price_vnd: 135000 },
      { name: 'IMAX Thường Ngày thường', format: 'IMAX', seat_type: 'standard', day_type: 'weekday', price_vnd: 150000 },
      { name: 'IMAX VIP Ngày thường', format: 'IMAX', seat_type: 'vip', day_type: 'weekday', price_vnd: 185000 },
      { name: 'IMAX Đôi Ngày thường', format: 'IMAX', seat_type: 'couple', day_type: 'weekday', price_vnd: 350000 },
    ]);

    // 9. Showtimes (Scheduled relative to current date in Asia/Ho_Chi_Minh)
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    tomorrow.setHours(19, 30, 0, 0);

    const addMinutes = (date, mins) => new Date(date.getTime() + mins * 60 * 1000);

    await trx('showtimes').insert([
      {
        id: IDS.SHOWTIME_1,
        movie_id: IDS.MOVIE_MAI,
        room_id: IDS.ROOM_HCM_1,
        cinema_id: IDS.CINEMA_HCM,
        format: '2D',
        starts_at: tomorrow,
        ends_at: addMinutes(tomorrow, 131),
        base_price_vnd: 95000,
        status: 'on_sale',
      },
      {
        id: IDS.SHOWTIME_2,
        movie_id: IDS.MOVIE_DUNE,
        room_id: IDS.ROOM_HCM_IMAX,
        cinema_id: IDS.CINEMA_HCM,
        format: 'IMAX',
        starts_at: addMinutes(tomorrow, 30),
        ends_at: addMinutes(tomorrow, 30 + 166),
        base_price_vnd: 150000,
        status: 'on_sale',
      },
      {
        id: IDS.SHOWTIME_3,
        movie_id: IDS.MOVIE_INSIDE_OUT,
        room_id: IDS.ROOM_HN_1,
        cinema_id: IDS.CINEMA_HN,
        format: '3D',
        starts_at: addMinutes(tomorrow, -120),
        ends_at: addMinutes(tomorrow, -120 + 96),
        base_price_vnd: 110000,
        status: 'on_sale',
      },
      {
        id: IDS.SHOWTIME_4,
        movie_id: IDS.MOVIE_DUNE,
        room_id: IDS.ROOM_HN_1,
        cinema_id: IDS.CINEMA_HN,
        format: '3D',
        starts_at: addMinutes(tomorrow, 120),
        ends_at: addMinutes(tomorrow, 120 + 166),
        base_price_vnd: 110000,
        status: 'on_sale',
      },
    ]);

    // 10. Concessions
    await trx('concessions').insert([
      {
        id: IDS.CONCESSION_SOLO,
        name: 'Combo Solo Ngọt Ngào',
        description: '1 Bắp rang bơ caramel lớn + 1 Nước ngọt cỡ lớn',
        price_vnd: 79000,
        image_url: 'https://placehold.co/300x300/f59e0b/ffffff?text=COMBO+SOLO',
        is_active: true,
      },
      {
        id: IDS.CONCESSION_COUPLE,
        name: 'Combo Đôi Siêu Tiết Kiệm',
        description: '1 Bắp rang bơ phô mai khổng lồ + 2 Nước ngọt cỡ lớn',
        price_vnd: 119000,
        image_url: 'https://placehold.co/300x300/dc2626/ffffff?text=COMBO+COUPLE',
        is_active: true,
      },
    ]);
  });
}
