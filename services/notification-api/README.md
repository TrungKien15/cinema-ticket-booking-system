# Notification API

## Gửi email vé sau thanh toán

Core API xác nhận thanh toán và ghế trong cơ sở dữ liệu của mình, sau đó gọi
`POST /api/v1/notifications/send-ticket` với header `X-Internal-Api-Key`. Core lấy
email từ đơn đặt vé hoặc hồ sơ tài khoản nếu đơn chưa có email.

Payload dùng schema `sendTicketSchema` của `@cinema/shared`. Các trường bắt buộc
gồm `bookingId`, `bookingCode`, `recipientEmail`, `verificationToken`,
`cinemaName`, `movieTitle`, `showtimeStartsAt` (ISO 8601 có múi giờ),
`roomName` và `seatCodes`. Các trường tùy chọn gồm `customerName`, `notes` và
`combos` (danh sách `{ name, quantity }`). Core phát hành token URL-safe cho
mỗi mã đặt vé.

Notification API dùng `SMTP_FROM`, `SMTP_HOST` và `SMTP_PORT` để gửi email vé
kèm logo và ảnh QR. Phản hồi `200` kèm `data.messageId` nghĩa là SMTP đã nhận
thư. Phản hồi `401` báo lỗi khóa nội bộ, `400` báo lỗi dữ liệu vé, và `502` báo
lỗi SMTP. Core giữ nguyên trạng thái thanh toán đã xác nhận nếu gửi thư thất bại
và ghi log để theo dõi.

Để kiểm tra local, khởi động Mailpit bằng `docker compose up -d mailpit` và xem
thư thử tại [Mailpit](http://localhost:8025).

## Gửi email xác thực tài khoản

Khi đăng ký thành công, Core API gọi `POST /api/v1/notifications/verify-email` với
header `X-Internal-Api-Key` và payload `{ email, fullName, verifyUrl }`. Core phát
hành token dùng một lần, lưu bản băm và kiểm tra hạn dùng 24 giờ.

Notification API gửi email tiếng Việt qua SMTP. Đặt cùng `CLIENT_URL` cho Core và
Notification API. Mặc định khi chạy Node local là `http://localhost:5173`, còn
Docker Compose dùng `http://localhost:3000`. Email mở trang
`/verify-email?token=…` trên frontend. Khi khách xác nhận, frontend gọi
`POST /api/v1/auth/verify-email` của Core với payload `{ token }`.

## Gửi email hủy vé & xác nhận hoàn tiền

Khi khách hàng hủy vé thành công và Core API hoàn tất hoàn tiền qua Payment API, Core
gọi `POST /api/v1/notifications/send-cancellation` với header `X-Internal-Api-Key`.

Payload dùng schema `sendCancellationSchema` của `@cinema/shared`: `bookingId`,
`bookingCode`, `recipientEmail`, `customerName`, `cinemaName`, `movieTitle`, `roomName`,
`showtimeStartsAt`, `seatCodes`, `totalAmountVnd`, `refundAmountVnd`, `refundPercentage`,
`cancelledAt` và `reason`.

Phản hồi `200` kèm `data.messageId` khi SMTP đã nhận thư; `401` khi sai khóa nội bộ;
`400` (`INVALID_CANCELLATION`) khi payload không hợp lệ; `502` (`CANCELLATION_SEND_FAILED`)
khi gửi SMTP thất bại. Core xử lý fail-safe nếu gửi email thất bại.
