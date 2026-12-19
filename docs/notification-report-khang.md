# Dịch vụ Thông báo & Vé điện tử QR, Kiểm thử Đơn vị & Tích hợp qua Mailpit

- **Tác giả:** Trần Hoài Bảo Khang — MSSV: `24120069`
- **Phạm vi:** Dịch vụ `services/notification-api` (Cổng `4003`, CSDL độc lập `cinema_notification`) trong hệ thống *Cinema Ticket Booking System*
- **Stack chính:** Node.js 22 LTS (ESM), Express 5, PostgreSQL 17, Knex 3, Zod 4 (`@cinema/shared`), Nodemailer 10, `qrcode`, Mailpit (SMTP `1025` / Web `8025`), Vitest 5, Supertest, `pngjs`, `jsqr`

---

## 1. Kiến trúc Dịch vụ Thông báo & Thiết kế Cơ sở dữ liệu

### 1.1. Tách biệt theo kiến trúc hướng dịch vụ (SOA)
`services/notification-api` vận hành độc lập tại cổng `4003` trong monorepo (`npm workspaces`), chịu trách nhiệm toàn bộ luồng gửi email giao dịch (vé điện tử QR, xác thực tài khoản, xác nhận hủy vé & hoàn tiền) và không đọc/ghi trực tiếp vào CSDL của `services/api` (`cinema_core`) hay `services/payment-api` (`cinema_payment`).

Giao tiếp liên dịch vụ sử dụng RESTful HTTP/JSON theo cơ chế **fail-safe**: khi Core API hoàn tất xác nhận thanh toán, đăng ký hoặc hủy vé/hoàn tiền, Core gọi endpoint nội bộ của Notification API; nếu máy chủ SMTP tạm thời gặp sự cố, Notification API trả mã `502` mà không làm hỏng giao dịch nghiệp vụ đã xác nhận.

### 1.2. Thiết kế CSDL `cinema_notification` (Knex 3 Migrations & Seeds)
Cấu trúc CSDL được quản lý bằng migration `services/notification-api/src/db/migrations/202612040001_create_notification_tables.js` và seed `01_initial_notification_templates.js`, gồm 3 bảng:

| Bảng | Vai trò | Ràng buộc & Chỉ mục chính |
| :--- | :--- | :--- |
| `templates` | Lưu danh mục mẫu email (`ticket_confirmation`, `account_verification`, `ticket_cancellation`) | `id` (`uuid` PK), `code` (`UNIQUE`, `varchar(80)`), `subject`, `body_html` |
| `notifications` | Lưu hàng đợi và trạng thái gửi thông báo | `template_id` (FK → `templates.id`), `recipient_email` (`varchar(254)`), `status` (`CHECK IN ('pending','sent','failed')`), index `(status, created_at)` và `template_id` |
| `email_logs` | Nhật ký từng lần gửi SMTP phục vụ đối soát | `notification_id` (FK → `notifications.id`), `status` (`CHECK IN ('sent','failed')`), `message_id`, `error_message`, index `(notification_id, created_at)` |

### 1.3. Bảo mật giao tiếp nội bộ & cấu hình vận hành
- **Xác thực Server-to-Server (`src/middleware/internal-auth.js`):** Mọi endpoint gửi email đều bắt buộc có header `X-Internal-Api-Key`. Khóa được băm `SHA-256` và so sánh bằng `crypto.timingSafeEqual` để chống tấn công timing attack; yêu cầu thiếu hoặc sai khóa bị từ chối với HTTP `401 UNAUTHORIZED`.
- **An toàn HTTP & Nhật ký (`src/app.js`, `src/config/logger.js`):** Bật `helmet`, kiểm soát `CORS` theo danh sách `CORS_ORIGIN`, giới hạn JSON body `1mb`, và tự động che (`[Redacted]`) header `x-internal-api-key` trong log `pino-http`.
- **Chống rò rỉ lỗi hạ tầng:** Khi Nodemailer gặp lỗi SMTP, dịch vụ ghi log nội bộ kèm `bookingId` và chỉ trả về phản hồi `502` với mã lỗi nghiệp vụ (`TICKET_SEND_FAILED`, `VERIFICATION_EMAIL_SEND_FAILED`, `CANCELLATION_SEND_FAILED`), không lộ stack trace hay chi tiết máy chủ SMTP.

