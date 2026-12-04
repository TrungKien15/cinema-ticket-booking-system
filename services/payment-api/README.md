# Payment API

Dịch vụ thanh toán giả lập chạy ở cổng `4002` và dùng database riêng `cinema_payment`. Đặc tả sinh từ schema Zod dùng chung tại `GET /openapi.json`.

## Tạo phiên thanh toán

Core gọi `POST /payments/create-intent` theo URL dịch vụ đã cấu hình với tiền tố `/api/v1`. Route cũng nhận đường dẫn `/payments/create-intent` trực tiếp. Header `X-Internal-Api-Key` phải khớp `INTERNAL_API_KEY` của Payment. Core giữ khóa trên server, xác minh đơn còn giữ ghế và tính tổng tiền trước khi gọi Payment. Core có thể gửi `X-Request-Id` để hai dịch vụ dùng cùng mã log.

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

API giới hạn 300 yêu cầu/phút/IP toàn dịch vụ và 30 yêu cầu/phút/IP cho route tạo phiên, tính chung hai đường dẫn. Mỗi tiến trình giữ bộ đếm riêng dựa trên IP kết nối trực tiếp. Body JSON tối đa 16 KiB. Kết nối PostgreSQL giới hạn mỗi câu lệnh ở 5 giây. Route trả `401` nếu thiếu hoặc sai khóa, `422` cho dữ liệu sai, `413` nếu body quá lớn và `429` nếu vượt tần suất.

## CSDL và kiểm thử

`payments` lưu phiên và có ràng buộc duy nhất theo `booking_id`. `payment_transactions` lưu lịch sử thu và hoàn tiền. `refund_requests` lưu yêu cầu hoàn tiền. Cả hai bảng sau tham chiếu `payments` trong `cinema_payment`. UUID đặt chỗ do Core quản lý.

Docker Compose chạy migration Payment trước khi mở cổng. Khi phát triển ngoài container, sao chép `.env.example` thành `.env` ở thư mục gốc, khởi động PostgreSQL rồi chạy các lệnh sau ở gốc repo.

```sh
npm run migrate:latest --workspace=@cinema/payment-api
npm run seed:run --workspace=@cinema/payment-api
npm run dev:payment
```

Seed thêm một giao dịch đã hoàn tiền để minh họa và có thể chạy lại. Chạy test tích hợp bằng cách đặt `PAYMENT_DATABASE_TEST_URL` trỏ tới database PostgreSQL 17 dành riêng cho kiểm thử, sau đó chạy `npm test --workspace=@cinema/payment-api`. GitHub Actions cấp database kiểm thử cho `npm test` trên mỗi PR.
