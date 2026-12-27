import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import {
  apiResponseSchema,
  authSessionSchema,
  authUserSchema,
  adminBookingsQuerySchema,
  adminBookingItemSchema,
  adminContextSchema,
  adminUserSchema,
  adminUsersQuerySchema,
  adminUserUpdateSchema,
  managedCinemaSchema,
  adminCatalogQuerySchema,
  adminComboFormSchema,
  adminComboRowSchema,
  adminComboUpdateSchema,
  adminGenreCreateSchema,
  adminGenreSchema,
  adminMovieFormSchema,
  adminMovieGenresSchema,
  adminMovieRowSchema,
  adminRoomCreateSchema,
  adminRoomUpdateSchema,
  adminRoomRowSchema,
  adminPricingFormSchema,
  adminPricingRowSchema,
  adminCatalogMetaSchema,
  bookingLookupSchema,
  bookingPaySchema,
  bookingTicketSchema,
  myBookingItemSchema,
  myBookingsQuerySchema,
  cancelBookingByCodeSchema,
  cancelBookingResponseSchema,
  cancelBookingSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  updateProfileSchema,
  checkoutBookingSchema,
  cinemaCreateSchema,
  cinemaQuerySchema,
  cinemaUpdateSchema,
  holdSeatsSchema,
  loginSchema,
  movieCreateSchema,
  movieQuerySchema,
  movieSearchQuerySchema,
  movieUpdateSchema,
  paymentWebhookEventSchema,
  registerSchema,
  releaseSeatsSchema,
  revenueReportQuerySchema,
  revenueReportSchema,
  roomCreateSchema,
  seatLayoutUpdateSchema,
  showtimeCreateSchema,
  showtimeQuerySchema,
  showtimeUpdateSchema,
  schedulingCreateSchema,
  schedulingQuerySchema,
  schedulingUpdateSchema,
  scheduledShowtimeSchema,
  staffCheckInResultSchema,
  staffCheckInSchema,
  staffShowtimeAttendeesSchema,
  staffShowtimesQuerySchema,
  verifyEmailSchema,
} from '@cinema/shared';
import { z } from 'zod';

export const API_BASE_PATH = '/api/v1';

const registry = new OpenAPIRegistry();

registry.registerComponent('securitySchemes', 'BearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
});

registry.registerComponent('securitySchemes', 'RefreshCookie', {
  type: 'apiKey',
  in: 'cookie',
  name: 'refresh_token',
});

registry.registerComponent('securitySchemes', 'WebhookHmac', {
  type: 'apiKey',
  in: 'header',
  name: 'X-Webhook-Signature',
});

const json = (schema) => ({ 'application/json': { schema } });

const ok = (description, dataSchema) => ({
  description,
  content: json(z.object({ success: z.literal(true), data: dataSchema })),
});

const err = (description) => ({
  description,
  content: json(
    z.object({
      success: z.literal(false),
      error: apiResponseSchema.shape.error.unwrap(),
    })
  ),
});

