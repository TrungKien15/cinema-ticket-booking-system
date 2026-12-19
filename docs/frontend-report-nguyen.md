# Kiến trúc Front-end Khách hàng, Luồng Flux và Tối ưu Hiệu năng Bundle

- **Tác giả:** Nguyễn Công Nguyên — MSSV: `24120106`
- **Phạm vi:** Ứng dụng SPA phía khách hàng (`apps/web`) trong hệ thống *Cinema Ticket Booking System*
- **Stack chính:** React 19, Vite 6, React Router (`createBrowserRouter`), TanStack Query 5, `react-hook-form`, `zod`, Tailwind CSS 4, `lucide-react`, `qrcode`, `motion` (`motion/react`)

---

## 1. Kiến trúc Front-end Khách hàng (`apps/web`)

Ứng dụng `apps/web` đóng vai trò lớp giao diện người dùng trong kiến trúc SOA monorepo (`npm workspaces`), giao tiếp với các dịch vụ backend độc lập và tái sử dụng schema Zod từ gói dùng chung `@cinema/shared`:

- **Tầng cấu hình & chuẩn hóa dữ liệu (`apps/web/src/api/`, `apps/web/src/lib/`)**:
  - `apps/web/src/api/client.js` định nghĩa lớp lỗi `ApiError` và cấu hình tách biệt hai endpoint `API_BASE_URL` (mặc định `http://localhost:4001/api/v1` cho `services/api`) và `PAYMENT_API_BASE_URL` (mặc định `http://localhost:4002/api/v1` cho `services/payment-api`), kèm chế độ mock (`VITE_USE_MOCK === 'true'`).
  - Các module `movieApi.js`, `showtimeApi.js`, `comboApi.js`, `bookingApi.js`, `paymentApi.js`, `bookingLookupApi.js` bọc truy vấn và mutation qua TanStack Query 5, chuẩn hóa hiển thị tiền tệ `VNĐ` (`formatCurrencyVND`) và thời gian theo múi giờ `Asia/Ho_Chi_Minh` (`formatDateVN`, `formatTimeVN`, `formatDateTimeVN`) trong `apps/web/src/lib/utils.js`.
- **Tầng định tuyến dữ liệu (Data Router — `apps/web/src/routes/index.jsx`)**:
  - Sử dụng `createBrowserRouter` với tuyến lồng nhau dưới `RootLayout` và `ErrorBoundary`.
  - Trang chủ (`HomePage` + `homeLoader`) được giữ **eager** để rút ngắn thời gian hiển thị nội dung chính đầu tiên (`/`). Toàn bộ tuyến phụ (`movies`, `movies/:movieId`, `booking/:showtimeId`, `booking/payment-return`, `booking/confirmation/:bookingCode`, `lookup`, `login`, `register`, `verify-email`, `/admin/*`, `*`) sử dụng cơ chế `lazy: async () => ...` để tải theo nhu cầu.
- **Tầng giao diện khách hàng (`apps/web/src/features/`)**:
  - **Trang chủ & Khám phá phim:** `HeroBanner.jsx`, `MovieSection.jsx`, `MovieCard.jsx`, `SearchAutocomplete.jsx` (debounce truy vấn tìm kiếm theo tên phim/diễn viên và hỗ trợ điều hướng bàn phím), `MoviesPage.jsx`, `ShowtimeFilter.jsx` và `MovieDetailPage.jsx` (lọc đa chiều theo cụm rạp, ngày chiếu, định dạng `2D`/`3D`/`IMAX`, khung giờ).
  - **Luồng Đặt vé & Vé điện tử:** Tổ chức tại `apps/web/src/features/booking/` theo quy trình 4 bước và trang xác nhận/tra cứu vé.

---

## 2. Luồng Đặt vé 4 bước & Mô hình Flux

Luồng đặt vé tại route `/booking/:showtimeId` (`BookingPage.jsx`) được bọc bởi `BookingProvider` (`apps/web/src/features/booking/context/BookingProvider.jsx`) và điều phối tập trung theo mẫu **Flux (React Context + `useReducer`)**:

