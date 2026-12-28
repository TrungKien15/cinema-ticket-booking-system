# Cinema Booking — Front-end SPA (`apps/web`)

Ứng dụng Single Page Application (SPA) giao diện người dùng và cổng vận hành cho hệ thống đặt vé xem phim trực tuyến.

## Công nghệ sử dụng

- **Core:** React 19, Vite 6, JavaScript (ESM)
- **Định tuyến & Dữ liệu:** React Router 8 (`createBrowserRouter`, `loader`, `action`, lazy routes), TanStack Query 5
- **Giao diện & Biểu đồ:** Tailwind CSS 4, `shadcn/ui`, Lucide Icons, Recharts, `motion`
- **Biểu mẫu & Schema:** `react-hook-form`, `@hookform/resolvers`, Zod 4 dùng chung từ `@cinema/shared`
- **Vé QR & Quét mã:** `qrcode` (hiển thị vé điện tử), `jsqr` (quét camera soát vé)

## Cấu trúc mã nguồn (`src/`)

- `api/`: HTTP client (`client.js`), các module gọi API (`movieApi.js`, `showtimeApi.js`, `bookingApi.js`, `paymentApi.js`, `accountApi.js`, `bookingLookupApi.js`, `bookingCancelApi.js`, `myBookingsApi.js`) và mock data cho unit tests.
- `components/`: Layout chung (`Header`, `Footer`, `RootLayout`, `ErrorBoundary`), thành phần `shadcn/ui` (`DataTable`, `Dialog`, `Alert`, `Button`, `Card`, ...) và motion primitives.
- `features/`:
  - `home/`: Trang chủ, banner phim nổi bật, danh sách phim đang chiếu & sắp chiếu.
  - `movies/`: Tìm kiếm gợi ý tự động (`SearchAutocomplete`), danh sách phim, chi tiết phim và bộ lọc suất chiếu (`ShowtimeFilter`).
  - `booking/`: Luồng đặt vé 4 bước theo mẫu Flux (`BookingContext` + `useReducer`), chọn ghế (`SeatMap` + luật tránh ghế lẻ), chọn combo, nhập thông tin checkout, thanh toán giả lập, màn hình xác nhận vé QR & trang tra cứu/hủy vé (`/lookup`).
  - `auth/` & `account/`: Đăng nhập, đăng ký, xác thực email, quên/đổi mật khẩu, sửa hồ sơ và lịch sử đặt vé.
  - `staff/`: Soát vé bằng camera QR / nhập mã (`/staff/check-in`) và danh sách khán giả theo suất chiếu (`/staff/showtimes`).
  - `admin/`: Portal quản trị cụm rạp, thể loại, phim, phòng chiếu, sơ đồ ghế, bảng giá vé, combo, lập/hủy suất chiếu, đặt chỗ, người dùng và dashboard doanh thu Recharts (`/admin`).
- `hooks/`: `useDebounce`, `useCountdown`.
- `lib/utils.js`: Chuẩn hóa định dạng VNĐ (`95.000 ₫`) và ngày giờ theo múi giờ `Asia/Ho_Chi_Minh` qua `Intl`.
- `routes/`: Khai báo router lồng nhau kèm `lazy` loaders/components và tách vendor chunks trong `chunkStrategy.js`.

## Quản lý trạng thái (State Management)

- **Server State:** TanStack Query 5 (`queryKey`, caching, polling trạng thái ghế, tự hủy request qua `AbortSignal`).
- **Auth State:** `AuthContext` giữ `accessToken` trong bộ nhớ (RAM) và làm mới phiên tự động qua `HttpOnly` refresh cookie.
- **Booking Flux State:** `BookingContext` + `bookingReducer` quản lý giữ ghế 10 phút, combo, tổng tiền VNĐ và đồng bộ `sessionStorage` + `BookingNavigationGuard`.
- **URL State:** Bộ lọc phim/suất chiếu, phân trang bảng quản trị và tham số tra cứu vé.

## Biến môi trường

Không lưu khóa bí mật trong biến `VITE_*` (vì được nhúng vào bundle trình duyệt):

- `VITE_API_URL` / `VITE_CORE_API_URL`: Base URL của Core API (mặc định `http://localhost:4001/api/v1`).
- `VITE_PAYMENT_API_URL`: Base URL của Payment API (mặc định `http://localhost:4002/api/v1`).
- `VITE_USE_MOCK`: Đặt `true` để chạy chế độ mock không cần backend.

## Chạy cục bộ & Kiểm thử

```bash
# Chạy dev server (http://localhost:5173)
npm run dev --workspace=web

# Kiểm tra lint (oxlint)
npm run lint --workspace=web

# Chạy toàn bộ unit & component tests (Vitest + React Testing Library)
npm test --workspace=web

# Build production (tối ưu route lazy & vendor chunks)
npm run build --workspace=web
```