registry.registerPath({
  method: 'post',
  path: '/auth/register',
  tags: ['Auth'],
  summary: 'Đăng ký tài khoản khách hàng mới',
  request: { body: { required: true, content: json(registerSchema) } },
  responses: {
    201: ok(
      'Đăng ký thành công, yêu cầu xác thực email',
      z.object({ user: authUserSchema, verificationRequired: z.boolean() })
    ),
    409: err('Email đã được đăng ký'),
    422: err('Dữ liệu đăng ký không hợp lệ'),
    429: err('Vượt quá giới hạn yêu cầu'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/verify-email',
  tags: ['Auth'],
  summary: 'Xác thực email kích hoạt tài khoản',
  request: { body: { required: true, content: json(verifyEmailSchema) } },
  responses: {
    200: ok('Xác thực thành công', z.object({ verified: z.boolean() })),
    400: err('Token không hợp lệ'),
    410: err('Token đã hết hạn hoặc đã sử dụng'),
    422: err('Dữ liệu đầu vào không hợp lệ'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/login',
  tags: ['Auth'],
  summary: 'Đăng nhập và cấp JWT Access Token + HttpOnly Refresh Cookie',
  request: { body: { required: true, content: json(loginSchema) } },
  responses: {
    200: ok('Đăng nhập thành công', authSessionSchema),
    401: err('Email hoặc mật khẩu không đúng'),
    403: err('Tài khoản bị khóa hoặc chưa xác thực email'),
    422: err('Dữ liệu đầu vào không hợp lệ'),
    429: err('Vượt quá giới hạn yêu cầu'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/refresh',
  tags: ['Auth'],
  summary: 'Xoay vòng Refresh Token và cấp Access Token mới',
  security: [{ RefreshCookie: [] }],
  responses: {
    200: ok('Cấp mới phiên thành công', authSessionSchema),
    401: err('Refresh token không hợp lệ, hết hạn hoặc bị dùng lại'),
    403: err('Origin không hợp lệ (CSRF protection)'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/logout',
  tags: ['Auth'],
  summary: 'Đăng xuất và thu hồi họ Refresh Token hiện tại',
  security: [{ RefreshCookie: [] }],
  responses: {
    200: ok('Đăng xuất thành công', z.object({ loggedOut: z.boolean() })),
    403: err('Origin không hợp lệ (CSRF protection)'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/auth/me',
  tags: ['Auth'],
  summary: 'Lấy thông tin người dùng hiện tại',
  security: [{ BearerAuth: [] }],
  responses: {
    200: ok('Thông tin hồ sơ', z.object({ user: authUserSchema })),
    401: err('Chưa đăng nhập hoặc token không hợp lệ'),
    404: err('Không tìm thấy người dùng'),
  },
});

registry.registerPath({
  method: 'patch',
  path: '/auth/me',
  tags: ['Auth'],
  summary: 'Cập nhật họ tên và số điện thoại của người dùng hiện tại',
  security: [{ BearerAuth: [] }],
  request: { body: { required: true, content: json(updateProfileSchema) } },
  responses: {
    200: ok('Hồ sơ đã được cập nhật', z.object({ user: authUserSchema })),
    401: err('Chưa đăng nhập'),
    422: err('Thông tin hồ sơ không hợp lệ'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/forgot-password',
  tags: ['Auth'],
  summary: 'Yêu cầu gửi email đặt lại mật khẩu',
  request: { body: { required: true, content: json(forgotPasswordSchema) } },
  responses: {
    200: ok('Đã tiếp nhận yêu cầu đặt lại mật khẩu', z.object({ message: z.string() })),
    422: err('Email không hợp lệ'),
    429: err('Quá nhiều yêu cầu'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/reset-password',
  tags: ['Auth'],
  summary: 'Đặt lại mật khẩu bằng mã token một lần từ email',
  request: { body: { required: true, content: json(resetPasswordSchema) } },
  responses: {
    200: ok('Đặt lại mật khẩu thành công', z.object({ passwordReset: z.boolean() })),
    400: err('Mã đặt lại mật khẩu không hợp lệ'),
    410: err('Mã đặt lại mật khẩu đã hết hạn hoặc đã sử dụng'),
    422: err('Mật khẩu mới không hợp lệ'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/change-password',
  tags: ['Auth'],
  summary: 'Đổi mật khẩu và thu hồi toàn bộ Refresh Token của tài khoản',
  security: [{ BearerAuth: [] }],
  request: { body: { required: true, content: json(changePasswordSchema) } },
  responses: {
    200: ok('Đổi mật khẩu thành công', z.object({ passwordChanged: z.boolean() })),
    401: err('Chưa đăng nhập hoặc mật khẩu hiện tại không đúng'),
    422: err('Mật khẩu mới không hợp lệ'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/bookings/lookup',
  tags: ['Bookings'],
  summary: 'Tra cứu vé bằng mã đặt chỗ',
  request: { body: { required: true, content: json(bookingLookupSchema) } },
  responses: {
    200: ok('Thông tin vé và thanh toán đã ghi nhận', bookingTicketSchema),
    404: err('Không tìm thấy vé'),
    422: err('Mã đặt chỗ không hợp lệ'),
    429: err('Vượt quá giới hạn yêu cầu'),
  },
});

// Catalog: Cinemas, Rooms, Seats
registry.registerPath({
  method: 'get',
  path: '/cinemas',
  tags: ['Cinemas'],
  summary: 'Danh sách cụm rạp có phân trang và lọc theo thành phố',
  request: { query: cinemaQuerySchema },
  responses: { 200: ok('Danh sách cụm rạp', z.array(z.any())) },
});

registry.registerPath({
  method: 'post',
  path: '/cinemas',
  tags: ['Cinemas'],
  summary: 'Tạo cụm rạp mới (Admin)',
  security: [{ BearerAuth: [] }],
  request: { body: { required: true, content: json(cinemaCreateSchema) } },
  responses: {
    201: ok('Cụm rạp đã được tạo', z.any()),
    401: err('Chưa đăng nhập'),
    403: err('Chỉ Admin được phép thực hiện'),
    409: err('Slug cụm rạp đã tồn tại'),
  },
});

registry.registerPath({
  method: 'patch',
  path: '/cinemas/{cinemaId}',
  tags: ['Cinemas'],
  summary: 'Cập nhật cụm rạp (Admin)',
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({ cinemaId: z.string().uuid() }),
    body: { required: true, content: json(cinemaUpdateSchema) },
  },
  responses: { 200: ok('Cụm rạp đã cập nhật', z.any()), 404: err('Không tìm thấy rạp') },
});

registry.registerPath({
  method: 'post',
  path: '/cinemas/{cinemaId}/rooms',
  tags: ['Cinemas'],
  summary: 'Tạo phòng chiếu và tự động sinh sơ đồ ghế (Admin)',
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({ cinemaId: z.string().uuid() }),
    body: { required: true, content: json(roomCreateSchema) },
  },
  responses: { 201: ok('Phòng chiếu và ghế đã được tạo', z.any()), 409: err('Tên phòng trùng') },
});

registry.registerPath({
  method: 'get',
  path: '/rooms/{roomId}/seats',
  tags: ['Cinemas'],
  summary: 'Lấy sơ đồ ghế gốc của phòng chiếu',
  request: { params: z.object({ roomId: z.string().uuid() }) },
  responses: { 200: ok('Danh sách ghế phòng chiếu', z.any()), 404: err('Không tìm thấy phòng') },
});

registry.registerPath({
  method: 'put',
  path: '/rooms/{roomId}/seats',
  tags: ['Cinemas'],
  summary: 'Cập nhật loại ghế hoặc trạng thái kích hoạt ghế (Admin)',
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({ roomId: z.string().uuid() }),
    body: { required: true, content: json(seatLayoutUpdateSchema) },
  },
  responses: { 200: ok('Sơ đồ ghế đã cập nhật', z.any()), 404: err('Không tìm thấy phòng') },
});

// Catalog: Movies & Genres
registry.registerPath({
  method: 'get',
  path: '/movies',
  tags: ['Movies'],
  summary: 'Danh sách phim có phân trang, tìm kiếm và lọc trạng thái',
  description: '`minPriceVnd` là giá ghế rẻ nhất trong các suất đang mở bán (đã áp bảng giá), `null` khi chưa có suất.',
  request: { query: movieQuerySchema },
  responses: { 200: ok('Danh sách phim', z.array(z.any())) },
});

registry.registerPath({
  method: 'get',
  path: '/movies/search',
  tags: ['Movies'],
  summary: 'Gợi ý tìm kiếm phim tự động (Autocomplete)',
  request: { query: movieSearchQuerySchema },
  responses: { 200: ok('Kết quả gợi ý phim', z.array(z.any())) },
});

registry.registerPath({
  method: 'get',
  path: '/movies/{movieIdOrSlug}',
  tags: ['Movies'],
  summary: 'Chi tiết phim theo ID hoặc slug',
  request: { params: z.object({ movieIdOrSlug: z.string() }) },
  responses: { 200: ok('Chi tiết phim', z.any()), 404: err('Không tìm thấy phim') },
});

registry.registerPath({
  method: 'post',
  path: '/movies',
  tags: ['Movies'],
  summary: 'Tạo phim mới (Admin)',
  security: [{ BearerAuth: [] }],
  request: { body: { required: true, content: json(movieCreateSchema) } },
  responses: { 201: ok('Phim đã được tạo', z.any()), 409: err('Slug phim đã tồn tại') },
});

registry.registerPath({
  method: 'patch',
  path: '/movies/{movieId}',
  tags: ['Movies'],
  summary: 'Cập nhật thông tin phim (Admin)',
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({ movieId: z.string().uuid() }),
    body: { required: true, content: json(movieUpdateSchema) },
  },
  responses: { 200: ok('Phim đã cập nhật', z.any()), 404: err('Không tìm thấy phim') },
});

// Showtimes & Seat Map
registry.registerPath({
  method: 'get',
  path: '/showtimes',
  tags: ['Showtimes'],
  summary: 'Lọc suất chiếu theo phim, rạp, ngày (Asia/Ho_Chi_Minh), định dạng và khung giờ',
  description: '`minPriceVnd` là giá ghế rẻ nhất của suất (đã áp bảng giá). `basePriceVnd` chỉ dùng khi bảng giá thiếu loại ghế đó.',
  request: { query: showtimeQuerySchema },
  responses: { 200: ok('Danh sách suất chiếu', z.array(z.any())) },
});

registry.registerPath({
  method: 'get',
  path: '/showtimes/{showtimeId}',
  tags: ['Showtimes'],
  summary: 'Chi tiết suất chiếu',
  request: { params: z.object({ showtimeId: z.string().uuid() }) },
  responses: { 200: ok('Chi tiết suất chiếu', z.any()), 404: err('Không tìm thấy suất chiếu') },
});

registry.registerPath({
  method: 'get',
  path: '/showtimes/{showtimeId}/seats',
  tags: ['Showtimes'],
  summary: 'Lấy trạng thái ghế và giá vé theo suất chiếu',
  request: {
    params: z.object({ showtimeId: z.string().uuid() }),
    query: z.object({ holdToken: z.string().optional() }),
  },
  responses: { 200: ok('Sơ đồ ghế suất chiếu', z.any()), 404: err('Không tìm thấy suất chiếu') },
});

registry.registerPath({
  method: 'post',
  path: '/showtimes',
  tags: ['Showtimes'],
  summary: 'Lập lịch suất chiếu mới (Admin hoặc Manager cụm rạp)',
  security: [{ BearerAuth: [] }],
  request: { body: { required: true, content: json(showtimeCreateSchema) } },
  responses: {
    201: ok('Suất chiếu đã được tạo', z.any()),
    403: err('Không có quyền trên cụm rạp này'),
    409: err('Trùng khung giờ phòng chiếu'),
  },
});

registry.registerPath({
  method: 'patch',
  path: '/showtimes/{showtimeId}',
  tags: ['Showtimes'],
  summary: 'Cập nhật suất chiếu hoặc chuyển trạng thái (Admin hoặc Manager cụm rạp)',
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({ showtimeId: z.string().uuid() }),
    body: { required: true, content: json(showtimeUpdateSchema) },
  },
  responses: {
    200: ok('Suất chiếu đã cập nhật', z.any()),
    404: err('Không tìm thấy suất chiếu hoặc không thuộc cụm rạp quản lý'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/combos',
  tags: ['Showtimes'],
  summary: 'Danh sách combo bắp nước đang bán',
  responses: {
    200: ok('Danh sách combo bắp nước khả dụng', z.array(z.any())),
  },
});

// Seat Hold & Payment Webhook
registry.registerPath({
  method: 'post',
  path: '/bookings/hold',
  tags: ['Bookings'],
  summary: 'Giữ ghế tạm thời với thời hạn TTL 10 phút (chống overbooking & race condition)',
  request: { body: { required: true, content: json(holdSeatsSchema) } },
  responses: {
    200: ok('Giữ ghế thành công', z.any()),
    400: err('Danh sách ghế không hợp lệ'),
    404: err('Không tìm thấy suất chiếu'),
    409: err('Ghế đã được giữ/đặt bởi người khác hoặc phiên giữ hết hạn'),
    429: err('Vượt quá giới hạn yêu cầu'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/bookings/release',
  tags: ['Bookings'],
  summary: 'Giải phóng ghế đang giữ tạm thời',
  request: { body: { required: true, content: json(releaseSeatsSchema) } },
  responses: { 200: ok('Đã giải phóng ghế', z.any()) },
});

registry.registerPath({
  method: 'post',
  path: '/bookings',
  tags: ['Bookings'],
  summary: 'Xác nhận thông tin đặt vé, lưu combo bắp nước và tạo phiên thanh toán (K3.1)',
  request: { body: { required: true, content: json(checkoutBookingSchema) } },
  responses: {
    200: ok('Đã cập nhật đơn đặt vé và khởi tạo Payment Intent', z.any()),
    400: err('Combo không hợp lệ hoặc đã ngừng bán'),
    404: err('Không tìm thấy phiên giữ ghế'),
    409: err('Phiên giữ ghế hết hạn hoặc xung đột phiên thanh toán'),
    422: err('Dữ liệu đặt vé không hợp lệ'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/bookings/{bookingId}',
  tags: ['Bookings'],
  summary: 'Xem trạng thái và chi tiết đơn đặt vé (chống IDOR bằng holdToken hoặc tài khoản sở hữu)',
  request: {
    params: z.object({ bookingId: z.uuid() }),
    query: z.object({ holdToken: z.string().trim().min(1).max(64).optional() }),
  },
  responses: {
    200: ok('Chi tiết đơn đặt vé', z.any()),
    404: err('Không tìm thấy đơn đặt vé'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/bookings/{bookingId}/pay',
  tags: ['Bookings'],
  summary: 'Thực hiện lần thử thanh toán giả lập qua Payment API (gắn JWT Ed25519 phía server)',
  request: {
    params: z.object({ bookingId: z.uuid() }),
    body: { required: true, content: json(bookingPaySchema) },
  },
  responses: {
    200: ok('Kết quả lần thử thanh toán', z.any()),
    404: err('Không tìm thấy đơn đặt vé'),
    409: err('Đơn hàng không còn hợp lệ hoặc phiên giữ hết hạn'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/bookings/{bookingId}/cancel',
  tags: ['Bookings'],
  summary: 'Hủy vé và hoàn tiền qua Payment API theo chính sách (trước >=24h: 100%, 2h–24h: 50%)',
  security: [{ BearerAuth: [] }, {}],
  request: {
    params: z.object({ bookingId: z.uuid() }),
    body: { required: true, content: json(cancelBookingSchema) },
  },
  responses: {
    200: ok('Đã hủy vé và xử lý hoàn tiền', cancelBookingResponseSchema),
    404: err('Không tìm thấy đơn đặt vé'),
    409: err('Đơn vé không đủ điều kiện hủy theo chính sách hoặc đã hủy/soát vé'),
    422: err('Dữ liệu hủy vé không hợp lệ'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/bookings/cancel-by-code',
  tags: ['Bookings'],
  summary: 'Hủy vé bằng mã đặt chỗ và email đặt vé (hỗ trợ khách vãng lai & thành viên)',
  request: {
    body: { required: true, content: json(cancelBookingByCodeSchema) },
  },
  responses: {
    200: ok('Đã hủy vé và xử lý hoàn tiền', cancelBookingResponseSchema),
    404: err('Không tìm thấy đơn đặt vé hoặc email không khớp'),
    409: err('Đơn vé không đủ điều kiện hủy theo chính sách hoặc đã hủy/soát vé'),
    422: err('Dữ liệu hủy vé không hợp lệ'),
    429: err('Vượt quá giới hạn yêu cầu'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/webhooks/payment',
  tags: ['Webhooks'],
  summary: 'Nhận kết quả thanh toán từ Payment API (HMAC-SHA256 + Anti-Replay 5 phút + Idempotent)',
  security: [{ WebhookHmac: [] }],
  request: { body: { required: true, content: json(paymentWebhookEventSchema) } },
  responses: {
    200: ok('Đã tiếp nhận sự kiện webhook', z.object({
      received: z.boolean(),
      duplicate: z.boolean(),
      reconciliationRequired: z.literal(true).optional(),
    })),
    400: err('Header X-Webhook-Event-Id không khớp payload'),
    401: err('Thiếu header, sai chữ ký HMAC hoặc quá giới hạn 5 phút'),
    404: err('Không tìm thấy đơn đặt vé'),
    409: err('Số tiền thanh toán không khớp'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/admin/context',
  tags: ['Administration'],
  summary: 'Lấy tài khoản hiện tại và danh sách rạp trong phạm vi quản trị',
  security: [{ BearerAuth: [] }],
  responses: {
    200: ok('Admin nhận toàn bộ rạp, Manager nhận rạp được phân công', adminContextSchema),
    401: err('Chưa đăng nhập'),
    403: err('Tài khoản bị khóa hoặc thiếu quyền quản trị'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/admin/cinemas/{cinemaId}',
  tags: ['Administration'],
  summary: 'Xem thông tin rạp trong phạm vi quản trị',
  security: [{ BearerAuth: [] }],
  request: { params: z.object({ cinemaId: z.uuid() }) },
  responses: {
    200: ok('Thông tin rạp', managedCinemaSchema),
    401: err('Chưa đăng nhập'),
    403: err('Thiếu quyền quản trị'),
    404: err('Rạp không tồn tại hoặc ngoài phạm vi quản lý'),
  },
});

registry.registerPath({
  method: 'get', path: '/admin/showtimes', tags: ['Administration'],
  summary: 'Lịch chiếu theo phạm vi rạp, mặc định tất cả trạng thái',
  security: [{ BearerAuth: [] }], request: { query: schedulingQuerySchema },
  responses: {
    200: { description: 'Danh sách suất chiếu', content: json(z.object({ success: z.literal(true), data: z.array(scheduledShowtimeSchema), meta: adminCatalogMetaSchema })) },
    401: err('Chưa đăng nhập'), 403: err('Thiếu quyền quản trị'),
    404: err('Rạp ngoài phạm vi quản lý'), 422: err('Bộ lọc không hợp lệ'),
  },
});

registry.registerPath({
  method: 'get', path: '/admin/showtimes/rooms', tags: ['Administration'],
  summary: 'Danh sách phòng đang hoạt động để lên lịch',
  security: [{ BearerAuth: [] }], request: { query: z.object({ cinemaId: z.uuid() }) },
  responses: {
    200: ok('Phòng thuộc rạp được quản lý', z.array(adminRoomRowSchema.omit({ cinemaName: true }))),
    401: err('Chưa đăng nhập'), 403: err('Thiếu quyền quản trị'),
    404: err('Rạp không tồn tại hoặc ngoài phạm vi'), 422: err('Mã rạp không hợp lệ'),
  },
});

for (const method of ['post', 'patch']) {
  registry.registerPath({
    method, path: `/admin/showtimes${method === 'patch' ? '/{id}' : ''}`, tags: ['Administration'],
    summary: method === 'post' ? 'Tạo và mở bán suất chiếu' : 'Cập nhật suất chiếu theo vòng đời on_sale → started → completed',
    ...(method === 'patch' && { description: 'Chuyển sang `cancelled` sẽ tự hoàn 100% và gửi email cho mọi vé đã thanh toán, chưa soát.' }),
    security: [{ BearerAuth: [] }],
    request: {
      ...(method === 'patch' && { params: z.object({ id: z.uuid() }) }),
      body: { required: true, content: json(method === 'post' ? schedulingCreateSchema : schedulingUpdateSchema) },
    },
    responses: {
      [method === 'post' ? 201 : 200]: ok('Đã lưu suất chiếu', scheduledShowtimeSchema),
      400: err('Phòng không thuộc rạp'), 401: err('Chưa đăng nhập'), 403: err('Thiếu quyền quản trị'),
      404: err('Dữ liệu không tồn tại hoặc ngoài phạm vi'),
      409: err('Trùng lịch, chuyển trạng thái không hợp lệ, chưa tới 60 phút trước giờ chiếu hoặc suất chiếu không còn được sửa'),
      422: err('Giờ bắt đầu đã qua, hoặc thời gian, giá vé, định dạng không hợp lệ'),
    },
  });
}

for (const resource of [
  { name: 'movies', row: adminMovieRowSchema, create: adminMovieFormSchema, update: adminMovieFormSchema },
  { name: 'rooms', row: adminRoomRowSchema, create: adminRoomCreateSchema, update: adminRoomUpdateSchema },
  { name: 'pricing', row: adminPricingRowSchema, create: adminPricingFormSchema, update: adminPricingFormSchema },
  { name: 'combos', row: adminComboRowSchema, create: adminComboFormSchema, update: adminComboUpdateSchema },
]) {
  registry.registerPath({
    method: 'get', path: `/admin/${resource.name}`, tags: ['Administration'],
    summary: `Danh sách ${resource.name} có tìm kiếm, lọc và phân trang`,
    security: [{ BearerAuth: [] }], request: { query: adminCatalogQuerySchema },
    responses: {
      200: { description: 'Dữ liệu trong phạm vi quản lý', content: json(z.object({ success: z.literal(true), data: z.array(resource.row), meta: adminCatalogMetaSchema })) },
      401: err('Chưa đăng nhập'), 403: err('Thiếu quyền quản trị'), 422: err('Bộ lọc không hợp lệ'),
    },
  });
  for (const method of ['post', 'patch']) {
    registry.registerPath({
      method, path: `/admin/${resource.name}${method === 'patch' ? '/{id}' : ''}`, tags: ['Administration'],
      summary: `${method === 'post' ? 'Thêm' : 'Sửa'} ${resource.name}`, security: [{ BearerAuth: [] }],
      request: {
        ...(method === 'patch' && { params: z.object({ id: z.uuid() }) }),
        body: { required: true, content: json(method === 'post' ? resource.create : resource.update) },
      },
      responses: {
        [method === 'post' ? 201 : 200]: ok('Đã lưu dữ liệu', z.object({ id: z.uuid() })),
        401: err('Chưa đăng nhập'), 403: err('Chỉ Admin được sửa phim và bảng giá, Manager được sửa phòng thuộc rạp mình'),
        404: err('Dữ liệu không tồn tại hoặc ngoài phạm vi'), 409: err('Dữ liệu trùng hoặc phòng đã có suất chiếu'), 422: err('Dữ liệu không hợp lệ'),
      },
    });
  }
}

registry.registerPath({
  method: 'put',
  path: '/admin/movies/{id}/genres',
  tags: ['Administration'],
  summary: 'Gán danh sách thể loại cho phim (Admin)',
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({ id: z.uuid() }),
    body: { required: true, content: json(adminMovieGenresSchema) },
  },
  responses: {
    200: ok('Đã cập nhật thể loại cho phim', z.object({ id: z.uuid(), genreIds: z.array(z.uuid()) })),
    401: err('Chưa đăng nhập'),
    403: err('Chỉ Admin được sửa thể loại phim'),
    404: err('Không tìm thấy phim'),
    422: err('Danh sách thể loại không hợp lệ'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/bookings/me',
  tags: ['Bookings'],
  summary: 'Lịch sử đặt vé của tài khoản đang đăng nhập',
  security: [{ BearerAuth: [] }],
  request: { query: myBookingsQuerySchema },
  responses: {
    200: {
      description: 'Danh sách đơn đặt vé thuộc người dùng hiện tại',
      content: json(z.object({ success: z.literal(true), data: z.array(myBookingItemSchema), meta: adminCatalogMetaSchema })),
    },
    401: err('Chưa đăng nhập'),
    422: err('Tham số lọc hoặc phân trang không hợp lệ'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/admin/reports/revenue',
  tags: ['Administration'],
  summary: 'Thống kê doanh thu theo phim, cụm rạp và tỷ lệ lấp đầy phòng chiếu (Admin/Manager)',
  security: [{ BearerAuth: [] }],
  request: { query: revenueReportQuerySchema },
  responses: {
    200: ok('Báo cáo doanh thu trong khoảng thời gian yêu cầu', revenueReportSchema),
    401: err('Chưa đăng nhập'),
    403: err('Thiếu quyền quản trị'),
    404: err('Cụm rạp không tồn tại hoặc ngoài phạm vi quản lý'),
    422: err('Khoảng thời gian hoặc tham số lọc không hợp lệ'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/admin/genres',
  tags: ['Administration'],
  summary: 'Tạo thể loại phim mới (Admin)',
  security: [{ BearerAuth: [] }],
  request: { body: { required: true, content: json(adminGenreCreateSchema) } },
  responses: {
    201: ok('Đã tạo thể loại mới', adminGenreSchema),
    401: err('Chưa đăng nhập'),
    403: err('Chỉ Admin được phép tạo thể loại'),
    409: err('Thể loại đã tồn tại'),
    422: err('Tên thể loại không hợp lệ'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/admin/bookings',
  tags: ['Administration'],
  summary: 'Danh sách đơn đặt vé theo rạp/suất chiếu/khoảng ngày đặt (Admin/Manager)',
  security: [{ BearerAuth: [] }],
  request: { query: adminBookingsQuerySchema },
  responses: {
    200: {
      description: 'Danh sách đơn đặt vé kèm thông tin khách hàng',
      content: json(z.object({ success: z.literal(true), data: z.array(adminBookingItemSchema), meta: adminCatalogMetaSchema })),
    },
    401: err('Chưa đăng nhập'),
    403: err('Thiếu quyền quản trị'),
    404: err('Rạp ngoài phạm vi quản lý'),
    422: err('Tham số lọc không hợp lệ'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/admin/users',
  tags: ['Administration'],
  summary: 'Danh sách tài khoản người dùng hệ thống (Admin)',
  security: [{ BearerAuth: [] }],
  request: { query: adminUsersQuerySchema },
  responses: {
    200: {
      description: 'Danh sách người dùng có phân trang',
      content: json(z.object({ success: z.literal(true), data: z.array(adminUserSchema), meta: adminCatalogMetaSchema })),
    },
    401: err('Chưa đăng nhập'),
    403: err('Chỉ Admin được phép quản lý người dùng'),
  },
});

registry.registerPath({
  method: 'patch',
  path: '/admin/users/{id}',
  tags: ['Administration'],
  summary: 'Cập nhật vai trò, rạp phân công hoặc trạng thái khóa tài khoản (Admin)',
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({ id: z.uuid() }),
    body: { required: true, content: json(adminUserUpdateSchema) },
  },
  responses: {
    200: ok('Đã cập nhật tài khoản', adminUserSchema),
    401: err('Chưa đăng nhập'),
    403: err('Chỉ Admin được phép quản lý người dùng'),
    404: err('Không tìm thấy người dùng'),
    409: err('Admin không thể tự khóa hoặc tự đổi vai trò'),
    422: err('Ràng buộc vai trò và rạp không hợp lệ'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/staff/showtimes',
  tags: ['Bookings'],
  summary: 'Danh sách suất chiếu tại rạp cho nhân viên soát vé (bao gồm suất đã bắt đầu)',
  security: [{ BearerAuth: [] }],
  request: { query: staffShowtimesQuerySchema },
  responses: {
    200: {
      description: 'Danh sách suất chiếu',
      content: json(z.object({ success: z.literal(true), data: z.array(scheduledShowtimeSchema), meta: adminCatalogMetaSchema })),
    },
    401: err('Chưa đăng nhập'),
    403: err('Thiếu quyền nhân viên'),
    404: err('Rạp ngoài phạm vi phân công'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/staff/showtimes/{showtimeId}/attendees',
  tags: ['Bookings'],
  summary: 'Danh sách khán giả đã xác nhận / đã soát vé theo suất chiếu (Staff/Manager/Admin)',
  security: [{ BearerAuth: [] }],
  request: { params: z.object({ showtimeId: z.uuid() }) },
  responses: {
    200: ok('Tổng hợp và danh sách khán giả của suất chiếu', staffShowtimeAttendeesSchema),
    401: err('Chưa đăng nhập'),
    403: err('Thiếu quyền nhân viên'),
    404: err('Không tìm thấy suất chiếu tại rạp này'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/staff/check-in',
  tags: ['Bookings'],
  summary: 'Nhân viên soát vé điện tử bằng mã QR hoặc mã đặt chỗ (Staff/Manager/Admin)',
  security: [{ BearerAuth: [] }],
  request: { body: { required: true, content: json(staffCheckInSchema) } },
  responses: {
    200: ok('Xác nhận soát vé thành công', staffCheckInResultSchema),
    401: err('Chưa đăng nhập'),
    403: err('Tài khoản bị khóa hoặc thiếu quyền soát vé'),
    404: err('Không tìm thấy vé tại rạp được phân công'),
    409: err('Vé đã soát trước đó, chưa thanh toán, đã hủy/hết hạn, chưa tới 60 phút trước giờ chiếu hoặc suất chiếu không hợp lệ'),
    422: err('Mã QR không hợp lệ hoặc bị giả mạo'),
  },
});

export const openApiDocument = new OpenApiGeneratorV31(registry.definitions).generateDocument({
  openapi: '3.1.0',
  info: {
    title: 'Cinema Ticket Booking Core API',
    version: '1.0.0',
    description: 'Đặc tả OpenAPI 3.1 tự động sinh từ Zod schemas cho dịch vụ lõi services/api.',
  },
  servers: [{ url: API_BASE_PATH }],
});