### 2.1. Reducer, State bất biến & Derived State
- Trạng thái khởi tạo (`createInitialBookingState` trong `bookingReducer.js`) lưu: `showtimeId`, `currentStep` (`1..4`), `selectedSeats`, `selectedCombos`, `customerInfo`, `holdToken`, `holdExpiresAt`, `clockOffsetMs`, `bookingId`, `bookingCode`, `transactionCode`, `paymentAttemptId`, `paymentExpiresAt`, `lastSyncRemovedCodes`, `expiredOnRestore`.
- Các action trong `bookingActions.js` (`SELECT_SEAT`, `DESELECT_SEAT`, `TOGGLE_SEAT`, `SYNC_SEAT_STATUS`, `SET_HOLD_TOKEN`, `CLEAR_HOLD`, `SET_COMBO_QTY`, `CLEAR_COMBOS`, `SET_CUSTOMER_INFO`, `SET_BOOKING_CREATED`, `SET_PAYMENT_INTENT`, `NEXT_STEP`, `PREV_STEP`, `GO_TO_STEP`, `CLEAR_SYNC_NOTICE`, `DISMISS_EXPIRED_NOTICE`, `RESET_BOOKING`) cập nhật state thuần túy và tự reset trạng thái thanh toán cũ (`STALE_PAYMENT_RESET`) khi thay đổi ghế/combo.
- Tổng tiền ghế, combo và tổng thanh toán được tính **derived** trực tiếp từ `selectedSeats` và `selectedCombos` (không lưu trùng trong reducer để tránh lệch dữ liệu).

### 2.2. Thuật toán kiểm tra ghế & đồng bộ thời gian thực
- **Kiểm tra quy tắc ghế lẻ (`seatUtils.js`):**
  - Hàm `findLoneSeats` và `validateSeatSelection` phân cụm ghế theo từng hàng và theo `blockIndex` (tách lối đi), bỏ qua ghế đôi (`seatType === 'couple'`) và chỉ báo vi phạm khi thao tác hiện tại của người dùng tạo ra **đúng 1 ghế trống đơn lẻ kề bên** (không chặn oan các ghế lẻ đã tồn tại sẵn trên server).
  - Giới hạn số ghế tối đa mỗi đơn lấy từ `@cinema/shared` (`MAX_SEATS_PER_BOOKING`).
- **Đồng bộ trạng thái & bảo vệ phiên giữ ghế:**
  - Khi polling trả về thay đổi ghế, `SYNC_SEAT_STATUS` đối chiếu với danh sách `selectedSeats`, tự gỡ những ghế vừa bị người khác giữ/mua và thông báo qua `lastSyncRemovedCodes`.
  - Trạng thái phiên đặt vé được đồng bộ xuống `sessionStorage` qua `savePersistedBookingState` / `loadPersistedBookingState` / `clearPersistedBookingState` (theo key `booking_${showtimeId}`) giúp không mất dữ liệu khi `F5`.
  - Hook `useCountdown` sử dụng `clockOffsetMs` (chênh lệch đồng hồ server-client) để đếm ngược giữ ghế và đếm ngược thanh toán **15 phút** ở Bước 4; `BookingNavigationGuard` (dùng `useBlocker`) cảnh báo người dùng nếu rời trang khi đang giữ ghế, ngoại trừ các route thanh toán/xác nhận.
- **Thanh toán & Vé điện tử QR (`PaymentStep.jsx`, `ConfirmationPage.jsx`):**
  - Bước 3 (`CheckoutStep.jsx`) dùng `react-hook-form` + `zod` cho cả Guest Checkout và thành viên.
  - Bước 4 (`PaymentStep.jsx`) khóa chỉnh sửa đơn sau khi tạo `bookingId`, gửi kèm `Idempotency-Key`, hỗ trợ `PaymentReturnPage.jsx` và chuyển sang `ConfirmationPage.jsx` sau khi dọn `sessionStorage`.
  - `ConfirmationPage.jsx` hiển thị `TicketCard.jsx` & `QRCodeDisplay.jsx`, dựng mã QR từ `{ version: 1, bookingCode, verificationToken }` (`ticketQrUtils.js`), hỗ trợ sao chép mã đặt chỗ, tải ảnh QR (`.png` với fallback `.svg`), in vé 1 trang qua `@media print` (`ticket-print.css`) và fallback gọi `lookupBookingTicket` khi truy cập trực tiếp URL.

---

## 3. Kiểm thử & Khả năng truy cập (Accessibility)

