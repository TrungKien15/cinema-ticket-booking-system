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
