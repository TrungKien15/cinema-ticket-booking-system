# Báo Cáo Kỹ Thuật Tổng Hợp Đồ Án — Hệ Thống Đặt Vé Xem Phim Trực Tuyến (SOA)

- **Mã học phần:** Phát triển ứng dụng Web — Đồ án nhóm 5 thành viên
- **Phiên bản tài liệu:** K3.4 (Tổng hợp toàn hệ thống)
- **Tài liệu PDF xuất bản:** [Cinema_Ticket_Booking_Technical_Report.pdf](./Cinema_Ticket_Booking_Technical_Report.pdf)

---

## 1. Thành Viên Nhóm & Phân Công Phụ Trách

| STT | Họ và tên | MSSV | Vai trò chính |
| :---: | :--- | :---: | :--- |
| 1 | **Trần Trung Kiên** | `24120079` | Trưởng nhóm • Kiến trúc sư hệ thống • Dịch vụ Lõi (`services/api`), Auth & RBAC, Booking Transaction, OpenAPI, Security & Cloud Deploy |
| 2 | **Nguyễn Hoàng Nhật** | `24120110` | Kỹ sư Backend • Payment API (`services/payment-api`), Bảo mật Giao dịch S2S, Webhook Outbox/HMAC, Hoàn tiền, Autocannon & `EXPLAIN ANALYZE` |
| 3 | **Trần Hoài Bảo Khang** | `24120069` | Kỹ sư Backend • Notification API (`services/notification-api`), Mã QR Vé điện tử, Mẫu Email Responsive & Kiểm thử Mailpit |
| 4 | **Nguyễn Công Nguyên** | `24120106` | Kỹ sư Front-end • Ứng dụng Khách hàng (`apps/web`), Luồng Flux Đặt vé 4 bước, Sơ đồ ghế, Tối ưu Hiệu năng & Lighthouse |
| 5 | **Hoàng Trọng Nghĩa** | `24120103` | Kỹ sư Front-end • Giao diện Auth, Portal Quản trị & Staff Check-in, Dashboard Doanh thu (Recharts), E2E Playwright & Video Demo |

---

## 2. Kiến Trúc Tổng Thể Hướng Dịch Vụ (SOA)

Hệ thống được tổ chức dạng **Monorepo** (`npm workspaces`, Node.js `>= 22`, `"type": "module"`) gồm 5 workspace độc lập: `apps/web`, `services/api`, `services/payment-api`, `services/notification-api` và `packages/shared`. Theo nguyên tắc SOA, **mỗi microservice sở hữu CSDL PostgreSQL 17 riêng biệt** (`cinema_core`, `cinema_payment`, `cinema_notification`), tuyệt đối không truy cập chéo DB của dịch vụ khác.

```mermaid
flowchart LR
    Client["Khách hàng / Nhân viên / Quản trị<br/>(apps/web — React 19 SPA :5173 / Vercel)"]
    Bot["Mạng xã hội / Crawler<br/>(OG Metadata)"]

    subgraph CoreTier["Dịch vụ Lõi (services/api :4001 / Render)"]
      CoreAPI["Core API (Express 5 + Knex 3 + OpenAPI 3.1)<br/>Auth, RBAC, Catalog, Seat Lock, Booking, Check-in, Revenue"]
      ShareSSR["SSR Share Endpoint<br/>GET /share/movies/:id"]
      CoreDB[("PostgreSQL 17<br/>cinema_core")]
    end

    subgraph PayTier["Dịch vụ Thanh toán (services/payment-api :4002 / Render)"]
      PayAPI["Payment API (Express 5)<br/>Intent, Attempt, Outbox Worker, Refund"]
      PayDB[("PostgreSQL 17<br/>cinema_payment")]
    end

    subgraph NotiTier["Dịch vụ Thông báo (services/notification-api :4003 / Render)"]
      NotiAPI["Notification API (Express 5 + Nodemailer)<br/>QR PNG (CID), Verify Email, Ticket, Cancellation"]
      NotiDB[("PostgreSQL 17<br/>cinema_notification")]
      SMTP["Mailpit (SMTP :1025 / UI :8025)<br/>hoặc Cloud SMTP"]
    end

    Shared["@cinema/shared<br/>(Zod 4 Schemas, Roles, Constants, Network Utils)"]

    Client -- "HTTP/JSON + Bearer JWT<br/>HttpOnly Refresh Cookie" --> CoreAPI
    Client -- "Attempt thanh toán giả lập" --> PayAPI
    Bot -- "GET /share/movies/:id" --> ShareSSR
    CoreAPI --- CoreDB
    ShareSSR --- CoreDB
    CoreAPI -- "X-Internal-Api-Key + Ed25519 JWT (60s)" --> PayAPI
    PayAPI -- "Webhook Outbox + HMAC-SHA256 + Timestamp" --> CoreAPI
    CoreAPI -- "X-Internal-Api-Key (fail-safe)" --> NotiAPI
    PayAPI --- PayDB
    NotiAPI --- NotiDB
    NotiAPI --> SMTP
    Shared -.-> Client
    Shared -.-> CoreAPI
    Shared -.-> PayAPI
    Shared -.-> NotiAPI
```

