# Cinema Ticket Booking System 🎬🎟️

Hệ thống đặt vé xem phim trực tuyến cho chuỗi rạp chiếu phim tại Việt Nam. Đồ án môn học Phát triển ứng dụng Web.

---

## 🏛️ Kiến trúc hệ thống (SOA)

Hệ thống được tổ chức theo mô hình **Monorepo** với kiến trúc hướng dịch vụ (Service-Oriented Architecture):

- **`apps/web`**: Single Page Application (SPA) xây dựng bằng **React 19**, **Vite**, **Tailwind CSS 4**, **React Router 8 (Data Router)**, và **TanStack Query 5**.
- **`services/api`** (Port `4001`): Dịch vụ lõi (Core API) quản lý rạp, phòng chiếu, phim, lịch chiếu, ghế, tài khoản người dùng, xác thực JWT/Refresh token và endpoint SSR cho trang chia sẻ (`GET /share/movies/:id`).
- **`services/payment-api`** (Port `4002`): Dịch vụ giả lập thanh toán, xử lý webhook và chữ ký số HMAC.
- **`services/notification-api`** (Port `4003`): Gửi vé điện tử mã QR, thông báo qua email sử dụng Mailpit giả lập.
- **`packages/shared`**: Khai báo enum vai trò, DTOs và Zod 4 schemas dùng chung giữa Frontend và các Backend services.
- **`docker`**: Docker Compose orchestrating PostgreSQL 17, Mailpit và toàn bộ các dịch vụ khi chạy local stack.

---

## 🌐 Triển khai trực tuyến (Live Cloud Demo)

- **Front-end (Vercel):** https://cinema-ticket-booking-system-qxnr.vercel.app
- **Core API & Swagger UI (Render):** https://cinema-core-api.onrender.com / https://cinema-core-api.onrender.com/api/docs
- **Payment API (Render):** https://cinema-payment-api.onrender.com/health
- **Notification API (Render):** https://cinema-notification-api.onrender.com/health

---

## ⚙️ Yêu cầu môi trường (Prerequisites)

- **Node.js**: Phiên bản `22.x LTS` trở lên (`node -v`)
- **npm**: Phiên bản `10.x` trở lên
- **Docker & Docker Compose**: Để chạy PostgreSQL 17 và Mailpit

---

## 🚀 Hướng dẫn cài đặt & Khởi chạy (Quickstart)

### 1. Chuẩn bị biến môi trường
Sao chép file `.env.example` thành `.env`:
```bash
cp .env.example .env
```

### 2. Cài đặt toàn bộ dependencies (Monorepo)
Tại thư mục gốc dự án:
```bash
npm install
```

### 3. Khởi chạy hệ thống (chọn 1 trong 2 cách)

#### Cách A: Chạy trọn bộ bằng Docker Compose (khuyên dùng để demo / E2E)
Khởi động PostgreSQL 17, Mailpit, 3 Backend services và Web Nginx (tự động chạy migration & seed nếu CSDL trống):
```bash
npm run docker:up
# Dừng toàn bộ container: npm run docker:down
```
- **Web App (Nginx Docker):** `http://localhost:3000`
- **Mailpit Web UI:** `http://localhost:8025`

#### Cách B: Chạy phát triển trên máy host (Hot Reload)
1. Chỉ bật PostgreSQL 17 và Mailpit bằng Docker (tránh đụng cổng `4001/4002/4003`):
   ```bash
   docker compose up -d postgres mailpit
   ```
   - **Postgres:** `localhost:5432` (Tự động khởi tạo 3 CSDL: `cinema_core`, `cinema_payment`, `cinema_notification`)
   - **Mailpit Web UI:** `http://localhost:8025` (Xem các email gửi đi)

2. Chạy migration & seed dữ liệu mẫu:
   ```bash
   npm run migrate:latest --workspace=@cinema/api
   npm run seed:run --workspace=@cinema/api
   npm run migrate:latest --workspace=@cinema/payment-api
   npm run seed:run --workspace=@cinema/payment-api
   npm run migrate:latest --workspace=@cinema/notification-api
   ```