---

## 2. Hệ sinh thái Email, Mã hóa QR Vé điện tử & Phòng chống XSS

### 2.1. Module tạo mã QR vé điện tử (`src/tickets/qr.js`)
- Sử dụng thư viện `qrcode` kết xuất ảnh PNG nhị phân (`Buffer`, `scale: 8`, mức sửa lỗi `errorCorrectionLevel: 'M'`).
- Payload trước khi mã hóa được kiểm tra chặt bằng `ticketQrSchema` (`@cinema/shared`) và chỉ chứa đúng 3 trường tối giản:
  ```json
  { "version": 1, "bookingCode": "MP-754EC1-025", "verificationToken": "..." }
  ```
- Không nhúng thông tin nhạy cảm (PII như email, số điện thoại, họ tên) vào trong mã QR. Ảnh PNG được đính kèm trực tiếp vào email dưới dạng **inline CID attachment** (`ticket-qr.png`), giúp hiển thị ổn định trên các ứng dụng email mà không phụ thuộc liên kết ảnh ngoài.

### 2.2. Các Endpoint nội bộ & Mẫu Email Tiếng Việt Responsive
Toàn bộ mẫu email HTML được thiết kế dạng bảng tương thích email client (`role="presentation"`, MSO conditional comments, `@media screen and (max-width: 480px)`), đi kèm phiên bản văn bản thuần (`text` fallback) và chuẩn hóa hiển thị bằng `Intl`:
- **Múi giờ:** `Asia/Ho_Chi_Minh` (`HH:mm · dd/MM/yyyy`).
- **Tiền tệ:** Định dạng Việt Nam (`Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })`, ví dụ `190.000 ₫`).

| Endpoint (`POST /api/v1/notifications/...`) | Schema Zod (`@cinema/shared`) | Nội dung & Đặc điểm chính |
| :--- | :--- | :--- |
| `/send-ticket` | `sendTicketSchema` | Gửi vé điện tử sau thanh toán: logo rạp (CID), tên phim, suất chiếu, phòng, ghế, combo bắp nước, ghi chú và mã QR soát vé (CID). |
| `/verify-email` | `sendVerificationEmailSchema` | Gửi email kích hoạt tài khoản khi đăng ký: kiểm tra chặt liên kết thuộc đúng `CLIENT_URL/verify-email?token=<64-hex>` (hạn 24 giờ, dùng một lần), ngăn Open Redirect / Phishing link injection. |
| `/send-cancellation` | `sendCancellationSchema` | Gửi thông báo hủy vé & xác nhận hoàn tiền tích hợp với luồng N3.1 (PR `#34`): hiển thị thông tin vé đã hủy, tổng tiền đơn hàng, số tiền hoàn (`VND`), tỉ lệ hoàn (`100%` / `50%` / `0%`) và lý do hủy. |

### 2.3. Phòng chống tấn công XSS qua Email HTML (`src/templates/escape-html.js`)
Mọi dữ liệu có nguồn gốc từ người dùng hoặc dịch vụ gọi sang (`customerName`, `customerEmail`, `notes`, `reason`, `movieTitle`, `cinemaName`, `roomName`, `seatCodes`, `combos`, `verifyUrl`, `bookingCode`) đều đi qua hàm `escapeHtml` chuyển đổi đầy đủ 5 ký tự đặc biệt (`&`, `<`, `>`, `"`, `'`) thành HTML entities trước khi nội suy vào chuỗi HTML. Riêng các trường đa dòng (`notes`, `reason`) chỉ chuyển đổi `\r\n` / `\n` thành `<br>` **sau khi** đã escape, loại bỏ hoàn toàn nguy cơ chèn `<script>`, `<img onerror=...>` hay phá vỡ thuộc tính thẻ HTML.

---

## 3. Kiểm thử Đơn vị & Tích hợp Tự động (Vitest + Supertest + CI)

### 3.1. Bộ kiểm thử tự động trong `services/notification-api/tests/`
Toàn bộ các module chức năng đều được bao phủ bằng kiểm thử tự động với **Vitest 5** và **Supertest**:

| File kiểm thử | Phạm vi kiểm thử | Số test cases |
| :--- | :--- | :---: |
| `health.test.js` | Endpoint kiểm tra sức khỏe `GET /health` | 1 |
| `ticket-qr.test.js` | Sinh buffer PNG hợp lệ, kiểm tra payload JSON tối giản, từ chối dữ liệu lỗi | 8 |
| `ticket-email.test.js` | Render HTML/text responsive, định dạng giờ VN, combo, chống XSS trên mọi trường | 17 |
| `send-ticket.test.js` | Endpoint `POST /send-ticket`: `200`, auth `401`, validation `400`, lỗi SMTP `502` | 8 |
| `verify-email.test.js` | Endpoint `POST /verify-email`: `200`, escape XSS, chống sai domain/token, `401`, `502` | 11 |
| `cancellation-email.test.js` | Render & endpoint `POST /send-cancellation`: hoàn tiền 100%/50%/0%, XSS, strict schema, `401`, `400`, `502` | 16 |
| `ticket-mailer.test.js` | Gửi vé thật qua Nodemailer tới Mailpit (đối chiếu CID & byte PNG), mô phỏng SMTP `421` | 2 |
| `mailpit-batch-qr.test.js` | Quét giải mã 20 mã QR (`pngjs` + `jsqr`), thống kê percentile độ trễ, gửi hàng loạt 20 vé tới Mailpit | 8 |

### 3.2. Độ bao phủ mã nguồn (Code Coverage) & CI Pipeline
- **Kết quả Coverage (`npm run test:coverage --workspace=@cinema/notification-api`):**
  - Toàn bộ mã nguồn nghiệp vụ trong `src/tickets`, `src/verification`, `src/cancellations`, `src/middleware`, `src/templates` đạt **100% Statements / 100% Branches / 100% Functions / 100% Lines**.
  - Tổng độ bao phủ dòng (Line Coverage) trên `services/notification-api/src` đạt **93,98%**.
- **GitHub Actions CI (`.github/workflows/ci.yml`):**
  - Khởi chạy sẵn service container `axllent/mailpit:latest` (cổng SMTP `1025`, HTTP `8025`) để tự động chạy các bài kiểm thử gửi thư thật (`ticket-mailer.test.js` và `mailpit-batch-qr.test.js`) trong mọi Pull Request vào `dev`.
  - Kiểm tra tĩnh (`npm run lint` — `oxlint`): **0 warnings, 0 errors** trên 123 files; kiểm tra bảo mật gói phụ thuộc (`npm audit --audit-level=high`): **0 vulnerabilities**.

---

## 4. Kiểm thử Gửi hàng loạt qua Mailpit, Đo Độ trễ & Toàn vẹn Mã QR (Kh3.3)

### 4.1. Kịch bản và công cụ kiểm thử
Xây dựng script `services/notification-api/scripts/benchmark-mailpit-tickets.js` (chạy bằng lệnh `npm run mail:batch-check --workspace=@cinema/notification-api`) kết hợp module `mailpit-batch-utils.js`:
1. Khởi tạo **25 vé điện tử** độc lập (khác nhau về `bookingCode`, `verificationToken`, `seatCodes`, `movieTitle`, `recipientEmail`) và gửi đồng thời với độ song song `concurrency = 5` tới máy chủ SMTP Mailpit (`127.0.0.1:1025`).
2. Đo độ trễ chi tiết ở 3 mốc: (a) Render HTML + tạo ảnh QR, (b) Giao dịch SMTP `sendMail`, và (c) End-to-End từ lúc gửi đến khi thư xuất hiện trên Mailpit HTTP API (`127.0.0.1:8025/api/v1/search`).
3. Tải lại tệp đính kèm inline `ticket-qr.png` của từng thư từ Mailpit (`/api/v1/message/:id/part/:partId`), đối chiếu hàm băm **SHA-256** với ảnh gốc và **quét giải mã ngược từ pixel PNG** bằng `pngjs` + `jsqr` để xác nhận mã QR không bị biến dạng/hỏng khi truyền qua MIME/SMTP.

