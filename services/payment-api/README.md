# Payment API

Dịch vụ thanh toán giả lập chạy ở cổng `4002` và dùng database riêng `cinema_payment`. Đặc tả sinh từ schema Zod dùng chung tại `GET /openapi.json`.

## Xác thực lời gọi từ Core

Core gửi cả `X-Internal-Api-Key` lẫn `Authorization: Bearer <token>` khi tạo phiên hoặc gửi một lần thử. Token do Core ký bằng Ed25519 và chỉ có hiệu lực tối đa 60 giây. Các giá trị `iss=cinema-api`, `aud=cinema-payment-api` và quyền cho từng thao tác được xuất qua `PAYMENT_SERVICE_TOKEN` trong `@cinema/shared`.

| Endpoint | Scope |
| --- | --- |
| `POST /api/v1/payments/create-intent` | `payments:create-intent` |
| `POST /api/v1/payments/{transactionCode}/attempts` | `payments:attempts:write` |
| `POST /api/v1/payments/{transactionCode}/refunds` | `payments:refunds:write` |

Khóa riêng nằm ở Core. Điền khóa công khai Ed25519 vào `PAYMENT_SERVICE_TOKEN_PUBLIC_KEY` dưới dạng SPKI DER mã hóa base64. Có thể lấy giá trị từ khóa riêng của Core bằng `openssl pkey -in core-ed25519.pem -pubout -outform DER | openssl base64 -A`. Dùng cặp khóa riêng cho từng môi trường. Thiếu khóa công khai thì API ghi trả `503`, còn health check và OpenAPI vẫn truy cập được. Token sai hoặc hết hạn trả `401`, token thiếu scope trả `403`.

## Tạo phiên thanh toán

Core gọi `POST /payments/create-intent` theo URL dịch vụ đã cấu hình với tiền tố `/api/v1`. Route cũng nhận đường dẫn `/payments/create-intent` trực tiếp. Core xác minh đơn còn giữ ghế và tính tổng tiền trước khi gọi Payment. Core có thể gửi `X-Request-Id` để hai dịch vụ dùng cùng mã log.

```json
{
  "bookingId": "b0000000-0000-4000-8000-000000000042",
  "amountVnd": 95000
}
```

`201 Created` trả về phiên mới.

```json
{
  "success": true,
  "data": {
    "bookingId": "b0000000-0000-4000-8000-000000000042",
    "transactionCode": "a0000000-0000-4000-8000-000000000042",
    "amountVnd": 95000,
    "status": "pending",
    "expiresAt": "2026-12-04T08:15:00.000Z"
  }
}
```

Core dùng `expiresAt` để đồng bộ hạn giữ ghế và gửi dữ liệu đếm ngược cho frontend. Nếu lần gọi đầu bị timeout, Core có thể gửi lại cùng `bookingId` và `amountVnd`. Payment trả `200 OK` với mã và hạn cũ khi phiên còn hiệu lực. Mỗi booking có một phiên. Phiên hết hạn, đã đóng hoặc yêu cầu có số tiền khác trả `409 PAYMENT_INTENT_CONFLICT`. Khi cần thanh toán lại sau khi phiên hết hạn, Core phải tạo booking mới.

## Giả lập một lần thanh toán

Core gọi `POST /api/v1/payments/{transactionCode}/attempts` với `transactionCode` của phiên đã tạo. Cơ chế giả lập nhận tên phương thức và kết quả cần mô phỏng. Số tiền lấy từ phiên trong PostgreSQL.

```json
{
  "attemptId": "c0000000-0000-4000-8000-000000000042",
  "method": "card",
  "outcome": "insufficient_funds"
}
```

- `method` nhận `card`, `bank_transfer` hoặc `e_wallet`.
- `outcome` nhận `succeeded`, `failed` hoặc `insufficient_funds`. `201` xác nhận lần thử đã được ghi. Core đọc `data.outcome` để biết khách đã thanh toán được hay chưa. Phản hồi có `transactionCode`, `attemptId`, `method`, `outcome`, `amountVnd` và `expiresAt`.
- Sau một lần bị từ chối, khách có thể đổi phương thức. Core gửi một `attemptId` mới cho lần thử mới. Hạn `expiresAt` tính từ đầu phiên. Mỗi phiên có tối đa một lần thanh toán thành công.
- Nếu mất phản hồi, Core gửi lại cùng `attemptId`, `method` và `outcome` để nhận kết quả đã ghi với `200`. Dùng lại mã với thông tin khác trả `409 PAYMENT_ATTEMPT_CONFLICT`.
- `404 PAYMENT_INTENT_NOT_FOUND` báo phiên không tồn tại. `409 PAYMENT_INTENT_EXPIRED` và `409 PAYMENT_INTENT_CLOSED` báo phiên đã hết hạn hoặc đã kết thúc.