### Quy ước kỹ thuật xuyên suốt
- **Schema & Hợp đồng dùng chung (`@cinema/shared`):** Chia sẻ schema Zod 4, hằng số vai trò (`guest`, `customer`, `staff`, `manager`, `admin`), chính sách hoàn tiền và cấu hình mạng giữa FE và 3 BE services.
- **SSR đúng phạm vi Mục 2.3:** Ứng dụng chính là React SPA; chỉ riêng `GET /share/movies/:id` trên `services/api` thực hiện Server-Side Rendering trả thẻ Open Graph an toàn (escape HTML) rồi chuyển hướng về SPA.
- **Múi giờ & Tiền tệ:** Lưu DB ở dạng `timestamptz` (`Asia/Ho_Chi_Minh`) và số nguyên `integer` (VND); hiển thị bằng `Intl` trên FE và Email.

---

## 3. Thiết Kế Cơ Sở Dữ Liệu Độc Lập Theo Dịch Vụ

1. **`cinema_core` (`services/api` — 14 bảng):** Xem chi tiết tại [erd-core-db.md](./erd-core-db.md).
   - Nhóm rạp & phân quyền: `cinemas`, `users`, `refresh_tokens` (rotation theo `family_id`, lưu SHA-256), `email_verification_tokens`.
   - Nhóm phòng chiếu & lịch chiếu: `rooms`, `seats`, `genres`, `movies`, `movie_genres`, `pricing_rules`, `showtimes`.
   - Nhóm đặt vé & đồng bộ: `concessions`, `bookings`, `booking_seats` (Partial Unique Index `(showtime_id, seat_id) WHERE status IN ('held', 'booked')` chống đặt trùng ghế), `booking_concessions`, `processed_webhook_events` (idempotency webhook).
2. **`cinema_payment` (`services/payment-api` — 4 bảng):**
   - `payments` (`booking_id UNIQUE`), `payment_transactions` (`(payment_id, attempt_id)` unique + partial unique index cho charge/refund thành công), `refund_requests` (`(payment_id, refund_request_id)` unique), `payment_webhook_outbox` (`WHERE delivered_at IS NULL AND failed_at IS NULL`).
3. **`cinema_notification` (`services/notification-api` — 3 bảng):**
   - `templates` (`ticket_confirmation`, `account_verification`, `ticket_cancellation`), `notifications`, `email_logs`.

---

## 4. Các Luồng Nghiệp Vụ Trọng Tâm

1. **Quản trị Hệ thống & Lập Lịch Chiếu:** Admin/Manager CRUD cụm rạp, phòng chiếu, sơ đồ ghế (thường/VIP/đôi), phim, bảng giá; Manager chỉ thao tác trong rạp được gán (`scopeToCinema`), không trùng khung giờ phòng chiếu (`showtimes`).
2. **Đặt vé Flux 4 bước & Khóa ghế TTL 10 phút:**
   - Chọn ghế (`SeatMap` kèm luật tránh ghế lẻ theo cụm/hàng và đồng bộ polling + `serverTime` offset) → giữ ghế tạm 10 phút trên `cinema_core`.
   - Chọn combo bắp nước (`ComboSelectionStep`) → Nhập thông tin Guest/Customer (`CheckoutStep` dùng `react-hook-form` + `zod`) → `POST /api/v1/bookings` tạo đơn, lưu snapshot vé và gọi Payment Intent (`Idempotency-Key`).
3. **Thanh toán Giả lập, Outbox Webhook & Hủy vé/Hoàn tiền:**
   - Khách chọn kết quả giả lập trong phiên 15 phút → Payment API ghi nhận giao dịch và đẩy sự kiện vào `payment_webhook_outbox` → Worker dùng `FOR UPDATE SKIP LOCKED` gửi webhook ký HMAC-SHA256 kèm backoff mũ → Core API xác nhận đơn (`confirmed`), tạo chữ ký QR HMAC và kích hoạt Notification API gửi email vé.
   - Hủy vé tuân thủ chính sách hoàn tiền `100%` / `50%` / `0%`, giải phóng ghế trong `cinema_core`, gọi hoàn tiền idempotent sang Payment API và gửi email xác nhận hoàn tiền qua Notification API.
