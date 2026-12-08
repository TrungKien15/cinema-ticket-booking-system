# `@cinema/api` — Dịch vụ Lõi (Core API)

Dịch vụ backend chính của hệ thống **Cinema Ticket Booking System** chạy tại cổng `4001`, quản lý dữ liệu cụm rạp, phòng chiếu, phim, suất chiếu, xác thực phân quyền và đặt vé trên cơ sở dữ liệu riêng `cinema_core` (PostgreSQL 17).

## 1. Chức năng chính
- **Xác thực & bảo mật phiên (`src/auth/`):**
  - Đăng ký tài khoản với mật khẩu hash `bcrypt` và token xác thực email SHA-256.
  - Đăng nhập cấp JWT Access Token (`HS256`, hạn 15 phút, `iss`/`aud`) và Refresh Token lưu dạng hash trong PostgreSQL, gửi qua cookie `HttpOnly; SameSite=Strict; Path=/api/v1/auth`.
  - Xoay vòng Refresh Token (rotation), phát hiện dùng lại thu hồi toàn bộ họ token (`family_id`), thu hồi khi đăng xuất/đổi mật khẩu/khóa tài khoản.
  - Chống CSRF bằng kiểm tra `Origin`/`Referer` trên `/auth/refresh` và `/auth/logout`.
- **Phân quyền RBAC & Chống IDOR (`src/middlewares/auth.js`):**
  - `authenticate`: Kiểm tra JWT Access Token (từ chối `alg: none`, token hết hạn hoặc sai chữ ký).
  - `authorize(...roles)`: Kiểm soát 5 vai trò (`guest`, `customer`, `staff`, `manager`, `admin`).
  - `scopeToCinema(...)` & `ensureResourceOwner(...)`: Giới hạn phạm vi theo cụm rạp và quyền sở hữu tài nguyên (trả `404` chống IDOR).
- **Tài liệu API tự động (`src/openapi.js`):** OpenAPI 3.1 từ Zod schemas tại `/openapi.json` và Swagger UI tại `/api/docs`.
- **SSR trang chia sẻ:** `GET /share/movies/:id` xuất HTML chứa thẻ Open Graph phục vụ bot mạng xã hội.

## 2. Endpoints hiện có
- `GET /health` — Kiểm tra tình trạng hoạt động của dịch vụ.
- `GET /openapi.json` & `GET /api/docs` — Đặc tả OpenAPI 3.1 và giao diện Swagger UI.
- `GET /share/movies/:id` — Trang SSR Open Graph cho liên kết chia sẻ phim.
- `POST /api/v1/auth/register` — Đăng ký tài khoản khách hàng mới.
- `POST /api/v1/auth/verify-email` — Xác thực email kích hoạt tài khoản.
- `POST /api/v1/auth/login` — Đăng nhập, cấp JWT & Refresh Cookie.
- `POST /api/v1/auth/refresh` — Xoay vòng Refresh Token, cấp Access Token mới.
- `POST /api/v1/auth/logout` — Đăng xuất và thu hồi họ token.
- `GET /api/v1/auth/me` — Lấy thông tin người dùng hiện tại.
- `POST /api/v1/auth/change-password` — Đổi mật khẩu và thu hồi toàn bộ phiên.

## 3. Bảng dữ liệu (`cinema_core`)
Chi tiết ERD xem tại [docs/erd-core-db.md](../../docs/erd-core-db.md).
- **Xác thực & Rạp:** `cinemas`, `users`, `refresh_tokens`, `email_verification_tokens`
- **Phòng & Ghế:** `rooms`, `seats`
- **Phim & Lịch chiếu:** `genres`, `movies`, `movie_genres`, `pricing_rules`, `showtimes`
- **Đặt vé & Bắp nước:** `concessions`, `bookings`, `booking_seats`, `booking_concessions`

## 4. Lệnh Migration, Seed & Kiểm thử
```bash
# Chạy migrations tạo bảng trên cinema_core
npm run migrate:latest --workspace=@cinema/api

# Nạp dữ liệu mẫu (idempotent)
npm run seed:run --workspace=@cinema/api

# Rollback migration gần nhất
npm run migrate:rollback --workspace=@cinema/api

# Chạy kiểm thử và kiểm tra độ bao phủ (>= 60%)
npm test --workspace=@cinema/api
npm run test:coverage --workspace=@cinema/api
```

## 5. Portal Admin và Manager

Truy cập `/admin` ở frontend qua liên kết “Cổng quản trị rạp” trong footer. Sau khi đăng nhập từ portal, người dùng được đưa về trang tổng quan. Các trang `/admin/cinemas` và `/admin/cinemas/:cinemaId` hiển thị danh sách và chi tiết rạp trong phạm vi được cấp.

- `GET /api/v1/admin/context` trả tài khoản hiện tại và các rạp được phép xem. Admin nhận toàn bộ rạp, Manager nhận rạp được phân công.
- `GET /api/v1/admin/cinemas/:cinemaId` trả chi tiết rạp. Manager truy cập rạp khác nhận 404.

Hai endpoint yêu cầu Bearer JWT, kiểm tra lại role, trạng thái tài khoản và rạp được giao từ cơ sở dữ liệu ở mỗi yêu cầu. Tài khoản bị khóa hoặc Manager chưa được giao rạp nhận 403. Phản hồi dùng `Cache-Control: no-store`. Đặc tả có tại `/openapi.json` và `/api/docs`.