### 3.1. Bộ kiểm thử tự động (Vitest + React Testing Library)
Kết quả chạy kiểm thử toàn bộ workspace `apps/web` bằng `npm test --workspace=web` và `npm run lint`:
- **Static Analysis (`oxlint`):** `Found 0 warnings and 0 errors` trên **128 files**.
- **Automated Tests (`vitest run`):** **28/28 test files passed — 220/220 tests passed** (0 failed, 0 skipped), gồm:
  - Unit tests thuần logic: `seatUtils.test.js` (9 tests), `bookingReducer.test.js` (12 tests), `ticketQrUtils.test.js` (8 tests), `useCountdown.test.js` (6 tests), `useDebounce.test.js` (3 tests) và bộ test API client (`movieApi.test.js`, `showtimeApi.test.js`, `comboApi.test.js`, `bookingApi.test.js`, `paymentApi.test.js`).
  - RTL Component & Integration tests: `SeatMap.test.jsx` (13 tests), `BookingFlow.test.jsx` (9 tests), `ComboSelectionStep.test.jsx` (9 tests), `CheckoutStep.test.jsx` (10 tests), `PaymentStep.test.jsx` (10 tests), `ConfirmationPage.test.jsx` (9 tests), `TicketLookupPage.test.jsx` (8 tests), `SearchAutocomplete.test.jsx` (6 tests), `MoviesAndDetail.test.jsx` (6 tests), `HomePage.test.jsx` (7 tests), `App.test.jsx` (2 tests), `performance.test.jsx` (8 tests), cùng các suite Auth và Admin.

### 3.2. Tuân thủ WCAG AA
- Toàn bộ ô chọn ghế trên `SeatMap`, nút chọn combo, input form (`CheckoutStep`), listbox gợi ý (`SearchAutocomplete`) và mã QR (`QRCodeDisplay`) có nhãn `aria-label` / `role` / `aria-invalid` rõ ràng, kết hợp icon và nhãn chữ không phụ thuộc hoàn toàn vào màu sắc, độ tương phản chữ/nền đạt mức WCAG AA.

---

## 4. Tối ưu Hiệu năng Bundle & Kết quả Đo đạc Thực tế

### 4.1. Các biện pháp tối ưu đã áp dụng (Ng3.4)
1. **Route-based Code Splitting (`apps/web/src/routes/index.jsx`):** Chuyển toàn bộ các route `movies`, `movies/:movieId`, `booking/:showtimeId` (tải song song cả Component và Loader qua `Promise.all`) và `*` (`NotFoundPage`) sang `lazy: async () => ...`, thay cho static import loader vào entry bundle; giữ riêng `HomePage` + `homeLoader` eager cho `/`.
2. **Step-based Code Splitting (`apps/web/src/features/booking/BookingPage.jsx`):** Tách `ComboSelectionStep`, `CheckoutStep`, và `PaymentStep` bằng `React.lazy(...)` + `<Suspense fallback={<BookingStepFallback />}>`, giữ `SeatSelectionStep` hiển thị ngay khi người dùng mở Bước 1.
3. **Cô lập thư viện nặng & Vendor Chunks (`apps/web/chunkStrategy.js`, `vite.config.js`):**
   - `qrcode` chỉ nằm trong lazy chunk `ConfirmationPage`.
   - `resolveManualChunk` tách ổn định `vendor-react` (`react`, `react-dom`, `react-router`, `scheduler`), `vendor-query` (`@tanstack/*`), `vendor-icons` (`lucide-react`), và `vendor-motion` (`motion` / `framer-motion`) để trình duyệt cache dài hạn giữa các lần deploy.
   - Tầng hiệu ứng động (`apps/web/src/components/motion/`) bọc toàn ứng dụng với `<MotionConfig reducedMotion="user">` và `<LazyMotion features={domMax}>`, chỉ animate `transform` và `opacity` để giữ 60fps và tôn trọng `prefers-reduced-motion`.
4. **Tối ưu tải ảnh & chống giật bố cục CLS:**
   - Gắn `loading="lazy"` và `decoding="async"` cho ảnh dưới màn hình đầu tiên (`MovieCard.jsx`, `MoviesPage.jsx`, `ComboCard.jsx`, thumbnail gợi ý `SearchAutocomplete.jsx`).
   - Gắn `loading="eager"`, `fetchPriority="high"`, `decoding="async"` và kích thước tường minh `width` / `height` cho ảnh LCP spotlight ở `HeroBanner.jsx` và `MovieDetailPage.jsx`, cùng `width={176} height={176}` trên `QRCodeDisplay.jsx`.

