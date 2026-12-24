# Hướng Dẫn Triển Khai Hệ Thống Lên Cloud — K3.2

Kiến trúc đề xuất:
- **Front-end (`apps/web`):** Deploy lên **Vercel** (hoặc Nginx container với [apps/web/nginx.conf](../apps/web/nginx.conf) hỗ trợ SPA fallback).
- **3 Back-end Services (`services/api`, `services/payment-api`, `services/notification-api`) + 3 PostgreSQL 17:** Deploy lên **Render** thông qua [render.yaml](../render.yaml) (hoặc dùng database **Neon** với `DATABASE_SSL=true`).

---

## 1. Chuẩn bị khóa Ed25519 dùng chung (Core <-> Payment)

Chạy một lần trên máy để sinh cặp khóa Ed25519 PKCS#8 (Core) và SPKI base64 (Payment):

```bash
openssl genpkey -algorithm ED25519 -out core-ed25519.pem
openssl pkey -in core-ed25519.pem -outform DER | openssl base64 -A   # -> PAYMENT_SERVICE_TOKEN_PRIVATE_KEY
openssl pkey -in core-ed25519.pem -pubout -outform DER | openssl base64 -A  # -> PAYMENT_SERVICE_TOKEN_PUBLIC_KEY
```

Xóa file `core-ed25519.pem` trên máy sau khi đã lưu vào Secret trên Render.

---

## 2. Triển khai 3 Backend Services + PostgreSQL 17 lên Render

1. Đăng nhập [Render Dashboard](https://dashboard.render.com) -> **New +** -> **Blueprint**.
2. Chọn repository `TrungKien15/cinema-ticket-booking-system` (nhánh `main` hoặc `dev`), Render sẽ tự đọc file [render.yaml](../render.yaml) gồm:
   - `cinema-core-api` (Port/HTTP tự động, health check `/health`)
   - `cinema-payment-api` (health check `/health`)
   - `cinema-notification-api` (health check `/health`)
   - 3 database riêng biệt: `cinema-core-db`, `cinema-payment-db`, `cinema-notification-db`
3. Điền các biến môi trường còn lại trên Dashboard Render:
   - Dùng chung cho cả 3 API: `INTERNAL_API_KEY` (>= 32 ký tự ngẫu nhiên)
   - Dùng chung Core & Payment: `WEBHOOK_HMAC_SECRET` (>= 32 ký tự ngẫu nhiên)
   - `cinema-core-api`:
     - `PAYMENT_SERVICE_TOKEN_PRIVATE_KEY` = base64 DER private key
     - `PAYMENT_API_URL` = `https://<payment-service>.onrender.com/api/v1`
     - `NOTIFICATION_API_URL` = `https://<notification-service>.onrender.com/api/v1`
     - `CLIENT_URL` = `https://<your-vercel-app>.vercel.app`
     - `CORS_ORIGIN` = `https://<your-vercel-app>.vercel.app`
     - `REFRESH_COOKIE_SAME_SITE` = `none` (bắt buộc khi FE Vercel và BE Render khác domain, kết hợp HTTPS `secure: true`)
   - `cinema-payment-api`:
     - `PAYMENT_SERVICE_TOKEN_PUBLIC_KEY` = base64 SPKI public key
     - `CORE_API_URL` = `https://<core-service>.onrender.com/api/v1`
     - `CORS_ORIGIN` = `https://<your-vercel-app>.vercel.app`
   - `cinema-notification-api`:
     - Trên Render Free (bị chặn cổng SMTP 25/465/587), ưu tiên điền `MAILTRAP_API_TOKEN` + `MAILTRAP_SANDBOX_ID` để gửi qua HTTPS Port 443 (`sandbox.api.mailtrap.io`); hoặc điền `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` nếu chạy gói trả phí / SMTP không bị chặn, kèm `SMTP_FROM`
     - `CLIENT_URL` & `CORS_ORIGIN` = `https://<your-vercel-app>.vercel.app`
4. Sau khi `cinema-core-api` khởi động lần đầu (đã chạy `migrate:latest`), vào Render Shell của `cinema-core-api` chạy 1 lần seed dữ liệu mẫu:
   ```bash
   npm run seed:run --workspace=@cinema/api
   ```

---

## 3. Triển khai Front-end (`apps/web`) lên Vercel

1. Đăng nhập [Vercel](https://vercel.com) -> **Add New Project** -> Import repository.
2. Vercel tự nhận cấu hình từ [vercel.json](../vercel.json) (`buildCommand: npm run build --workspace=web`, `outputDirectory: apps/web/dist`, SPA rewrite `/(.*) -> /index.html` và security headers).
3. Khai báo **Environment Variables** trên Vercel:
   - `VITE_API_URL` = `https://<core-service>.onrender.com/api/v1`
   - `VITE_CORE_API_URL` = `https://<core-service>.onrender.com/api/v1`
4. Bấm **Deploy**. Sau khi có domain `.vercel.app`, kiểm tra lại biến `CLIENT_URL` và `CORS_ORIGIN` ở Render khớp chính xác domain Vercel (không dư dấu `/` ở cuối).

---

## 4. Kiểm tra sau khi Deploy (Smoke Checklist)

1. `GET https://<core-service>.onrender.com/health` -> `200 OK`
2. `GET https://<core-service>.onrender.com/api/docs` -> Swagger UI hiển thị đầy đủ
3. `GET https://<payment-service>.onrender.com/health` -> `200 OK`
4. `GET https://<notification-service>.onrender.com/health` -> `200 OK`
5. Mở domain Vercel, thử F5 trực tiếp trên `/movies`, `/lookup`, `/login` (kiểm tra SPA rewrite hoạt động không bị 404).
6. Chạy thử toàn bộ 1 lượt đặt vé + thanh toán giả lập + nhận email + tra cứu vé QR / hủy vé.