4. **Soát vé Nhân viên & Dashboard Doanh thu:**
   - `POST /api/v1/staff/check-in`: xác thực RBAC + `scopeToCinema`, khóa hàng đơn bằng `FOR UPDATE OF b` (tránh lỗi Postgres với `LEFT JOIN users`), kiểm tra chữ ký HMAC-SHA256 `verificationToken` trên mã QR, chặn check-in trùng (`409 ALREADY_CHECKED_IN`).
   - `GET /api/v1/admin/reports/revenue`: tổng hợp doanh thu vé/combo, doanh thu theo phim, theo rạp và tỷ lệ lấp đầy phòng chiếu cho Recharts Dashboard.

---

## 5. Rà Soát Bảo Mật Toàn Diện (Mục 3.1)

Chi tiết kiểm chứng nguồn tại [security-audit-k33.md](./security-audit-k33.md) và [performance-security-report-nhat.md](./performance-security-report-nhat.md):
- **CORS Whitelist:** `parseAllowedOrigins()` từ chối wildcard `*`, trả `403 ORIGIN_DENIED` với origin lạ.
- **Anti-DoS & Rate Limit:** `300 req/phút` toàn cục; `20 req/phút` cho `/auth/*`, `/bookings/lookup`, `/bookings/cancel-by-code`; `30 req/phút` cho giữ ghế, tạo đơn, thanh toán; giới hạn payload (`64kb` Core/Notification, `16kb` Payment); `pageSize <= 100`.
- **Bảo vệ DB & Timeout:** Mọi pool Knex chạy `SET statement_timeout = 5000`; các lời gọi HTTP S2S dùng `AbortSignal.timeout` (`5000ms` Payment, `3000ms` Notification).
- **Bảo mật Token & Che dữ liệu nhạy cảm:** Access Token JWT giữ trong RAM FE, Refresh Token cookie `HttpOnly` giới hạn `/api/v1/auth` kèm kiểm tra `Origin`/`Referer`; `Cache-Control: no-store` cho endpoint nhạy cảm; Pino redact các header xác thực; mọi phản hồi lỗi chuẩn hóa không lộ stack trace.
- **Bảo mật S2S 3 lớp:** `X-Internal-Api-Key` (`timingSafeEqual(sha256(...))`) + Ed25519 JWT ngắn hạn `<= 60s` có `scope` riêng + Webhook HMAC-SHA256 chống replay `±300s` & `processed_webhook_events`.
- **Chống SQLi / XSS / IDOR:** Tham số hóa Knex + whitelist `sortBy`; `escapeHtml` trên SSR và Email HTML; `scopeToCinema` + RBAC 5 vai trò trả `404` chống dò ID.

---

## 6. Kết Quả Kiểm Thử & Độ Bao Phủ Mã Nguồn (Mục 3.2)

### 6.1. Độ bao phủ mã nguồn `services/api` (`npm run test:coverage --workspace=@cinema/api`)
- **Trạng thái suite:** `23/24` file test pass, `123/129` tests pass (1 file integration `tests/showtime-scheduling.integration.test.js` với `6` tests skip khi không chạy PostgreSQL cục bộ).
- **Độ bao phủ V8 trên toàn `services/api/src`:**
  - **Statements:** **89.50%** *(yêu cầu >= 60%)*
  - **Branches:** **78.48%**
  - **Functions:** **94.33%**
  - **Lines:** **91.14%**

### 6.2. Tổng hợp kiểm thử các Workspace khác & Quality Gates
- **`npm run lint` (`oxlint`):** `0 warnings, 0 errors`.
- **`npm audit --audit-level=high`:** `0 vulnerabilities`.
- **`apps/web`:** `33/33` files pass, `272/272` tests pass (`Vitest` + `React Testing Library`), production `vite build` thành công.
- **`@cinema/payment-api`:** `8/8` files pass, `72/72` tests pass trên PostgreSQL 17 CI (`service-token`, `webhook-sender`, `create-intent`, `payment-attempts`, `payment-refunds`, `webhook-outbox`, `db-schema`, `health`).
- **`@cinema/notification-api`:** `9/9` files pass (`72 passed | 2 skipped (74)` ở máy Windows không bật Mailpit; đạt full pass trên CI kèm `axllent/mailpit` và `93.98%` Line Coverage trước `Kh3.3`), cộng thêm benchmark `Kh3.3` gửi hàng loạt `25/25` vé QR hợp lệ (`9,48 vé/giây`, SHA-256 + giải mã `jsqr` pass `100%`).
- **`@cinema/shared`:** `3/3` files pass, `22/22` tests pass.
- **Playwright E2E (`feature/e2e-playwright`):** Đã chuẩn bị 5 bộ kịch bản E2E chạy trên Docker Compose (`01-system-setup` đến `05-showtime-operations`).