### 4.2. So sánh kích thước Bundle trước và sau tối ưu (`vite build`)

| Hạng mục (`apps/web/dist/assets/`) | Trước tối ưu (Ng3.3) | Sau tối ưu (Ng3.4) | Sau tối ưu UI + Motion (bản cuối) | Ghi chú |
| :--- | :---: | :---: | :---: | :--- |
| App Entry `index-*.js` | `446.42 kB` (`139.11 kB` gzip) | `73.62 kB` (`22.68 kB` gzip) | **`80.43 kB` (`23.73 kB` gzip)** | Tách toàn bộ loader & vendor khỏi app entry |
| Vendor React (`vendor-react-*.js`) | Gộp trong `index` | `319.67 kB` (`101.78 kB` gzip) | `319.67 kB` (`101.78 kB` gzip) | Cache dài hạn theo thư viện lõi |
| Vendor Query (`vendor-query-*.js`) | Gộp trong `index` | `41.24 kB` (`12.23 kB` gzip) | `41.24 kB` (`12.23 kB` gzip) | `@tanstack/react-query` |
| Vendor Icons (`vendor-icons-*.js`) | Gộp trong `index` | `23.64 kB` (`5.07 kB` gzip) | `24.53 kB` (`5.26 kB` gzip) | `lucide-react` |
| Vendor Motion (`vendor-motion-*.js`) | — | — | `161.73 kB` (`57.10 kB` gzip) | `motion` (`motion/react`, `LazyMotion`) |
| **Tổng JS nạp ban đầu cho `/` (gzip)** | `139.11 kB` | `141.76 kB` | **`200.10 kB`** *(ngân sách `<= 250 kB`)* | Dư ~20% so với ngưỡng `250 kB` gzip |
| `BookingPage-*.js` (Entry đặt vé) | `54.93 kB` (`14.81 kB` gzip) | `23.73 kB` (`7.94 kB` gzip) | **`28.82 kB` (`9.34 kB` gzip)** | Giữ tách lazy Bước 2–4 |
| Lazy Step 2 (`ComboSelectionStep-*.js`) | Gộp trong `BookingPage` | `9.07 kB` (`3.08 kB` gzip) | `10.21 kB` (`3.35 kB` gzip) | Chỉ tải khi vào Bước 2 |
| Lazy Step 3 (`CheckoutStep-*.js`) | Gộp trong `BookingPage` | `10.76 kB` (`4.01 kB` gzip) | `11.61 kB` (`4.25 kB` gzip) | Chỉ tải khi vào Bước 3 |
| Lazy Step 4 (`PaymentStep-*.js`) | Gộp trong `BookingPage` | `9.73 kB` (`3.40 kB` gzip) | `11.41 kB` (`3.83 kB` gzip) | Chỉ tải khi vào Bước 4 |
| Lazy Xác nhận (`ConfirmationPage-*.js`) | `44.23 kB` (`15.65 kB` gzip) | `43.09 kB` (`15.22 kB` gzip) | `45.14 kB` (`15.51 kB` gzip) | Cô lập thư viện `qrcode` |
| CSS chính (`index-*.css`) | `54.54 kB` (`9.82 kB` gzip) | `54.62 kB` (`9.84 kB` gzip) | `69.75 kB` (`11.83 kB` gzip) | Tailwind CSS 4 đã tree-shake |

### 4.3. Kết quả đo Lighthouse thực tế
Đo bằng `lighthouse` (headless Chrome) trên bản production build (`vite preview` tại `http://localhost:4173/`, `VITE_USE_MOCK=true`, phiên bản UI Polish + Motion):

| Nhóm đánh giá Lighthouse | Điểm đo thực tế | Yêu cầu đồ án |
| :--- | :---: | :---: |
| **Performance** | **99 / 100** | `>= 80` |
| **Accessibility** | **100 / 100** | Đạt WCAG AA *(0 lỗi)* |
| **Best Practices** | **96 / 100** | — |
| **SEO** | **92 / 100** | — |

**Các chỉ số Core Web Vitals ghi nhận trên Trang chủ (`/`):**
- **First Contentful Paint (FCP):** `0.8 s`
- **Largest Contentful Paint (LCP):** `2.0 s`
- **Total Blocking Time (TBT):** `40 ms`
- **Cumulative Layout Shift (CLS):** `0`
- **Speed Index (SI):** `0.8 s`
