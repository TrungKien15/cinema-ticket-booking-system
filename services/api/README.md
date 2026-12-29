# `@cinema/api` — Dịch vụ Lõi (Core API)

Dịch vụ backend chính của hệ thống **Cinema Ticket Booking System** chạy tại cổng `4001`, quản lý dữ liệu cụm rạp, phòng chiếu, phim, suất chiếu, xác thực phân quyền và đặt vé trên cơ sở dữ liệu riêng `cinema_core` (PostgreSQL 17).

## 1. Chức năng chính
- **Xác thực & bảo mật phiên (`src/auth/`):**
  - Đăng ký tài khoản với mật khẩu hash `bcrypt` và token xác thực email SHA-256.
  - Đăng nhập cấp JWT Access Token (`HS256`, hạn 15 phút, `iss`/`aud`) và Refresh Token lưu dạng hash trong PostgreSQL, gửi qua cookie `HttpOnly; SameSite=Strict; Path=/api/v1/auth`.
  - Xoay vòng Refresh Token (rotation), phát hiện dùng lại thu hồi toàn bộ họ token (`family_id`), thu hồi khi đăng xuất/đổi mật khẩu/khóa tài khoản.
  - Chống CSRF bằng kiểm tra `Origin`/`Referer` trên `/auth/refresh` và `/auth/logout`.
- **Phân quyền RBAC & Chống IDOR (`src/middlewares/auth.js`):**
  - `authenticate`, `authorize(...roles)` (`guest`, `customer`, `staff`, `manager`, `admin`), `scopeToCinema(...)`, `ensureResourceOwner(...)`.
- **Quản lý Rạp, Phim & Suất chiếu (`src/catalog/`):**
  - Quản lý cụm rạp, phòng chiếu, sơ đồ ghế (standard/vip/couple), thể loại, phim (lọc, sắp xếp theo allowlist, tìm kiếm autocomplete), lịch suất chiếu theo ngày/rạp/định dạng/khung giờ (`Asia/Ho_Chi_Minh`) và kiểm tra chồng lấn phòng chiếu.
- **Tài liệu API tự động (`src/openapi.js`):** OpenAPI 3.1 từ Zod schemas tại `/openapi.json` và Swagger UI tại `/api/docs`.
- **SSR trang chia sẻ (`src/catalog/share.routes.js`):** `GET /share/movies/:id` đọc dữ liệu phim từ DB, thoát ký tự HTML chống XSS và xuất thẻ Open Graph phục vụ bot mạng xã hội.