3. Để gửi email thử qua Nodemailer sau khi Mailpit khởi động:
   ```bash
   npm run mail:smoke --workspace=@cinema/notification-api
   ```
   Mở [Mailpit Web UI](http://localhost:8025) và chọn thư **[Kh1.2] Kiểm tra SMTP Cinema Ticket**. Khi chạy Node trên máy host, SMTP mặc định là `localhost:1025`. Trong Docker Compose, Notification API dùng `mailpit:1025`.

4. Chạy song song cả Front-end và 3 Back-end services:
   ```bash
   npm run dev
   ```
   Hoặc chạy riêng lẻ từng dịch vụ khi cần:
   ```bash
   npm run dev:web           # Chạy riêng React SPA (http://localhost:5173)
   npm run dev:api           # Chạy riêng Dịch vụ lõi (http://localhost:4001)
   npm run dev:payment       # Chạy riêng Payment API (http://localhost:4002)
   npm run dev:notification  # Chạy riêng Notification API (http://localhost:4003)
   ```

---

## 🧪 Kiểm thử (Testing) & Kiểm tra độ bao phủ (Coverage)

```bash
# Chạy toàn bộ unit test & integration test trong toàn repo
npm test

# Chạy kiểm tra độ bao phủ mã nguồn (Coverage >= 60% cho services/api)
npm run test:coverage

# Chạy linter kiểm tra cú pháp và chất lượng mã nguồn
npm run lint

# Kiểm tra bảo mật các gói phụ thuộc
npm audit
```

Kiểm thử SMTP của Notification API dùng Mailpit. GitHub Actions tự cấp
container và cổng kiểm thử. Để chạy tại máy local, dùng cấu hình Compose mặc định:

```bash
docker compose up -d mailpit
MAILPIT_TEST_HTTP_PORT=8025 npm run test:coverage --workspace=@cinema/notification-api
```

Trên PowerShell, đặt `$env:MAILPIT_TEST_HTTP_PORT = '8025'` trước khi chạy lệnh
`npm`. Dùng `MAILPIT_TEST_SMTP_PORT` nếu cổng SMTP của Mailpit khác `1025`.

---

## 📋 Danh sách cổng & Dịch vụ

| Dịch vụ | Cổng (Port) | Địa chỉ cục bộ | Mô tả |
| :--- | :--- | :--- | :--- |
| **Web SPA (Dev)** | `5173` | http://localhost:5173 | Giao diện khách hàng và quản trị (Vite dev server) |
| **Web (Docker)** | `3000` | http://localhost:3000 | Giao diện production phục vụ qua Nginx trong Docker |
| **API (Lõi)** | `4001` | http://localhost:4001/health | Nghiệp vụ chính, Xác thực & SSR share |
| **Payment API** | `4002` | http://localhost:4002/health | Giả lập cổng thanh toán |
| **Notification API** | `4003` | http://localhost:4003/health | Gửi mail vé QR |
| **PostgreSQL 17** | `5432` | localhost:5432 | 3 Database độc lập |
| **Mailpit Web** | `8025` | http://localhost:8025 | Hộp thư giả lập cho email |
| **Mailpit SMTP** | `1025` | localhost:1025 | Cổng SMTP gửi email |

---

## 🔒 Quy ước Git & Phân công
- Mọi thành viên tạo nhánh từ `dev` theo cú pháp: `feature/<tên-tính-năng>` hoặc `fix/<tên-lỗi>`.
- Tuân thủ quy tắc Conventional Commits: `feat:`, `fix:`, `test:`, `docs:`, `chore:`.
- Tạo Pull Request vào nhánh `dev`, hệ thống CI (`.github/workflows/ci.yml`) sẽ tự động chạy kiểm thử trước khi merge.

---

## 👤 Tài khoản Demo (Dữ liệu mẫu Seed)

Sau khi chạy `npm run migrate:latest --workspace=@cinema/api` và `npm run seed:run --workspace=@cinema/api`, mật khẩu mặc định cho tất cả tài khoản demo là `Cinema@2026`:

| Vai trò | Email | Phạm vi |
| :--- | :--- | :--- |
| **Admin** | `admin@cinema.vn` | Toàn hệ thống |
| **Manager** | `manager.hcm@cinema.vn` | Cụm rạp CinemaHub Nguyễn Văn Cừ |
| **Staff** | `staff.hcm@cinema.vn` | Cụm rạp CinemaHub Nguyễn Văn Cừ (Soát vé) |
| **Customer** | `customer@cinema.vn` | Khách hàng thành viên |