API giới hạn 300 yêu cầu/phút/IP toàn dịch vụ và 30 yêu cầu/phút/IP cho mỗi route thanh toán, tính chung đường dẫn có và không có tiền tố `/api/v1` của route đó. Mỗi tiến trình giữ bộ đếm riêng dựa trên IP kết nối trực tiếp. Body JSON tối đa 16 KiB. Kết nối PostgreSQL giới hạn mỗi câu lệnh ở 5 giây. Route trả `401` nếu thiếu hoặc sai khóa, `422` cho dữ liệu sai, `413` nếu body quá lớn và `429` nếu vượt tần suất.

## Gửi kết quả thanh toán sang Core

Payment lưu sự kiện `payment.succeeded` vào `payment_webhook_outbox` cùng giao dịch thu tiền. Tiến trình gửi lấy sự kiện còn chờ từ PostgreSQL khi dịch vụ chạy. Đặt `CORE_API_URL` tới URL gốc API của Core (gồm `/api/v1`) và cấu hình cùng `WEBHOOK_HMAC_SECRET` cho hai dịch vụ. Payment gửi tới `/webhooks/payment` theo cấu trúc trong `@cinema/shared`.

Mỗi lần gửi dùng thời điểm gửi và chữ ký mới. `eventId`, `occurredAt` và nội dung sự kiện được giữ theo bản ghi đã lưu. HTTP `2xx` xác nhận đã gửi, kể cả khi Core nhận diện sự kiện trùng. Payment lên lịch gửi lại sau lỗi kết nối, `408`, `429` hoặc `5xx`, với khoảng chờ tăng tới tối đa 5 phút. Các phản hồi khác được lưu dưới dạng lỗi để kiểm tra.

## Hoàn tiền giao dịch (N3.1)

Core gọi `POST /api/v1/payments/{transactionCode}/refunds` (hoặc `/payments/{transactionCode}/refunds`) với scope `payments:refunds:write` khi xử lý hủy vé.

```json
{
  "refundRequestId": "b0000000-0000-4000-8000-000000000042",
  "amountVnd": 95000,
  "reason": "Khách hủy vé trước 24 giờ"
}
```

- `201 Created`: Hoàn tiền mới thành công; cập nhật `payments.status = 'refunded'`, ghi bản ghi vào `refund_requests` và `payment_transactions (kind = 'refund')`.
- `200 OK`: Yêu cầu lặp lại với cùng `refundRequestId`, `amountVnd` và `reason` (idempotent).
- `404 PAYMENT_INTENT_NOT_FOUND`: Không tìm thấy giao dịch.
- `409`: `PAYMENT_NOT_REFUNDABLE` (giao dịch chưa `succeeded`), `PAYMENT_ALREADY_REFUNDED`, `REFUND_AMOUNT_EXCEEDS_PAYMENT` hoặc `REFUND_REQUEST_CONFLICT` (`refundRequestId` bị dùng lại với số tiền/lý do khác).
- Migration `202612150001_add_refund_idempotency.js` bổ sung `refund_request_id`, `reason` trên `refund_requests` và chỉ mục duy nhất `payment_transactions_successful_refund_unique` bảo đảm tối đa một giao dịch hoàn tiền thành công cho mỗi `payment_id`.

## CSDL và kiểm thử

`payments` lưu phiên và có ràng buộc duy nhất theo `booking_id`. `payment_transactions` lưu từng lần thử thanh toán theo `attempt_id` và lịch sử hoàn tiền. PostgreSQL chỉ cho phép một giao dịch thu tiền thành công trên mỗi phiên. `refund_requests` lưu yêu cầu hoàn tiền. Cả hai bảng sau tham chiếu `payments` trong `cinema_payment`. UUID đặt chỗ do Core quản lý.

Docker Compose chạy migration Payment trước khi mở cổng. Khi phát triển ngoài container, sao chép `.env.example` thành `.env` ở thư mục gốc, khởi động PostgreSQL rồi chạy các lệnh sau ở gốc repo.

```sh
npm run migrate:latest --workspace=@cinema/payment-api
npm run seed:run --workspace=@cinema/payment-api
npm run dev:payment
```

Seed thêm một giao dịch đã hoàn tiền để minh họa và có thể chạy lại. Chạy test tích hợp bằng cách đặt `PAYMENT_DATABASE_TEST_URL` trỏ tới database PostgreSQL 17 dành riêng cho kiểm thử, sau đó chạy `npm test --workspace=@cinema/payment-api`. GitHub Actions cấp database kiểm thử cho `npm test` trên mỗi PR.