## 2. Endpoints hiện có
- `GET /health` — Kiểm tra tình trạng dịch vụ.
- `GET /openapi.json` & `GET /api/docs` — Đặc tả OpenAPI 3.1 và Swagger UI.
- `GET /share/movies/:id` — Trang SSR Open Graph cho liên kết chia sẻ phim.
- **Auth (`/api/v1/auth`):** `POST /register`, `POST /verify-email`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`, `PATCH /me`, `POST /forgot-password`, `POST /reset-password`, `POST /change-password`.
- **Cinemas & Rooms (`/api/v1`):**
  - `GET /cinemas`, `GET /cinemas/:cinemaId`, `POST /cinemas` (Admin), `PATCH /cinemas/:cinemaId` (Admin)
  - `GET /cinemas/:cinemaId/rooms`, `POST /cinemas/:cinemaId/rooms` (Admin), `GET /rooms/:roomId/seats`, `PUT /rooms/:roomId/seats` (Admin)
- **Movies & Genres (`/api/v1`):** `GET /genres`, `GET /movies`, `GET /movies/search`, `GET /movies/:movieIdOrSlug`, `POST /movies` (Admin), `PATCH /movies/:movieId` (Admin)
- **Showtimes & Combos (`/api/v1`):** `GET /showtimes`, `GET /showtimes/:showtimeId`, `GET /showtimes/:showtimeId/seats`, `GET /combos`, `POST /showtimes` (Admin/Manager), `PATCH /showtimes/:showtimeId` (Admin/Manager)
- **Bookings (`/api/v1/bookings`):** `POST /hold` (giữ ghế TTL 10 phút), `POST /release`, `POST /` (checkout + tạo Payment Intent Ed25519), `GET /me` (lịch sử đặt vé của khách hàng), `GET /:bookingId`, `POST /:bookingId/pay` (giả lập thanh toán S2S), `POST /:bookingId/cancel` (hủy vé & hoàn tiền), `POST /cancel-by-code` (hủy vé bằng mã đặt chỗ + email), `POST /lookup`
- **Staff (`/api/v1/staff`):** `GET /showtimes`, `GET /showtimes/:showtimeId/attendees` (danh sách khán giả theo suất trong phạm vi rạp), `POST /check-in` (soát vé QR/mã đặt chỗ theo phạm vi rạp, chống giả mạo HMAC, `FOR UPDATE` & IDOR)
- **Admin (`/api/v1/admin`):** `GET /context`, `GET /cinemas/:cinemaId`, `GET/POST/PATCH /movies|/rooms|/pricing|/combos|/showtimes`, `PUT /movies/:id/genres`, `POST /genres` (Admin), `GET /bookings`, `GET /users` (Admin), `PATCH /users/:id` (Admin), `GET /reports/revenue` (doanh thu theo ngày/phim/rạp & tỷ lệ lấp đầy)
- **Webhooks (`/api/v1/webhooks`):** `POST /payment` (HMAC-SHA256 + anti-replay 5 phút + idempotent `eventId`)

Webhook thanh toán thành công xác nhận đơn khi đơn còn `pending` và Core đặt được ghế đang giữ cho đơn đó. Nếu ghế đã nhả, Core lưu lý do và số tiền cần đối soát vào `processed_webhook_events`, rồi trả HTTP `200` với `reconciliationRequired: true`. Gửi lại cùng `eventId` trả kết quả đối soát đã ghi và không gửi vé.

## 3. Bảng dữ liệu (`cinema_core`)
Chi tiết ERD xem tại [docs/erd-core-db.md](../../docs/erd-core-db.md).
- **Xác thực & Rạp:** `cinemas`, `users`, `refresh_tokens`, `email_verification_tokens`
- **Phòng & Ghế:** `rooms`, `seats`
- **Phim & Lịch chiếu:** `genres`, `movies`, `movie_genres`, `pricing_rules`, `showtimes`
- **Đặt vé & Webhook:** `concessions`, `bookings`, `booking_seats`, `booking_concessions`, `processed_webhook_events`

## 4. Lệnh Migration, Seed & Kiểm thử
```bash
npm run migrate:latest --workspace=@cinema/api
npm run seed:run --workspace=@cinema/api
npm test --workspace=@cinema/api
npm run test:coverage --workspace=@cinema/api
```

## 5. Portal Admin và Manager

Truy cập `/admin` ở frontend qua liên kết “Cổng quản trị rạp” trong footer. Sau khi đăng nhập từ portal, người dùng được đưa về trang tổng quan. Các trang `/admin/cinemas` và `/admin/cinemas/:cinemaId` hiển thị danh sách và chi tiết rạp trong phạm vi được cấp.

- `GET /api/v1/admin/context` trả tài khoản hiện tại và các rạp được phép xem. Admin nhận toàn bộ rạp, Manager nhận rạp được phân công.
- `GET /api/v1/admin/cinemas/:cinemaId` trả chi tiết rạp. Manager truy cập rạp khác nhận 404.

Hai endpoint yêu cầu Bearer JWT, kiểm tra lại role, trạng thái tài khoản và rạp được giao từ cơ sở dữ liệu ở mỗi yêu cầu. Tài khoản bị khóa hoặc Manager chưa được giao rạp nhận 403. Phản hồi dùng `Cache-Control: no-store`. Đặc tả có tại `/openapi.json` và `/api/docs`.

## Quản lý phim, phòng chiếu và bảng giá vé (Nh2.2)

Portal có ba trang `/admin/catalog/movies`, `/admin/catalog/rooms` và `/admin/catalog/pricing`. Mỗi trang dùng DataTable với tìm kiếm, bộ lọc và phân trang phía server, cùng form thêm/sửa có kiểm tra Zod.

Các endpoint `GET /api/v1/admin/movies`, `/admin/rooms`, `/admin/pricing`, `/admin/combos` nhận `page`, `pageSize`, `q`, `status`. Phòng và bảng giá hỗ trợ thêm `format`, danh sách phòng hỗ trợ `cinemaId`. Endpoint tương ứng hỗ trợ `POST` để thêm và `PATCH /:id` để cập nhật; riêng phim hỗ trợ thêm `PUT /api/v1/admin/movies/:id/genres` (`{ genreIds }`). Khách hàng đã đăng nhập có thể xem lịch sử đặt vé qua `GET /api/v1/bookings/me`. Đặc tả chi tiết có trong `/openapi.json` và `/api/docs`.

Admin sửa được cả ba danh mục. Manager xem phim và bảng giá dùng chung, thêm/sửa phòng trong rạp được giao. Backend kiểm tra tài khoản hiện tại ở mỗi yêu cầu và trả 404 khi Manager truy cập phòng hoặc rạp ngoài phạm vi. Bảng giá dùng chung theo tổ hợp định dạng, loại ghế và loại ngày, mỗi tổ hợp có một bản ghi.

### Lên lịch suất chiếu (Nh2.3)

Trang `/admin/showtimes` hỗ trợ lọc theo rạp, ngày Việt Nam, trạng thái và phân trang. Admin thao tác mọi rạp, Manager chỉ thao tác rạp được phân công. Chọn **Tạo suất chiếu**, tìm phim, chọn phòng đang hoạt động, nhập giờ Việt Nam và giá vé cơ bản, rồi chọn **Tạo và mở bán**. Giờ kết thúc được tính từ thời lượng phim, định dạng lấy theo phòng. Suất chiếu mới xuất hiện trong lịch đặt vé công khai, liên kết **Xem đặt vé** mở sơ đồ ghế thật.

- `GET /api/v1/admin/showtimes` trả danh sách trong phạm vi quản lý, mặc định `status=all`.
- `GET /api/v1/admin/showtimes/rooms?cinemaId=...` trả toàn bộ phòng đang hoạt động của rạp được phép quản lý.
- `POST /api/v1/admin/showtimes` tạo suất chiếu với trạng thái `on_sale`.
- `PATCH /api/v1/admin/showtimes/:id` chuyển `on_sale → started → completed`. Có thể hủy từ `on_sale` hoặc `started` qua API. Không mở lại suất đã hoàn tất hoặc đã hủy.

Các thao tác ghi lịch khóa phòng trong giao dịch trước khi kiểm tra trùng giờ để hai yêu cầu đồng thời không tạo lịch chồng nhau. API từ chối chỉnh thời gian và giá sau khi ngừng mở bán. Quy tắc vòng đời, trùng lịch và định dạng phòng cũng áp dụng cho các endpoint ghi `/showtimes` hiện có.

Để bàn giao cho luồng đặt vé, đăng nhập `manager.hcm@cinema.vn` sau khi chạy seed, tạo một suất trong tương lai, giữ trạng thái **Đang mở bán** và gửi URL từ **Xem đặt vé** cho người kiểm thử. Sau khi bắt đầu chiếu, suất ngừng xuất hiện trong danh sách mở bán.

Kiểm thử PostgreSQL dùng database riêng đã chạy migration. Tại thư mục gốc, đặt `SCHEDULING_DATABASE_TEST_URL` thành URL database thử nghiệm và chạy `npm test -w @cinema/api -- tests/showtime-scheduling.integration.test.js`. Bộ test tạo và xóa fixture riêng, kiểm tra tạo đồng thời, giờ chiếu liền kề, vòng đời, phạm vi Manager và giữ ghế trên suất vừa tạo. Khi thiếu biến này, các ca PostgreSQL được bỏ qua.

Thêm phòng dùng lại giao dịch tạo phòng và sơ đồ ghế của catalog. Khi cập nhật, phòng đã có suất chiếu giữ định dạng hiện tại. Phòng và bảng giá có trạng thái hoạt động, phim có trạng thái sắp chiếu, đang chiếu và đã kết thúc. Dữ liệu trùng trả 409 để người dùng điều chỉnh form.

## 6. Chính sách Hủy vé & Hoàn tiền (N3.1)

Core cung cấp hai endpoint hủy vé cho đơn ở trạng thái `confirmed` và chưa check-in:
- `POST /api/v1/bookings/:bookingId/cancel`: dành cho khách sở hữu (`user_id` hoặc header `X-Hold-Token`), `manager` thuộc cụm rạp của đơn hoặc `admin` (trả `404` nếu không có quyền / `staff`).
- `POST /api/v1/bookings/cancel-by-code`: dành cho khách vãng lai hoặc thành viên tra cứu bằng `{ bookingCode, customerEmail, reason? }` (khớp email đơn đặt hoặc email tài khoản; trả `404` nếu không khớp).

Quy tắc chính sách hoàn tiền (Phương án A):

| Điều kiện suất chiếu | Kết quả | Tỉ lệ hoàn tiền | Mã chính sách (`policyApplied`) |
| --- | --- | --- | --- |
| Suất chiếu bị rạp hủy (`showtime.status = 'cancelled'`) | Cho phép hủy | `100%` | `SHOWTIME_CANCELLED_FULL_REFUND` |
| Trước giờ chiếu `>= 24 giờ` (`on_sale`) | Cho phép hủy | `100%` | `BEFORE_24H_FULL_REFUND` |
| Trước giờ chiếu từ `2 giờ` đến `< 24 giờ` (`on_sale`) | Cho phép hủy | `50%` | `BEFORE_2H_PARTIAL_REFUND` |
| Dưới `2 giờ`, suất chiếu `started`/`completed`, hoặc đã `checked_in` | Từ chối (`409`) | `0%` | — |

Sau khi Payment API (`POST /api/v1/payments/:transactionCode/refunds`, scope `payments:refunds:write`) xác nhận hoàn tiền thành công với khóa idempotency `refundRequestId = bookingId`, Core khóa đơn (`FOR UPDATE`), cập nhật `bookings.status = 'cancelled'`, `cancelled_at`, giải phóng ghế (`booking_seats.status = 'released'`) và gửi thông báo fail-safe tới Notification API:
- **Endpoint quy ước cho `Kh3.2`:** `POST /api/v1/notifications/send-cancellation` (header `X-Internal-Api-Key`).
- **Payload Zod (`sendCancellationSchema` trong `@cinema/shared`):** `{ bookingId, bookingCode, recipientEmail, customerName, cinemaName, movieTitle, roomName, showtimeStartsAt, seatCodes, totalAmountVnd, refundAmountVnd, refundPercentage, cancelledAt, reason }`. Lỗi từ Notification API chỉ ghi log cảnh báo để không làm hỏng giao dịch hủy vé đã hoàn tiền.
