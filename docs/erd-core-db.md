# Thiết kế Cơ sở dữ liệu Core (`cinema_core`)

Tài liệu mô tả sơ đồ thực thể kết hợp (ERD), cấu trúc bảng, ràng buộc toàn vẹn (constraints) và chỉ mục (indexes) cho dịch vụ lõi `services/api` trên PostgreSQL 17.

---

## 1. Sơ đồ ERD (Mermaid)

```mermaid
erDiagram
    cinemas ||--o{ users : "assigns staff/manager"
    cinemas ||--o{ rooms : "contains"
    cinemas ||--o{ showtimes : "hosts"
    cinemas ||--o{ bookings : "belongs to"

    users ||--o{ refresh_tokens : "owns"
    users ||--o{ email_verification_tokens : "requests"
    users ||--o{ bookings : "places (optional)"
    users ||--o{ bookings : "checks in"

    rooms ||--o{ seats : "has layout"
    rooms ||--o{ showtimes : "screens"

    genres ||--o{ movie_genres : "categorizes"
    movies ||--o{ movie_genres : "has"
    movies ||--o{ showtimes : "scheduled in"

    showtimes ||--o{ bookings : "receives"
    showtimes ||--o{ booking_seats : "locks/books"

    bookings ||--o{ booking_seats : "includes"
    bookings ||--o{ booking_concessions : "includes"
    seats ||--o{ booking_seats : "reserved as"
    concessions ||--o{ booking_concessions : "ordered in"
```

---

## 2. Mô tả chi tiết các bảng, ràng buộc và chỉ mục

### Nhóm 1: Cụm rạp, Người dùng & Xác thực
| Bảng | Mục đích | Ràng buộc chính | Chỉ mục (Indexes) |
| :--- | :--- | :--- | :--- |
| `cinemas` | Cụm rạp chiếu phim | PK `id` (UUID), UNIQUE `slug` | `(city)`, `(is_active)` |
| `users` | Tài khoản (`customer`, `staff`, `manager`, `admin`) | PK `id`, UNIQUE `email`, FK `cinema_id -> cinemas.id`, CHECK `role`, CHECK `status` (`active`, `locked`) | `(role)`, `(cinema_id)`, `(status)` |
| `refresh_tokens` | Lưu hash refresh token theo họ (`family_id`) | PK `id`, UNIQUE `token_hash`, FK `user_id -> users.id`, self-FK `replaced_by_id` | `(user_id)`, `(family_id)`, `(expires_at)` |
| `email_verification_tokens` | Token xác thực email / quên mật khẩu | PK `id`, UNIQUE `token_hash`, FK `user_id -> users.id`, CHECK `purpose` | `(user_id, purpose)` |

### Nhóm 2: Phòng chiếu & Sơ đồ ghế
| Bảng | Mục đích | Ràng buộc chính | Chỉ mục (Indexes) |
| :--- | :--- | :--- | :--- |
| `rooms` | Phòng chiếu trong từng cụm rạp | PK `id`, FK `cinema_id -> cinemas.id`, UNIQUE `(cinema_id, name)`, CHECK `format` (`2D`, `3D`, `IMAX`) | `(cinema_id, is_active)`, `(format)` |
| `seats` | Danh sách ghế trong phòng | PK `id`, FK `room_id -> rooms.id`, UNIQUE `(room_id, row_label, seat_number)`, UNIQUE `(room_id, seat_code)`, CHECK `seat_type` (`standard`, `vip`, `couple`) | `(room_id, seat_type)` |

### Nhóm 3: Phim, Thể loại, Bảng giá & Suất chiếu
| Bảng | Mục đích | Ràng buộc chính | Chỉ mục (Indexes) |
| :--- | :--- | :--- | :--- |
| `genres` | Thể loại phim | PK `id`, UNIQUE `name`, UNIQUE `slug` | — |
| `movies` | Thông tin phim chiếu rạp | PK `id`, UNIQUE `slug`, CHECK `duration_minutes > 0`, CHECK `age_rating`, CHECK `status` | `(status, release_date)`, `(title)` |
| `movie_genres` | Bảng nối N-N giữa phim và thể loại | PK `(movie_id, genre_id)`, FK `movie_id`, FK `genre_id` | — |
| `pricing_rules` | Bảng giá vé theo định dạng, loại ghế, loại ngày | PK `id`, UNIQUE `(format, seat_type, day_type)`, CHECK `price_vnd > 0` | `(is_active)` |
| `showtimes` | Lịch chiếu phim cụ thể | PK `id`, FK `movie_id`, `room_id`, `cinema_id`, CHECK `ends_at > starts_at`, CHECK `status` (`on_sale`, `started`, `completed`, `cancelled`) | `(movie_id, starts_at)`, `(cinema_id, starts_at)`, `(room_id, starts_at)`, `(status, format, starts_at)` |

### Nhóm 4: Bắp nước & Đặt vé
| Bảng | Mục đích | Ràng buộc chính | Chỉ mục (Indexes) |
| :--- | :--- | :--- | :--- |
| `concessions` | Combo bắp nước bán kèm | PK `id`, CHECK `price_vnd >= 0` | `(is_active)` |
| `bookings` | Đơn đặt vé (hỗ trợ Guest & Customer) | PK `id`, UNIQUE `booking_code`, FK `showtime_id`, `cinema_id`, `user_id` (nullable), `checked_in_by` (nullable) | `(booking_code)`, `(user_id, created_at)`, `(showtime_id, status)`, `(cinema_id, status)`, `(hold_expires_at)` |
| `booking_seats` | Chi tiết ghế đã giữ/đặt theo suất | PK `id`, FK `booking_id`, `showtime_id`, `seat_id`, **Partial Unique Index** `(showtime_id, seat_id) WHERE status IN ('held', 'booked')` chống trùng ghế | `(booking_id)`, `(showtime_id, status)` |
| `booking_concessions` | Chi tiết combo bắp nước trong đơn | PK `id`, FK `booking_id`, `concession_id`, CHECK `quantity > 0` | `(booking_id)` |

---

## 3. Quy ước thiết kế & An toàn dữ liệu
- **Múi giờ**: Mọi cột thời gian sử dụng `timestamptz` (`useTz: true`), phiên kết nối PostgreSQL thiết lập `SET TIME ZONE 'Asia/Ho_Chi_Minh'`.
- **Tiền tệ**: Lưu dưới dạng số nguyên `integer` tính theo đơn vị **VND** (ví dụ `95000` tương ứng `95.000 đ`), tránh sai số dấu phẩy động.
- **Chống DoS**: Pool kết nối Knex cấu hình `statement_timeout = 5000` (5 giây) cho mỗi kết nối được tạo.
- **Chống đặt trùng ghế (Race Condition)**: Bảng `booking_seats` sử dụng Partial Unique Index trên `(showtime_id, seat_id)` khi `status IN ('held', 'booked')`, đảm bảo ở tầng CSDL không bao giờ xảy ra 2 giao dịch giữ/mua cùng 1 ghế trong 1 suất chiếu.
