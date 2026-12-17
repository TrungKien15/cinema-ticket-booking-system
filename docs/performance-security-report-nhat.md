# Báo Cáo Bảo Mật Giao Dịch, Chống DoS & Đo Tải Hiệu Năng — N3.4

- **Phụ trách:** Nguyễn Hoàng Nhật (MSSV: `24120110`)
- **Phạm vi:** `services/payment-api`, bảo mật giao tiếp Server-to-Server (Core $\leftrightarrow$ Payment), phòng chống DoS, đo tải Autocannon (**N3.2**) và phân tích truy vấn PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` (**N3.3**) theo Mục 3.1, 3.2, 3.3 và 4.1 của đặc tả đồ án.

---

## 1. Bảo mật Giao dịch Server-to-Server (Mục 3.1 & 4.1)

Hệ thống tách biệt ba CSDL độc lập (`cinema_core`, `cinema_payment`, `cinema_notification`), không dịch vụ nào đọc/ghi trực tiếp CSDL của dịch vụ khác. Mọi lời gọi giữa `services/api` (Core) và `services/payment-api` (Payment) đều được bảo vệ theo cơ chế **phòng thủ nhiều lớp (defense-in-depth)**:

| Lớp bảo mật | Hướng gọi & Cơ chế | Chống lại rủi ro | Vị trí mã nguồn |
| :--- | :--- | :--- | :--- |
| **Internal API Key** | Header `X-Internal-Api-Key`; hash SHA-256 hai vế rồi so sánh bằng `crypto.timingSafeEqual` | Lộ khóa qua timing side-channel, truy cập trái phép API nội bộ (trả `401 UNAUTHORIZED`) | [payment-api app.js](../services/payment-api/src/app.js), [internal-auth.js](../services/api/src/middlewares/internal-auth.js) |
| **Ed25519 Service Token** | Header `Authorization: Bearer <JWT>` ký bất đối xứng `EdDSA` (`Ed25519`), bắt buộc `typ: 'JWT'`, `iss: 'cinema-api'`, `aud: 'cinema-payment-api'`, `exp - iat <= 60s`, và kiểm tra `scope` riêng từng endpoint (`payments:create-intent`, `payments:attempts:write`, `payments:refunds:write`) | Giả mạo dịch vụ gọi thanh toán, dùng nhầm token giữa các service (`aud`), tái sử dụng token lâu dài (`maxTokenAge: 60s`), leo thang đặc quyền (`403 INSUFFICIENT_SERVICE_SCOPE`); trả `503` nếu thiếu public key cấu hình | [service-token.js](../services/payment-api/src/auth/service-token.js), [payment-service-token.js](../packages/shared/src/constants/payment-service-token.js), [payment-client.js](../services/api/src/bookings/payment-client.js) |
| **Webhook ký HMAC-SHA256 + Outbox** | Payment ký `HMAC-SHA256(secret, "${timestamp}.${rawBody}")` qua `X-Webhook-Signature`, gửi kèm `X-Webhook-Timestamp` và `X-Webhook-Event-Id`. Core kiểm tra sai lệch thời gian `<= 300s`, verify chữ ký bằng `timingSafeEqual`, chặn trùng lặp ở DB bằng `processed_webhook_events` (`ON CONFLICT DO NOTHING`) | Giả mạo webhook (`401`), tấn công phát lại (`EXPIRED_WEBHOOK_TIMESTAMP`), double-processing khi retry; Worker Payment dùng `FOR UPDATE SKIP LOCKED` + backoff mũ (`min(300, 2^attempts)s`) và `redirect: 'error'` | [sender.js](../services/payment-api/src/webhooks/sender.js), [outbox.js](../services/payment-api/src/webhooks/outbox.js), [payment-webhook.service.js](../services/api/src/webhooks/payment-webhook.service.js) |
| **Idempotency giao dịch & hoàn tiền** | `createPaymentIntent` dùng `ON CONFLICT (booking_id) DO NOTHING`; `createPaymentAttempt` dùng unique `(payment_id, attempt_id)` + partial unique index cho charge thành công; `createPaymentRefund` dùng unique `(payment_id, refund_request_id)` + partial unique index cho refund thành công | Tạo trùng phiên thanh toán, trừ tiền hai lần hoặc hoàn tiền vượt quá số tiền gốc (`409`) | [intent.js](../services/payment-api/src/payments/intent.js), [attempt.js](../services/payment-api/src/payments/attempt.js), [refund.js](../services/payment-api/src/payments/refund.js) |

### Kết quả kiểm thử đơn vị & tích hợp S2S (`@cinema/payment-api`)

Chạy trên PostgreSQL 17 (`PAYMENT_DATABASE_TEST_URL` trỏ tới `cinema_payment_test`) cùng toàn bộ unit tests:

- **Tổng cộng `@cinema/payment-api`:** **8/8 file test**, **72/72 test case pass** (0 skipped).
  - [service-token.test.js](../services/payment-api/tests/service-token.test.js) (14 tests): xác minh thiếu token (`401`), thiếu `X-Internal-Api-Key` (`401`), sai signer/issuer/audience, token hết hạn, `lifetime > 60s`, `iat` ở tương lai (`401`), sai `scope` (`403`), chưa cấu hình public key (`503`, nhưng `/health` vẫn `200`).
  - [webhook-sender.test.js](../services/payment-api/tests/webhook-sender.test.js) (10 tests): vector chuẩn HMAC-SHA256, nhạy cảm từng byte body/timestamp, retry HTTP `503 -> 204`, từ chối HTTP redirect `307`, timeout `100ms` (`TimeoutError`).
  - [create-intent.test.js](../services/payment-api/tests/create-intent.test.js), [payment-attempts.test.js](../services/payment-api/tests/payment-attempts.test.js), [payment-refunds.test.js](../services/payment-api/tests/payment-refunds.test.js), [webhook-outbox.test.js](../services/payment-api/tests/webhook-outbox.test.js), [db-schema.test.js](../services/payment-api/tests/db-schema.test.js), [health.test.js](../services/payment-api/tests/health.test.js): kiểm thử đầy đủ vòng đời intent $\rightarrow$ attempt $\rightarrow$ outbox $\rightarrow$ refund idempotent trên PostgreSQL 17.

---

## 2. Phòng chống Từ chối Dịch vụ (DoS) & Bảo vệ Dữ liệu Payment API

| Biện pháp | Cấu hình thực tế | Mã lỗi / Hành vi kiểm chứng | Vị trí |
| :--- | :--- | :--- | :--- |
| **Rate Limit toàn cục** | `300` request / phút / IP (`windowMs: 60_000`, `standardHeaders: 'draft-7'`) | Request thứ `301` trả `429 RATE_LIMITED` (đã test trong [create-intent.test.js](../services/payment-api/tests/create-intent.test.js)) | [payment-api app.js](../services/payment-api/src/app.js#L39-L47) |
| **Rate Limit theo route ghi** | `30` request / phút / IP cho cả 3 endpoint ghi (`/payments/create-intent`, `/payments/:transactionCode/attempts`, `/payments/:transactionCode/refunds`) đặt **trước** tầng verify token | Request thứ `31+` trả `429 RATE_LIMITED` kèm header `Retry-After`; đã chứng minh qua kịch bản Autocannon burst 40 reqs (`30x 201 + 10x 429`) | [payment-api app.js](../services/payment-api/src/app.js#L78-L89) |
| **Giới hạn Body Payload** | `express.json({ limit: '16kb', inflate: false })` | Payload vượt `16 KiB` trả `413 PAYLOAD_TOO_LARGE`; body nén hoặc sai charset trả `415 UNSUPPORTED_ENCODING` | [payment-api app.js](../services/payment-api/src/app.js#L87) |
| **Giới hạn phân trang** | `pageSize` ép kiểu số nguyên dương, tối đa `<= 100` (`z.coerce.number().int().positive().max(100).default(20)`) | Ngăn truy vấn trả hàng vạn bản ghi làm nghẽn DB và bộ nhớ | [common.js](../packages/shared/src/schemas/common.js#L5) |
| **Timeout CSDL & HTTP S2S** | Knex pool chạy `SET statement_timeout = 5000` qua `afterCreate`; lời gọi HTTP Core $\rightarrow$ Payment và Payment webhook đều gắn `AbortSignal.timeout(5000)` (Notification là `3000ms`) | Ngăn slow-query và kết nối treo giữ nghẽn pool | [payment-api knexfile.js](../services/payment-api/knexfile.js#L9-L11), [api knexfile.js](../services/api/knexfile.js#L3-L7), [payment-client.js](../services/api/src/bookings/payment-client.js#L40) |
| **Hardening HTTP & Che log** | `helmet()`, `cors()` theo whitelist (`403 ORIGIN_DENIED`), `Cache-Control: no-store` trên route thanh toán, error handler chỉ trả mã lỗi chuẩn và chỉ log `{ errorCode, errorType }` + `X-Request-Id` | Không lộ stack trace, thông điệp DB thô hay `Authorization` header trong response/log | [payment-api app.js](../services/payment-api/src/app.js#L164-L220) |

---

## 3. Kết quả Đo tải Hiệu năng với Autocannon (N3.2)

- **Công cụ & Cách đo:** Script tái lập tại [benchmark-autocannon.mjs](../scripts/perf/benchmark-autocannon.mjs) (`npm run perf:autocannon`), chạy trực tiếp trên Express app của `services/api` (tắt rate limit khi đo throughput thuần để đánh giá năng lực xử lý thực của API + PostgreSQL) và `services/payment-api` (bật đầy đủ `X-Internal-Api-Key`, Ed25519 JWT và rate limiter) kết nối PostgreSQL 17.
- **Dữ liệu kết quả chi tiết:** [autocannon-results.json](./perf/autocannon-results.json) (Node `v26.15.0`, `linux x64`).

| Kịch bản | Endpoint | Conns | Tổng req | RPS TB | Avg (ms) | p50 (ms) | p97.5 (ms) | p99 (ms) | 2xx | 429 | Lỗi | Ngưỡng mục tiêu |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| **Lịch chiếu** | `GET /api/v1/showtimes?page=1&pageSize=20` | 10 | 5.909 | 590,9 | 16,45 | 16 | 27 | 32 | 5.909 | 0 | 0 | **PASS** (`< 200ms`) |
| **Trạng thái ghế** | `GET /api/v1/showtimes/66666666-6666-4666-8666-666666666603/seats` | 10 | 5.013 | 501,3 | 19,47 | 19 | 30 | 33 | 5.013 | 0 | 0 | **PASS** (`< 100ms`) |
| **Tạo Payment Intent** | `POST /api/v1/payments/create-intent` | 5 | 25 | 25 | 25,40 | 7 | 104 | 104 | 25 | 0 | 0 | **PASS** (`25/25 2xx`) |
| **Kiểm thử DoS Burst** | `POST /api/v1/payments/create-intent` | 5 | 40 | 40 | 6,15 | 5 | 21 | 21 | 30 | 10 | 0 | **PASS** (`30x 201 + 10x 429`) |

**Nhận xét:**
- API danh sách lịch chiếu đạt trung bình **16,45 ms** (`p99 = 32 ms`), thấp hơn ngưỡng `< 200 ms` hơn 12 lần với thông lượng **590,9 req/s**.
- API sơ đồ & trạng thái ghế đạt trung bình **19,47 ms** (`p99 = 33 ms`), thấp hơn ngưỡng `< 100 ms` hơn 5 lần với thông lượng **501,3 req/s**.
- Trong kịch bản DoS Burst (40 request đồng thời với 5 kết nối), đúng **30** request đầu tiên hợp lệ (`201`) và **10** request vượt ngưỡng bị chặn tức thì với mã `429 RATE_LIMITED` (độ trễ TB giảm xuống `6,15 ms` do rate-limit chặn trước khi truy vấn DB).

---

## 4. Phân tích `EXPLAIN (ANALYZE, BUFFERS)` & Hiệu quả Đánh Index (N3.3)

- **Cách đo:** Script [explain-analyze.mjs](../scripts/perf/explain-analyze.mjs) (`npm run perf:explain`) chạy hoàn toàn trong transaction `BEGIN ... ROLLBACK` trên PostgreSQL 17, nạp dữ liệu tổng hợp quy mô lớn (`cinema_core`: +100 phòng, +10.000 ghế, +10.000 suất chiếu, +10.000 đơn đặt vé, +20.000 ghế đã đặt/giữ; `cinema_payment`: +10.000 giao dịch thanh toán, +15.000 bản ghi giao dịch, +10.000 bản ghi outbox gồm 9.950 đã gửi + 50 đang chờ), chạy `ANALYZE` rồi so sánh kế hoạch mặc định (có Index) với kế hoạch ép quét tuần tự (`enable_indexscan = off`, `enable_bitmapscan = off`, `enable_indexonlyscan = off`).
- **Toàn văn query plan & kiểm chứng ROLLBACK:** [explain-analyze-results.md](./perf/explain-analyze-results.md).

| ID | DB | Truy vấn trọng yếu | Index thực tế sử dụng | Kế hoạch (Có Index) | Có Index (ms) | Ép Seq Scan (ms) | Mức tăng tốc |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | ---: |
| **C1** | `cinema_core` | Lọc suất chiếu (`status` + `format` + `starts_at`) | `idx_showtimes_status_format_starts` | `Index Scan` | 0,080 | 1,630 | **20,38x** |
| **C2** | `cinema_core` | Lọc suất chiếu theo rạp (`cinema_id` + `starts_at`) | `idx_showtimes_cinema_starts` | `Index Scan` | 0,081 | 3,316 | **40,94x** |
| **C3** | `cinema_core` | Ghế đang giữ / đã đặt theo `showtime_id` | `idx_booking_seats_active_unique`, `bookings_pkey` | `Index Scan` (`Nested Loop`) | 0,046 | 3,050 | **66,30x** |
| **C4** | `cinema_core` | Danh sách ghế phòng chiếu (`room_id`, `is_active`) | `idx_seats_room_type` | `Bitmap Heap Scan` | 0,060 | 1,083 | **18,05x** |
| **C5** | `cinema_core` | Tra cứu đơn đặt vé theo `booking_code` | `bookings_booking_code_unique` | `Index Scan` | 0,026 | 1,034 | **39,77x** |
| **P1** | `cinema_payment` | Tra cứu phiên thanh toán theo `booking_id` | `payments_booking_id_unique` | `Index Scan` | 0,033 | 0,676 | **20,48x** |
| **P2** | `cinema_payment` | Quét hàng đợi webhook chờ gửi (`partial index`) | `payment_webhook_outbox_pending` | `Index Scan` | 0,035 | 1,152 | **32,91x** |
| **P3** | `cinema_payment` | Lịch sử giao dịch theo `payment_id` | `payment_transactions_payment_id_created_at_index` | `Index Scan` | 0,050 | 2,006 | **40,12x** |

**Điểm nổi bật về chi phí bộ đệm (`shared hit`):**
- **C3 (trạng thái ghế theo suất chiếu):** Partial unique index `idx_booking_seats_active_unique` (`WHERE status IN ('held', 'booked')`) kết hợp `bookings_pkey` chỉ đọc **9** buffer blocks (`0,046 ms`), trong khi Seq Scan + Hash Join phải đọc **541** buffer blocks và loại bỏ 19.998 dòng thừa (`3,050 ms`) — nhanh hơn **66,30x**.
- **P2 (worker webhook outbox):** Partial index `payment_webhook_outbox_pending` (`WHERE delivered_at IS NULL AND failed_at IS NULL`) chỉ đọc **3** buffer blocks (`0,035 ms`) thay vì quét toàn bộ 10.000 bản ghi JSONB (**294** buffer blocks, loại bỏ 9.950 dòng đã gửi, `1,152 ms`) — nhanh hơn **32,91x**.
- **C4 (ghế trong phòng chiếu):** Trên bảng 10.163 bản ghi `seats`, PostgreSQL dùng `Bitmap Index Scan` trên `idx_seats_room_type` đọc **3** buffer blocks (`0,060 ms`) thay vì **126** buffer blocks và lọc bỏ 10.119 dòng (`1,083 ms`) — nhanh hơn **18,05x**.
- **Toàn vẹn dữ liệu:** Số lượng bản ghi ở mọi bảng kiểm tra trên `cinema_core` và `cinema_payment` trước và sau `ROLLBACK` hoàn toàn không thay đổi.

---

## 5. Hướng dẫn tái lập kiểm chứng

```bash
# 1. Chạy đo tải Autocannon (N3.2)
npm run perf:autocannon

# 2. Chạy phân tích PostgreSQL EXPLAIN (ANALYZE, BUFFERS) (N3.3)
npm run perf:explain

# 3. Chạy kiểm thử đơn vị & tích hợp PostgreSQL cho Payment API
PAYMENT_DATABASE_TEST_URL=postgresql://cinema_user:cinema_pass_change_me@localhost:5432/cinema_payment_test \
  npm test --workspace=@cinema/payment-api

# 4. Kiểm tra lint & bảo mật gói phụ thuộc toàn repo
npm run lint
npm audit --audit-level=high
```