---

## 7. Hiệu Năng API, Tối Ưu CSDL & Front-end (Mục 3.3 & Ng3.4)

### 7.1. Đo tải Autocannon (`N3.2` — Node `v26.15.0`, `linux x64`)
| Endpoint | Kết nối | Tổng Req | RPS TB | Avg (ms) | p99 (ms) | Ngưỡng mục tiêu |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `GET /api/v1/showtimes?page=1&pageSize=20` | 10 | 5.909 | 590,9 | 16,45 | 32 | **PASS** (`< 200ms`) |
| `GET /api/v1/showtimes/:id/seats` | 10 | 5.013 | 501,3 | 19,47 | 33 | **PASS** (`< 100ms`) |
| `POST /api/v1/payments/create-intent` | 5 | 25 | 25,0 | 25,40 | 104 | **PASS** (`25/25 2xx`) |
| DoS Burst `POST /api/v1/payments/create-intent` | 5 | 40 | 40,0 | 6,15 | 21 | **PASS** (`30x 201 + 10x 429`) |

### 7.2. Phân tích `EXPLAIN (ANALYZE, BUFFERS)` PostgreSQL 17 (`N3.3`)
Chạy trong transaction `BEGIN ... ROLLBACK` với >10.000 suất chiếu, >20.000 ghế đặt/giữ, >10.000 outbox:
- Trạng thái ghế suất chiếu (`idx_booking_seats_active_unique`): `0,046 ms` vs `3,050 ms` Seq Scan (**nhanh hơn 66,30x**, giảm từ `541` xuống `9` buffer blocks).
- Hàng đợi Webhook Outbox (`payment_webhook_outbox_pending`): `0,035 ms` vs `1,152 ms` Seq Scan (**nhanh hơn 32,91x**, chỉ `3` buffer blocks).
- Lọc suất chiếu theo rạp (`idx_showtimes_cinema_starts`): `0,081 ms` vs `3,316 ms` (**nhanh hơn 40,94x**).
- Tra cứu đơn theo mã (`bookings_booking_code_unique`): `0,026 ms` vs `1,034 ms` (**nhanh hơn 39,77x**).

### 7.3. Tối ưu Front-end & Lighthouse (`Ng3.4`)
- Áp dụng Route-based Code Splitting (`createBrowserRouter` + `lazy`), Step-based `React.lazy`, tách vendor chunks (`vendor-react`, `vendor-query`, `vendor-icons`, `vendor-motion`), `loading="lazy"` và giữ kích thước tường minh chống CLS.
- Kết quả đo Lighthouse trên `vite preview`: **Performance `99/100`** (`>= 80`), **Accessibility `100/100`**, **Best Practices `96/100`**, **SEO `92/100`**, `FCP = 0.8s`, `LCP = 2.0s`, `TBT = 40ms`, `CLS = 0`.

---

## 8. Triển Khai Cloud & Đóng Gói Nộp Bài (K3.2 & K3.4)

- **Cấu hình đã sẵn sàng trên `dev`:** [render.yaml](../render.yaml) (3 Web Services + 3 PostgreSQL 17 tại Singapore), [vercel.json](../vercel.json) (SPA rewrite + security headers), [apps/web/nginx.conf](../apps/web/nginx.conf), hướng dẫn chi tiết tại [deployment-cloud.md](./deployment-cloud.md).
- **Danh mục liên kết cần điền trước khi nộp bản cuối cùng:**
  - Front-end (Vercel): `https://<your-vercel-app>.vercel.app`
  - Core API + Swagger (Render): `https://<core-service>.onrender.com` (`/api/docs`)
  - Payment API (Render): `https://<payment-service>.onrender.com/health`
  - Notification API (Render): `https://<notification-service>.onrender.com/health`
  - Video Demo (Tối đa 15 phút — 5 luồng nghiệp vụ trên Cloud): `<link-video-demo>`
