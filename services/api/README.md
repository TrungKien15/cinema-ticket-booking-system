# `@cinema/api` — Dịch vụ Lõi (Core API)

Dịch vụ backend chính của hệ thống **Cinema Ticket Booking System** chạy tại cổng `4001`, quản lý dữ liệu cụm rạp, phòng chiếu, phim, suất chiếu, xác thực phân quyền và đặt vé trên cơ sở dữ liệu riêng `cinema_core` (PostgreSQL 17).

## 1. Chức năng chính
- Xác thực & phân quyền: JWT Access Token (15 phút, lưu bộ nhớ), Refresh Token (cookie `HttpOnly`, `SameSite=Strict`, xoay vòng & thu hồi họ token), RBAC 5 vai trò (`guest`, `customer`, `staff`, `manager`, `admin`), `scopeToCinema`.
- Quản lý danh mục: Cụm rạp, phòng chiếu, sơ đồ ghế, thể loại, phim, bảng giá, combo bắp nước, suất chiếu.
- Đặt vé & vận hành: Giữ ghế tạm thời (chống trùng ghế ở mức CSDL), tạo đơn đặt vé, tra cứu/hủy vé bằng mã đặt chỗ, check-in soát vé.
- SSR trang chia sẻ: `GET /share/movies/:id` xuất HTML có thẻ Open Graph phục vụ chia sẻ mạng xã hội.
- Tài liệu API tự động: OpenAPI 3.1 / Swagger UI.

## 2. Endpoints hiện có
- `GET /health` — Kiểm tra tình trạng hoạt động của dịch vụ.
- `GET /share/movies/:id` — Trang SSR Open Graph cho liên kết chia sẻ phim.

*(Các nhóm endpoint `/api/v1/auth/*`, `/api/v1/movies/*`, `/api/v1/showtimes/*`, `/api/v1/bookings/*` sẽ được bổ sung theo lộ trình Sprint).*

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