### 4.2. Kết quả đo đạc thực tế trên Mailpit
- **Tổng số vé gửi & nhận thành công:** `25 / 25` (**0%** thất lạc, **0** thư trùng lặp)
- **Toàn vẹn nhị phân ảnh PNG QR (SHA-256):** **100% PASS** (`25 / 25`)
- **Quét giải mã QR (`pngjs` + `jsqr`) khớp chính xác `{ version, bookingCode, verificationToken }`:** **100% PASS** (`25 / 25`)
- **Tổng thời gian thực thi:** `2637,2 ms` — thông lượng đạt **9,48 vé/giây**

| Giai đoạn đo | Số mẫu | Min (ms) | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |
| :--- | :---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Render HTML + QR | 25 | 21,91 | 76,17 | 65,63 | 153,33 | 161,07 | 161,07 |
| SMTP `sendMail` | 25 | 29,84 | 318,39 | 86,21 | 1282,88 | 1292,61 | 1292,61 |
| End-to-End (đến Mailpit) | 25 | 35,91 | 328,91 | 94,72 | 1308,83 | 1317,70 | 1317,70 |

*Nhận xét:* Thời gian trung vị (p50) từ lúc gửi đến khi vé vào hộp thư Mailpit dưới `95 ms`, độ trễ p95 ở mức ~`1,31 giây` dưới tải đồng thời 5 luồng, và 100% mã QR sau khi đi qua mã hóa Base64/MIME của SMTP đều quét giải mã chính xác tuyệt đối.

### 4.3. Minh chứng giao diện hộp thư Mailpit & Email Vé điện tử QR

![Hộp thư Mailpit nhận đủ 25/25 vé điện tử gửi hàng loạt](./evidence/kh33-mailpit-inbox.png)
*Hình 1: Giao diện hộp thư Mailpit (`http://localhost:8025`) hiển thị đầy đủ 25/25 email vé điện tử gửi hàng loạt từ `notifications@cinema.test`.*

![Chi tiết email vé điện tử tiếng Việt và mã QR hiển thị trong Mailpit](./evidence/kh33-mailpit-ticket-qr.png)
*Hình 2: Chi tiết email vé điện tử (`MP-754EC1-025`) hiển thị đầy đủ thông tin suất chiếu, phòng, ghế, combo, ghi chú đã escape an toàn và ảnh mã QR nhúng inline sắc nét.*

---

## 5. Tổng hợp Tiến độ Thực hiện theo Kế hoạch Sprint 3 tuần

| Mã | Đầu việc | Nhánh / Pull Request | Trạng thái |
| :--- | :--- | :--- | :---: |
| **Kh1.1** | Knex migrations & seeds CSDL `cinema_notification` | `feature/notification-db-schema` | Hoàn thành |
| **Kh1.2** | Cấu hình Nodemailer + Mailpit SMTP (`1025`/`8025`) | `feature/notification-mailpit` | Hoàn thành |
| **Kh1.3** | Module tạo mã QR vé điện tử (`qrcode`) | `feature/qr-ticket` (PR `#9`) | Hoàn thành |
| **Kh2.1** | Template email HTML vé điện tử responsive | `feature/ticket-email-template` (PR `#14`) | Hoàn thành |
| **Kh2.2** | API nội bộ `POST /api/v1/notifications/send-ticket` | `feature/send-ticket` (PR `#27`) | Hoàn thành |
| **Kh2.3** | Cơ chế phòng chống XSS (`escapeHtml`) | `feature/ticket-email-xss` (PR `#23`) | Hoàn thành |
| **Kh2.4** | Unit & SMTP integration tests (Vitest + Mailpit CI) | `feature/notification-mailer-tests` (PR `#31`) | Hoàn thành |
| **Kh3.1** | Mẫu email & API xác thực tài khoản (`POST /verify-email`) | `feature/account-verification-email` (PR `#37`) | Hoàn thành |
| **Kh3.2** | Mẫu email & API hủy vé & hoàn tiền (`POST /send-cancellation`) | `feature/ticket-cancellation-email` (PR `#44`) | Hoàn thành |
| **Kh3.3** | Kiểm thử gửi hàng loạt Mailpit, đo độ trễ, giải mã QR & ảnh minh chứng | `feature/mailpit-batch-qr-tests` (PR `#45`) | Hoàn thành |
| **Kh3.4** | Chương báo cáo Notification API, QR & kiểm thử Mailpit | `feature/notification-report` | Hoàn thành |
