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

## 5. Tra cứu vé theo mã đặt chỗ

Trang `/lookup` gọi `POST /api/v1/bookings/lookup` với JSON `{ "bookingCode": "mã trong email xác nhận" }`. Endpoint hỗ trợ khách vãng lai và thành viên. Mã được bỏ khoảng trắng ở hai đầu và giới hạn 20 ký tự.

Phản hồi trả phim, rạp, địa chỉ, phòng, suất chiếu, ghế, tổng tiền, trạng thái đặt vé và `paidAt`. Dữ liệu lấy từ `cinema_core`. Trạng thái thanh toán hiển thị theo `paidAt` đã được Core ghi nhận. Thông tin liên hệ khách hàng và mã giao dịch nội bộ được giữ ở backend.

Endpoint trả `Cache-Control: no-store`, giới hạn 20 lượt tra cứu mỗi phút theo IP, trả 404 khi mã không tồn tại và 422 khi dữ liệu đầu vào không hợp lệ. Đặc tả có trong `/openapi.json` và Swagger UI `/api/docs`.

Trang cho phép in vé đã thanh toán, có ghế và ở trạng thái `confirmed` hoặc `checked_in`, với suất chiếu còn hợp lệ. Bản in hiển thị mã đặt chỗ và chi tiết vé.
