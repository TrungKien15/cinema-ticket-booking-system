import os
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, HRFlowable
)
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

# Register fonts
pdfmetrics.registerFont(TTFont('Arial', r'C:\Windows\Fonts\arial.ttf'))
pdfmetrics.registerFont(TTFont('Arial-Bold', r'C:\Windows\Fonts\arialbd.ttf'))
pdfmetrics.registerFont(TTFont('Arial-Italic', r'C:\Windows\Fonts\ariali.ttf'))

# Styles
styles = getSampleStyleSheet()

PRIMARY = colors.HexColor('#1e1b4b')    # Deep Indigo
SECONDARY = colors.HexColor('#4338ca')  # Indigo
TEXT_DARK = colors.HexColor('#0f172a')  # Slate 900
TEXT_MUTED = colors.HexColor('#475569') # Slate 600
BG_LIGHT = colors.HexColor('#f8fafc')   # Slate 50
BORDER_COLOR = colors.HexColor('#cbd5e1') # Slate 300

style_title = ParagraphStyle('TitleStyle', fontName='Arial-Bold', fontSize=17, leading=21, textColor=PRIMARY, alignment=1)
style_subtitle = ParagraphStyle('SubtitleStyle', fontName='Arial', fontSize=10.5, leading=14, textColor=SECONDARY, alignment=1)
style_h1 = ParagraphStyle('H1Style', fontName='Arial-Bold', fontSize=12, leading=16, textColor=SECONDARY, spaceBefore=10, spaceAfter=5)
style_h2 = ParagraphStyle('H2Style', fontName='Arial-Bold', fontSize=10.5, leading=14, textColor=PRIMARY, spaceBefore=7, spaceAfter=3)
style_body = ParagraphStyle('BodyStyle', fontName='Arial', fontSize=8.5, leading=12, textColor=TEXT_DARK)
style_body_bold = ParagraphStyle('BodyBoldStyle', fontName='Arial-Bold', fontSize=8.5, leading=12, textColor=TEXT_DARK)
style_body_italic = ParagraphStyle('BodyItalicStyle', fontName='Arial-Italic', fontSize=8, leading=11, textColor=TEXT_MUTED)
style_cell = ParagraphStyle('CellStyle', fontName='Arial', fontSize=7.8, leading=10.5, textColor=TEXT_DARK)
style_cell_bold = ParagraphStyle('CellBoldStyle', fontName='Arial-Bold', fontSize=7.8, leading=10.5, textColor=TEXT_DARK)
style_cell_header = ParagraphStyle('CellHeaderStyle', fontName='Arial-Bold', fontSize=8, leading=10.5, textColor=colors.white)

COMMON_TECHNICAL_STANDARDS = """
<b>1.1. Công nghệ & Kiến trúc cốt lõi chuẩn xác theo đặc tả đồ án:</b><br/>
• <b>Ngôn ngữ & Môi trường:</b> JavaScript (ES2023+, JSX), cấu hình <code>"type": "module"</code> (ESM) toàn hệ thống, chạy trên Node.js 22 LTS trở lên.<br/>
• <b>Kiến trúc:</b> Hướng dịch vụ (SOA) Monorepo (npm workspaces) gồm: <b>apps/web</b> (React 19 SPA) và 3 services độc lập: <b>services/api</b> (Dịch vụ lõi, Port 4001, yêu cầu code coverage >= 60%), <b>services/payment-api</b> (Port 4002), <b>services/notification-api</b> (Port 4003) cùng thư viện dùng chung <b>packages/shared</b>.<br/>
• <b>Cơ sở dữ liệu:</b> PostgreSQL 17. Theo đúng chuẩn SOA, <b>mỗi dịch vụ sở hữu CSDL riêng biệt</b> (<code>cinema_core</code>, <code>cinema_payment</code>, <code>cinema_notification</code>), không dịch vụ nào được đọc/ghi trực tiếp vào CSDL của dịch vụ khác. Dùng Knex 3 để viết migrations và seeds.<br/>
• <b>Giao thức liên dịch vụ:</b> RESTful API qua HTTP/JSON. Bảo mật Server-to-Server bằng API Key bí mật và Webhook ký mã HMAC SHA-256 kèm timestamp.<br/>
• <b>Thư viện Schema & Routing:</b> <b>Zod 4</b> dùng chung FE/BE; <b>React Router 8</b> (Data Router với <code>createBrowserRouter</code>, <code>loader</code>, <code>action</code>, route lồng nhau); TanStack Query 5; react-hook-form.<br/>
• <b>Cơ chế SSR:</b> Giao diện chính là SPA React render phía client; <b>SSR chỉ dùng cho trang chia sẻ</b> (đã tích hợp endpoint <code>GET /share/movies/:id</code> tại <code>services/api</code> phục vụ Open Graph metadata cho bot mạng xã hội).<br/>
• <b>Quy chuẩn hiển thị:</b> Toàn bộ giao diện hiển thị tiền tệ định dạng Việt Nam (ví dụ <code>95.000 đ</code>) và múi giờ <code>Asia/Ho_Chi_Minh</code> bằng đối tượng <code>Intl</code> (đã có sẵn trong <code>apps/web/src/lib/utils.js</code>).<br/>
<br/>
<b>1.2. Quy chuẩn tạo Nhánh (Branch) & Quy tắc Commit (BẮT BUỘC TUÂN THỦ):</b><br/>
• <b>Quy tắc nhánh:</b> Tuyệt đối <b>KHÔNG</b> commit trực tiếp vào nhánh <code>main</code> và nhánh <code>dev</code>.<br/>
&nbsp;&nbsp;+ Luôn cập nhật code mới nhất từ dev trước khi tạo nhánh: <code>git checkout dev && git pull origin dev</code><br/>
&nbsp;&nbsp;+ Tạo nhánh tính năng: <code>git checkout -b feature/&lt;tên-tính-năng&gt;</code> (VD: <code>feature/auth-jwt</code>, <code>feature/seat-map</code>, <code>feature/payment-webhook</code>, <code>feature/qr-ticket</code>).<br/>
&nbsp;&nbsp;+ Tạo nhánh sửa lỗi: <code>git checkout -b fix/&lt;tên-lỗi&gt;</code> (VD: <code>fix/cors-origin-issue</code>, <code>fix/seat-status-sync</code>).<br/>
• <b>Quy tắc thông điệp Commit (Conventional Commits):</b> Cú pháp chuẩn: <code>&lt;type&gt;(&lt;scope&gt;): &lt;mô tả bằng tiếng Anh&gt;</code>.<br/>
&nbsp;&nbsp;+ <code>feat(...)</code>: Thêm chức năng mới (VD: <code>feat(api): add register and login endpoints with jwt</code>).<br/>
&nbsp;&nbsp;+ <code>fix(...)</code>: Sửa lỗi (VD: <code>fix(web): resolve seat selection deselect bug</code>).<br/>
&nbsp;&nbsp;+ <code>test(...)</code>: Thêm/sửa test case (VD: <code>test(payment): add vitest cases for webhook signature</code>).<br/>
&nbsp;&nbsp;+ <code>docs(...)</code>: Tài liệu, README, Swagger spec (VD: <code>docs(api): update openapi spec for showtimes</code>).<br/>
&nbsp;&nbsp;+ <code>refactor(...)</code>: Tái cấu trúc code (VD: <code>refactor(web): extract useSeatSelection hook</code>).<br/>
&nbsp;&nbsp;+ <code>chore(...)</code>: Cấu hình, cài đặt thư viện (VD: <code>chore: update package dependencies</code>).<br/>
• <b>Quy tắc Commit nguyên tử (Atomic Commit):</b> Chia nhỏ commit theo từng chức năng độc lập, commit đều đặn để minh chứng lịch sử đóng góp với giảng viên (tiêu chí đánh giá Mục 4.1). Không gom cả tuần làm việc vào 1 commit khổng lồ.<br/>
• <b>Bảo mật & Tránh xung đột:</b> Tuyệt đối <b>KHÔNG</b> commit file <code>.env</code> lên GitHub. Trước khi tạo PR vào <code>dev</code>, bắt buộc chạy <code>npm test</code> và <code>npm run lint</code> ở máy mình để đảm bảo vượt qua GitHub Actions CI Pipeline.
"""

members_data = [
    {
        "filename": "kien.pdf",
        "name": "Trần Trung Kiên",
        "id": "24120079",
        "role": "Trưởng nhóm • Kiến trúc sư hệ thống • Dịch vụ Lõi (services/api) & Authentication",
        "summary": """
<b>Phạm vi phụ trách tổng thể:</b><br/>
• <b>Đã hoàn thành xuất sắc (Được ghi nhận):</b> Khởi tạo cấu trúc Monorepo, thiết lập Docker Compose (PostgreSQL 17 đa CSDL + Mailpit), cấu hình 3 Microservices base gồm <b>services/api</b> (Express 5, Pino logging, Zod 4 env validation), cài đặt Front-end base (React 19, Tailwind CSS 4, React Router 8 Data Router), cấu hình CI/CD GitHub Actions và tài liệu hướng dẫn README.<br/>
• <b>Trách nhiệm 3 tuần tới:</b> Quản lý tiến độ toàn nhóm; thiết kế schema CSDL tổng thể (ERD); xây dựng toàn bộ Module Xác thực & Phân quyền nâng cao của <b>services/api</b> (JWT memory, Refresh token cookie HttpOnly, RBAC 5 roles, scopeToCinema, chống IDOR); xây dựng nghiệp vụ Quản lý Rạp, Phim, Suất chiếu, SSR trang chia sẻ (<code>GET /share/movies/:id</code>) và Giao dịch Đặt vé (Booking transaction); tự động hóa tài liệu OpenAPI/Swagger; đảm bảo độ bao phủ kiểm thử (coverage) của services/api >= 60%; triển khai hệ thống lên Cloud.
""",
        "weeks": [
            {
                "week_num": "TUẦN 1: THIẾT KẾ CSDL CORE, XÁC THỰC BẢO MẬT & API NỀN TẢNG",
                "goal": "Thiết lập toàn bộ schema DB Core, hoàn thiện hệ thống Auth JWT/Refresh Token và tài liệu OpenAPI ban đầu.",
                "tasks": [
                    ("K1.1", "Thiết kế CSDL Core (ERD) và viết Knex Migrations/Seeds cho: users, cinemas, rooms, seats, movies, showtimes.", "Thứ Ba (02/12)", "Độc lập. Phải xong sớm để cả nhóm có cấu trúc CSDL mẫu."),
                    ("K1.2", "Xây dựng Module Auth (Đăng ký, Đăng nhập, Refresh token rotation, Thu hồi họ token, mã hóa bcrypt).", "Thứ Năm (04/12)", "<b>BÀN GIAO:</b> Cung cấp endpoint Auth cho Nghĩa (24120103) làm UI Login/Register."),
                    ("K1.3", "Viết Middleware Authorization (RBAC 5 roles: Guest, Customer, Staff, Manager, Admin; scopeToCinema; chống IDOR trả 404).", "Thứ Sáu (05/12)", "Độc lập, áp dụng trên toàn bộ route cần bảo vệ của services/api."),
                    ("K1.4", "Cấu hình Swagger UI Express & zod-to-openapi tự động sinh tài liệu OpenAPI 3.1 cho services/api.", "Chủ Nhật (07/12)", "<b>BÀN GIAO:</b> Mở tài liệu API cho Nguyên và Nghĩa tra cứu khi ghép giao diện.")
                ]
            },
            {
                "week_num": "TUẦN 2: QUẢN LÝ RẠP, SUẤT CHIẾU, SSR CHIA SẺ, GIỮ GHẾ & TÍCH HỢP LIÊN DỊCH VỤ",
                "goal": "Xây dựng nghiệp vụ danh mục phim/suất chiếu/sơ đồ ghế, SSR share và cơ chế bảo mật liên dịch vụ.",
                "tasks": [
                    ("K2.1", "Viết API Quản lý Cụm rạp, Phòng chiếu, Ghế (thường, VIP, đôi) & Phim, Suất chiếu (lọc theo ngày, rạp, định dạng 2D/3D/IMAX).", "Thứ Ba (09/12)", "<b>BÀN GIAO:</b> Cung cấp API Suất chiếu và Ghế cho Nguyên (24120106) ghép Sơ đồ ghế."),
                    ("K2.2", "Xây dựng endpoint SSR trang chia sẻ (<code>GET /share/movies/:id</code>) chứa thẻ Open Graph và redirect về SPA.", "Thứ Tư (10/12)", "Đáp ứng đúng yêu cầu Mục 2.3: SSR chỉ dùng cho trang chia sẻ."),
                    ("K2.3", "Xây dựng cơ chế Giữ ghế tạm thời (seat reservation lock có TTL 10 phút, tránh xung đột race condition / overbooking).", "Thứ Năm (11/12)", "Phối hợp với Nhật (24120110) để giữ ghế trong lúc khách đang thanh toán."),
                    ("K2.4", "Xây dựng bảo mật liên dịch vụ (Server-to-Server): Xác thực Internal API Key và Verify Webhook thanh toán từ Payment API.", "Thứ Sáu (12/12)", "<b>BÀN GIAO:</b> Phối hợp với Nhật (Payment) và Khang (Notification) để kết nối luồng nội bộ."),
                    ("K2.5", "Viết Unit test & API Integration test (Vitest + Supertest) cho services/api đạt độ phủ coverage >= 60%.", "Chủ Nhật (14/12)", "Chạy kiểm thử trên GitHub Actions CI, đảm bảo đạt chuẩn Mục 3.2.")
                ]
            },
            {
                "week_num": "TUẦN 3: GIAO DỊCH ĐẶT VÉ TRỌN VẸN, TRIỂN KHAI CLOUD & BÁO CÁO",
                "goal": "Hoàn tất nghiệp vụ Booking transaction, Deploy ứng dụng lên Cloud công khai và tổng hợp báo cáo.",
                "tasks": [
                    ("K3.1", "Viết API Booking Transaction (Tạo đơn, lưu vé, tích hợp trừ ghế, gọi Payment intent và kích hoạt Notification).", "Thứ Ba (16/12)", "<b>BÀN GIAO:</b> Kết nối với giao diện Checkout của Nguyên để hoàn thành luồng đặt vé."),
                    ("K3.2", "Triển khai hệ thống lên Cloud: Front-end lên Vercel, 3 API Services và PostgreSQL lên Render/DigitalOcean.", "Thứ Năm (18/12)", "Đảm bảo có URL công khai chạy thực tế theo đúng yêu cầu Mục 4.1."),
                    ("K3.3", "Kiểm tra toàn diện bảo mật: CORS whitelist, rate limit, statement_timeout DB, che thông tin nhạy cảm trong response DTO.", "Thứ Sáu (19/12)", "Rà soát lại toàn bộ tiêu chí bảo mật Mục 3.1 của đồ án."),
                    ("K3.4", "Chủ trì tổng hợp Báo cáo kỹ thuật đồ án (PDF), sơ đồ kiến trúc SOA, báo cáo coverage services/api >= 60%.", "Chủ Nhật (21/12)", "Đóng gói toàn bộ sản phẩm nộp, video demo và slide báo cáo.")
                ]
            }
        ]
    },
    {
        "filename": "nhat.pdf",
        "name": "Nguyễn Hoàng Nhật",
        "id": "24120110",
        "role": "Kỹ sư Backend • Payment API & Bảo mật Giao dịch • Đo tải Hiệu năng",
        "summary": """
<b>Phạm vi phụ trách tổng thể:</b><br/>
• Làm chủ dịch vụ <b>services/payment-api</b> (Cổng 4002, kết nối CSDL <code>cinema_payment</code>).<br/>
• Xây dựng toàn bộ hệ thống giả lập cổng thanh toán trực tuyến (tạo payment intent, xử lý giao dịch thành công/thất bại/hết hạn, hủy vé & hoàn tiền).<br/>
• Xây dựng cơ chế bảo mật Webhook ký mã HMAC SHA-256 kèm timestamp và chống Replay attack.<br/>
• Thực hiện đo tải hiệu năng bằng công cụ <b>Autocannon</b> cho các endpoint trọng yếu và lập báo cáo tối ưu hóa CSDL (EXPLAIN ANALYZE).
""",
        "weeks": [
            {
                "week_num": "TUẦN 1: THIẾT KẾ CSDL PAYMENT, CỔNG THANH TOÁN & BẢO MẬT DOS",
                "goal": "Thiết lập CSDL payment, tạo API khởi tạo giao dịch thanh toán và cấu hình rate limiting.",
                "tasks": [
                    ("N1.1", "Viết Knex migrations & seeds cho CSDL <code>cinema_payment</code> (bảng payments, payment_transactions, refund_requests).", "Thứ Tư (03/12)", "Độc lập. Khởi tạo schema lưu trữ thông tin giao dịch."),
                    ("N1.2", "Viết API <code>POST /payments/create-intent</code> (tạo phiên thanh toán giả lập với mã giao dịch, số tiền, hạn thời gian 15 phút).", "Thứ Sáu (05/12)", "<b>BÀN GIAO:</b> Cung cấp DTO thanh toán cho Kiên (services/api) và Nguyên (Front-end)."),
                    ("N1.3", "Cấu hình Bảo mật chống DoS cho Payment API: rate-limit chặt chẽ theo IP/route, pageSize <= 100, giới hạn body payload.", "Chủ Nhật (07/12)", "Đảm bảo tuân thủ mục 3.1: phòng chống tấn công từ chối dịch vụ.")
                ]
            },
            {
                "week_num": "TUẦN 2: XỬ LÝ THANH TOÁN, WEBHOOK KÝ HMAC & BẢO MẬT SERVER-TO-SERVER",
                "goal": "Hoàn thiện quy trình giả lập thanh toán, cơ chế webhook ký mã an toàn và kiểm thử tự động.",
                "tasks": [
                    ("N2.1", "Xây dựng API xử lý kết quả thanh toán giả lập (cho phép giả lập thành công, thất bại, thẻ không đủ tiền).", "Thứ Ba (09/12)", "Phục vụ cho giao diện chọn phương thức thanh toán của Nguyên."),
                    ("N2.2", "Xây dựng Webhook Sender ký mã HMAC SHA-256: bắn webhook về services/api kèm timestamp và signature để chống giả mạo.", "Thứ Năm (11/12)", "<b>BÀN GIAO:</b> Phối hợp với Kiên (services/api) để verify chữ ký HMAC khi cập nhật vé."),
                    ("N2.3", "Viết cơ chế bảo mật gọi API nội bộ bằng API Key với thuật toán so sánh an toàn thời gian (timing-safe comparison).", "Thứ Sáu (12/12)", "Tuân thủ yêu cầu Bảo mật server-to-server Mục 3.1."),
                    ("N2.4", "Viết Unit test & Integration test cho Payment API bằng Vitest + Supertest (tối thiểu 8 test cases).", "Chủ Nhật (14/12)", "Đảm bảo toàn bộ test case thanh toán chạy xanh trên CI.")
                ]
            },
            {
                "week_num": "TUẦN 3: LUỒNG HỦY VÉ/HOÀN TIỀN, ĐO TẢI AUTOCANNON & BÁO CÁO HIỆU NĂNG",
                "goal": "Xử lý hủy vé hoàn tiền theo chính sách, đo tải áp lực hệ thống và viết báo cáo hiệu năng.",
                "tasks": [
                    ("N3.1", "Xây dựng API Xử lý Hủy vé & Hoàn tiền (Refund flow) theo chính sách hủy vé quy định trong đề bài.", "Thứ Ba (16/12)", "Phối hợp với Khang (Notification) để gửi mail thông báo hoàn tiền."),
                    ("N3.2", "Thực hiện đo tải hiệu năng bằng công cụ <b>Autocannon</b> cho các API: Lịch chiếu, Trạng thái ghế, Thanh toán.", "Thứ Năm (18/12)", "Mục tiêu: Đạt < 200ms cho API danh sách và < 100ms cho trạng thái ghế."),
                    ("N3.3", "Chạy phân tích truy vấn <code>EXPLAIN ANALYZE</code> trên PostgreSQL để chứng minh việc đánh chỉ mục (Index) hiệu quả.", "Thứ Sáu (19/12)", "Thu thập kết quả đo đạc và biểu đồ để đưa vào báo cáo đồ án."),
                    ("N3.4", "Viết chương Báo cáo: 'Bảo mật Giao dịch Server-to-Server, Chống DoS và Kết quả Đo tải Hiệu năng'.", "Chủ Nhật (21/12)", "Bàn giao nội dung cho Kiên tổng hợp báo cáo nhóm.")
                ]
            }
        ]
    },
    {
        "filename": "khang.pdf",
        "name": "Trần Hoài Bảo Khang",
        "id": "24120069",
        "role": "Kỹ sư Backend • Notification API & Dịch vụ Vé Điện tử QR • Mailpit",
        "summary": """
<b>Phạm vi phụ trách tổng thể:</b><br/>
• Làm chủ dịch vụ <b>services/notification-api</b> (Cổng 4003, kết nối CSDL <code>cinema_notification</code>).<br/>
• Xây dựng hệ sinh thái thông báo email: tích hợp máy chủ SMTP Mailpit giả lập, thiết kế template email HTML tiếng Việt chuẩn responsive.<br/>
• Xây dựng module tạo mã QR Code cho vé điện tử (dùng thư viện <code>qrcode</code>) và nhúng trực tiếp vào vé gửi khách hàng.<br/>
• Đảm bảo an toàn bảo mật email: chống tấn công XSS qua email HTML, lọc và escape dữ liệu người dùng trước khi gửi.
""",
        "weeks": [
            {
                "week_num": "TUẦN 1: THIẾT KẾ CSDL NOTIFICATION, MAILPIT SMTP & MÃ HÓA QR VÉ",
                "goal": "Thiết lập CSDL thông báo, kết nối thành công Mailpit và xây dựng module sinh mã QR vé.",
                "tasks": [
                    ("Kh1.1", "Viết Knex migrations & seeds cho CSDL <code>cinema_notification</code> (bảng notifications, email_logs, templates).", "Thứ Tư (03/12)", "Độc lập. Quản lý lịch sử gửi email và trạng thái gửi."),
                    ("Kh1.2", "Cấu hình Nodemailer kết nối với container Mailpit qua cổng SMTP 1025, kiểm tra gửi email thử nghiệm.", "Thứ Năm (04/12)", "Đảm bảo gửi và đọc được mail trực quan trên giao diện web Mailpit (cổng 8025)."),
                    ("Kh1.3", "Xây dựng service tạo ảnh mã QR (dùng thư viện <code>qrcode</code>) chứa mã đặt vé và thông tin xác thực vé điện tử.", "Chủ Nhật (07/12)", "<b>BÀN GIAO:</b> Module sinh QR sẵn sàng để nhúng vào vé điện tử và gửi qua email.")
                ]
            },
            {
                "week_num": "TUẦN 2: THIẾT KẾ MẪU EMAIL VÉ ĐIỆN TỬ, API GỬI VÉ & BẢO MẬT XSS",
                "goal": "Hoàn thiện template vé điện tử QR, API nhận yêu cầu gửi vé nội bộ và phòng chống XSS.",
                "tasks": [
                    ("Kh2.1", "Thiết kế template email HTML Vé điện tử: đầy đủ logo rạp, thông tin phim, suất chiếu, số ghế, combo bắp nước, ảnh mã QR.", "Thứ Ba (09/12)", "Thiết kế chuẩn responsive trên cả desktop và điện thoại di động."),
                    ("Kh2.2", "Viết API nội bộ <code>POST /notifications/send-ticket</code>: nhận payload vé từ services/api / Payment API và gửi mail tự động.", "Thứ Năm (11/12)", "<b>BÀN GIAO:</b> Tích hợp với Kiên và Nhật để sau khi thanh toán là email tự gửi đi."),
                    ("Kh2.3", "Áp dụng cơ chế phòng chống XSS: escape toàn bộ dữ liệu người dùng (tên, email, ghi chú) trước khi render template email HTML.", "Thứ Sáu (12/12)", "Tuân thủ yêu cầu Injection, XSS trong bảng bảo mật Mục 3.1."),
                    ("Kh2.4", "Viết Unit test cho Notification API (Vitest): test hàm render template, hàm sinh QR, gửi mail giả lập (>= 8 test cases).", "Chủ Nhật (14/12)", "Đảm bảo code coverage đạt chuẩn quy định của đề bài.")
                ]
            },
            {
                "week_num": "TUẦN 3: EMAIL XÁC THỰC TÀI KHOẢN, THÔNG BÁO HỦY VÉ & BÁO CÁO KIỂM THỬ",
                "goal": "Hoàn tất email kích hoạt tài khoản và thông báo hủy vé, hỗ trợ test tích hợp và viết báo cáo.",
                "tasks": [
                    ("Kh3.1", "Xây dựng mẫu email và API gửi mã xác thực tài khoản khi khách hàng đăng ký thành viên mới.", "Thứ Ba (16/12)", "Phối hợp với Nghĩa (Front-end Auth) để kiểm tra luồng kích hoạt tài khoản."),
                    ("Kh3.2", "Xây dựng mẫu email thông báo hủy vé & xác nhận hoàn tiền khi khách hàng thực hiện hủy vé thành công.", "Thứ Năm (18/12)", "Kết nối với flow hủy vé của Nhật (Payment API)."),
                    ("Kh3.3", "Kiểm thử hộp thư giả lập Mailpit: giả lập gửi hàng loạt vé và kiểm tra độ trễ, tính toàn vẹn của mã QR khi quét.", "Thứ Sáu (19/12)", "Chụp ảnh minh chứng giao diện Mailpit để đưa vào báo cáo đồ án."),
                    ("Kh3.4", "Viết chương Báo cáo: 'Dịch vụ Thông báo & Vé điện tử QR, Kiểm thử Đơn vị & Tích hợp qua Mailpit'.", "Chủ Nhật (21/12)", "Bàn giao nội dung cho Kiên tổng hợp báo cáo nhóm.")
                ]
            }
        ]
    },
    {
        "filename": "nguyen.pdf",
        "name": "Nguyễn Công Nguyên",
        "id": "24120106",
        "role": "Kỹ sư Front-end • Khách hàng & Luồng Đặt vé • Sơ đồ Ghế Trực quan",
        "summary": """
<b>Phạm vi phụ trách tổng thể:</b><br/>
• Làm chủ trải nghiệm Front-end phía khách hàng (Client UI) tại <b>apps/web</b>.<br/>
• Xây dựng Trang chủ, Tìm kiếm phim với Autocomplete gợi ý, Bộ lọc phim nâng cao (rạp, ngày, định dạng 2D/3D/IMAX, khung giờ).<br/>
• <b>Trọng tâm kỹ thuật:</b> Xây dựng Component <b>Sơ đồ phòng chiếu & chọn ghế trực quan (SeatMap Component)</b> với phân loại ghế (thường, VIP, đôi), đồng bộ trạng thái liên tục và chống chọn ghế lẻ.<br/>
• Xây dựng luồng Đặt vé trọn vẹn: Chọn bắp nước, Form nhập thông tin khách hàng (Guest checkout / Thành viên), Giao diện thanh toán giả lập.<br/>
• Tối ưu hiệu năng Front-end: Lazy loading route, bundle size <= 250 KB gzip, tối ưu Lighthouse Performance >= 80.
""",
        "weeks": [
            {
                "week_num": "TUẦN 1: GIAO DIỆN TRANG CHỦ, TÌM KIẾM PHIM VỚI GỢI Ý & BỘ LỌC SUẤT CHIẾU",
                "goal": "Xây dựng giao diện trang chủ, thanh tìm kiếm thông minh và bộ lọc suất chiếu chuẩn responsive.",
                "tasks": [
                    ("Ng1.1", "Xây dựng giao diện Trang chủ & Danh sách phim đang chiếu / sắp chiếu dùng Tailwind CSS 4 và shadcn/ui.", "Thứ Tư (03/12)", "Đảm bảo responsive 3 kích thước: 360px (mobile), 768px (tablet), 1280px (desktop)."),
                    ("Ng1.2", "Xây dựng thanh tìm kiếm có gợi ý tự động (Autocomplete) khi người dùng gõ tên phim hoặc diễn viên.", "Thứ Sáu (05/12)", "Dùng TanStack Query debounce gọi API tìm kiếm từ services/api của Kiên."),
                    ("Ng1.3", "Xây dựng Bộ lọc Suất chiếu đa chiều: lọc theo Cụm rạp, Ngày chiếu, Định dạng (2D, 3D, IMAX) và Khung giờ.", "Chủ Nhật (07/12)", "<b>BÀN GIAO:</b> Hoàn thành trang Danh sách & Lịch chiếu, người dùng có thể click chọn suất chiếu.")
                ]
            },
            {
                "week_num": "TUẦN 2: THIẾT KẾ COMPONENT SƠ ĐỒ GHẾ TRỰC QUAN & CHỌN BẮP NƯỚC",
                "goal": "Xây dựng component chọn ghế trực quan (SeatMap), kiểm tra quy tắc ghế và chọn combo bắp nước.",
                "tasks": [
                    ("Ng2.1", "Xây dựng <b>SeatMap Component</b>: Ma trận ghế trực quan phân màu rõ ràng: Ghế thường, Ghế VIP, Ghế đôi (Couple).", "Thứ Ba (09/12)", "Nhận danh sách ghế và trạng thái từ API của Kiên (24120079)."),
                    ("Ng2.2", "Xây dựng logic chọn ghế: Kiểm tra quy tắc không để trống ghế lẻ ở giữa, hiển thị tổng tiền tức thời bằng VNĐ.", "Thứ Năm (11/12)", "Xử lý bằng Flux pattern (React Context + useReducer) theo yêu cầu Mục 1."),
                    ("Ng2.3", "Xây dựng Component Chọn Combo Bắp Nước: tăng giảm số lượng, tính tiền tự động cộng dồn vào hóa đơn.", "Thứ Sáu (12/12)", "Hiển thị chi tiết từng combo và giá tiền tương ứng."),
                    ("Ng2.4", "Viết Component Test bằng React Testing Library cho <b>SeatMap Component</b> (kiểm tra click chọn ghế, đổi màu).", "Chủ Nhật (14/12)", "Đáp ứng yêu cầu Mục 3.2: Tối thiểu 2 component được kiểm thử bằng RTL.")
                ]
            },
            {
                "week_num": "TUẦN 3: FORM ĐẶT VÉ TRỌN VẸN, KẾT NỐI THANH TOÁN & TỐI ƯU HIỆU NĂNG",
                "goal": "Hoàn tất quy trình Guest checkout / Member checkout, kết nối thanh toán và tối ưu bundle size.",
                "tasks": [
                    ("Ng3.1", "Xây dựng Form nhập thông tin đặt vé bằng <code>react-hook-form</code> kết hợp <code>zod</code> (hỗ trợ cả Guest checkout và Thành viên).", "Thứ Ba (16/12)", "Validate chặt chẽ email, số điện thoại, hiển thị lỗi cạnh trường nhập (WCAG AA)."),
                    ("Ng3.2", "Xây dựng Màn hình Thanh toán giả lập: kết nối API của Nhật (24120110), đếm ngược thời gian thanh toán (15 phút).", "Thứ Năm (18/12)", "<b>BÀN GIAO:</b> Kết nối hoàn chỉnh từ Chọn suất -> Ghế -> Bắp nước -> Thanh toán."),
                    ("Ng3.3", "Xây dựng Màn hình Hoàn tất đặt vé: hiển thị thông tin vé điện tử, mã đặt chỗ và mã QR vé (nhận từ Khang).", "Thứ Sáu (19/12)", "Cho phép người dùng in vé hoặc tải mã QR về máy."),
                    ("Ng3.4", "Tối ưu hóa Front-end: Áp dụng lazy loading cho các routes, <code>loading='lazy'</code> cho ảnh poster, kiểm tra Lighthouse >= 80.", "Chủ Nhật (21/12)", "Viết phần Báo cáo: 'Kiến trúc Front-end Khách hàng, Luồng Flux và Tối ưu Hiệu năng Bundle'.")
                ]
            }
        ]
    },
    {
        "filename": "nghia.pdf",
        "name": "Hoàng Trọng Nghĩa",
        "id": "24120103",
        "role": "Kỹ sư Front-end • Portal Quản trị & Nhân viên • E2E Playwright & Video Demo",
        "summary": """
<b>Phạm vi phụ trách tổng thể:</b><br/>
• Xây dựng Hệ thống Xác thực Front-end: Đăng nhập, Đăng ký, Quên mật khẩu, Xác thực email (Auth Flux Context + JWT Memory).<br/>
• Xây dựng Trang Tra cứu Vé điện tử bằng mã đặt chỗ (dành cho Khách vãng lai và Thành viên xem lại lịch sử).<br/>
• Xây dựng <b>Portal Quản trị & Quản lý rạp (Admin & Manager)</b>: Quản lý cụm rạp, phòng chiếu, phim, lên lịch suất chiếu và mở bán vé.<br/>
• Xây dựng <b>Giao diện Nhân viên soát vé (Staff Check-in)</b>: Quét mã QR hoặc nhập mã đặt chỗ để check-in khán giả tại cửa rạp.<br/>
• Xây dựng <b>Dashboard Thống kê Doanh thu</b> (biểu đồ Recharts).<br/>
• Viết kịch bản kiểm thử toàn diện <b>End-to-End bằng Playwright</b> và chịu trách nhiệm chính sản xuất <b>Video Demo đồ án</b>.
""",
        "weeks": [
            {
                "week_num": "TUẦN 1: GIAO DIỆN AUTH TOÀN DIỆN, QUẢN LÝ JWT & TRANG TRA CỨU VÉ",
                "goal": "Xây dựng toàn bộ giao diện Auth phía client và trang tra cứu vé độc lập cho khách vãng lai.",
                "tasks": [
                    ("Nh1.1", "Xây dựng Giao diện Đăng nhập & Đăng ký tài khoản (hỗ trợ xác thực email) dùng <code>react-hook-form</code> và <code>zod</code>.", "Thứ Tư (03/12)", "Kết nối trực tiếp API Auth của Kiên (24120079)."),
                    ("Nh1.2", "Xây dựng AuthContext & Reducer (Flux pattern): Lưu JWT Access token trong bộ nhớ (RAM), tự động gọi refresh token qua cookie.", "Thứ Sáu (05/12)", "<b>BÀN GIAO:</b> Cung cấp hook <code>useAuth()</code> cho toàn bộ ứng dụng kiểm tra đăng nhập."),
                    ("Nh1.3", "Xây dựng Trang Tra cứu Vé Đặt: cho phép khách vãng lai nhập Mã đặt chỗ để tra cứu vé, trạng thái thanh toán và in lại vé.", "Chủ Nhật (07/12)", "Hoàn thành một trong các luồng chính của khách vãng lai theo Mục 2.2.")
                ]
            },
            {
                "week_num": "TUẦN 2: PORTAL QUẢN TRỊ ADMIN/MANAGER, LÊN LỊCH CHIẾU & MỞ BÁN",
                "goal": "Xây dựng trang quản trị hệ thống, quản lý rạp/phim và vòng đời suất chiếu.",
                "tasks": [
                    ("Nh2.1", "Xây dựng Layout Dashboard Quản trị và phân quyền hiển thị theo Role (Admin toàn quyền, Manager chỉ quản lý rạp mình).", "Thứ Ba (09/12)", "Bảo vệ các route quản trị ở Front-end kết hợp kiểm tra từ server."),
                    ("Nh2.2", "Xây dựng Bảng dữ liệu (DataTable Component) quản lý Phim, Phòng chiếu và Bảng giá vé (sử dụng shadcn/ui).", "Thứ Năm (11/12)", "Hỗ trợ phân trang, tìm kiếm và lọc dữ liệu."),
                    ("Nh2.3", "Xây dựng Giao diện Lên lịch Suất chiếu: tạo suất chiếu, gán phòng chiếu, chuyển trạng thái vòng đời (<code>on_sale -> started -> completed</code>).", "Thứ Bảy (13/12)", "<b>BÀN GIAO:</b> Manager tạo và mở bán suất chiếu thật để Nguyên (24120106) kiểm thử đặt vé."),
                    ("Nh2.4", "Viết Component Test bằng React Testing Library cho <b>DataTable Component</b> (kiểm tra render bảng, phân trang).", "Chủ Nhật (14/12)", "Đáp ứng tiêu chuẩn kiểm thử component Mục 3.2.")
                ]
            },
            {
                "week_num": "TUẦN 3: GIAO DIỆN SOÁT VÉ STAFF, DASHBOARD THỐNG KÊ, E2E TEST & VIDEO DEMO",
                "goal": "Xây dựng tính năng soát vé, biểu đồ thống kê, kịch bản Playwright E2E và dựng video demo nộp bài.",
                "tasks": [
                    ("Nh3.1", "Xây dựng Trang Soát vé dành cho Nhân viên (Staff Check-in): quét mã QR bằng camera hoặc nhập mã vé để xác thực khán giả vào rạp.", "Thứ Ba (16/12)", "Kết nối API check-in của services/api, chuyển trạng thái vé thành <code>checked_in</code>."),
                    ("Nh3.2", "Xây dựng Dashboard Báo cáo Doanh thu bằng thư viện <b>Recharts</b>: biểu đồ doanh thu theo phim, theo rạp, tỷ lệ lấp đầy phòng chiếu.", "Thứ Năm (18/12)", "Đáp ứng yêu cầu thống kê doanh thu và báo cáo quản trị."),
                    ("Nh3.3", "Viết kịch bản kiểm thử End-to-End bằng <b>Playwright</b>: chạy tự động toàn bộ 5 luồng nghiệp vụ chính trên môi trường Docker.", "Thứ Bảy (20/12)", "Đáp ứng yêu cầu kiểm thử E2E Mục 3.2."),
                    ("Nh3.4", "Sản xuất <b>Video Demo</b> chất lượng cao (thời lượng tối đa 15 phút): trình bày đầy đủ 5 luồng nghiệp vụ trên bản triển khai cloud.", "Chủ Nhật (21/12)", "Hoàn thành sản phẩm nộp quan trọng theo Mục 4.1 của đề bài.")
                ]
            }
        ]
    }
]

def generate_pdf(member):
    filepath = member["filename"]
    doc = SimpleDocTemplate(
        filepath,
        pagesize=A4,
        rightMargin=28,
        leftMargin=28,
        topMargin=26,
        bottomMargin=26
    )

    story = []

    # Header Card
    header_data = [
        [
            Paragraph("<b>ĐỒ ÁN PHÁT TRIỂN ỨNG DỤNG WEB • CINEMA TICKET BOOKING SYSTEM</b>", style_title)
        ],
        [
            Paragraph("BẢN KẾ HOẠCH & PHÂN CHIA KHỐI LƯỢNG CÔNG VIỆC CHI TIẾT (3 TUẦN SPRINT)", style_subtitle)
        ]
    ]
    t_header = Table(header_data, colWidths=[538])
    t_header.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), BG_LIGHT),
        ('BOX', (0,0), (-1,-1), 1.5, SECONDARY),
        ('ALIGN', (0,0), (-1,-1), 'CENTER'),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('TOPPADDING', (0,0), (-1,-1), 8),
        ('BOTTOMPADDING', (0,0), (-1,-1), 8),
    ]))
    story.append(t_header)
    story.append(Spacer(1, 8))

    # Member Info Card
    info_data = [
        [
            Paragraph("<b>Họ và tên:</b>", style_body_bold),
            Paragraph(f"<font color='#1e1b4b'><b>{member['name']}</b></font>", style_body),
            Paragraph("<b>Mã số sinh viên:</b>", style_body_bold),
            Paragraph(f"<b>{member['id']}</b>", style_body),
        ],
        [
            Paragraph("<b>Vai trò chính:</b>", style_body_bold),
            Paragraph(f"<b>{member['role']}</b>", style_body),
            Paragraph("<b>Thời lượng cam kết:</b>", style_body_bold),
            Paragraph("~32 - 35 giờ (10 - 12 giờ/tuần)", style_body),
        ]
    ]
    t_info = Table(info_data, colWidths=[80, 218, 110, 130])
    t_info.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#f1f5f9')),
        ('BOX', (0,0), (-1,-1), 1, BORDER_COLOR),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
        ('LEFTPADDING', (0,0), (-1,-1), 8),
        ('RIGHTPADDING', (0,0), (-1,-1), 8),
    ]))
    story.append(t_info)
    story.append(Spacer(1, 8))

    # Section 1: Technical Standards & Rules
    story.append(Paragraph("PHẦN 1: MÔ HÌNH KỸ THUẬT, QUY TẮC NHÁNH (BRANCH) & CHUẨN COMMIT (BẮT BUỘC)", style_h1))
    story.append(HRFlowable(width="100%", thickness=1.5, color=SECONDARY, spaceBefore=2, spaceAfter=5))
    story.append(Paragraph(COMMON_TECHNICAL_STANDARDS, style_body))
    story.append(Spacer(1, 10))

    # Section 2: Individual Summary
    story.append(Paragraph("PHẦN 2: TÓM TẮT PHẠM VI TRÁCH NHIỆM & KHỐI LƯỢNG CÔNG VIỆC CỦA BẠN", style_h1))
    story.append(HRFlowable(width="100%", thickness=1.5, color=SECONDARY, spaceBefore=2, spaceAfter=5))
    story.append(Paragraph(member["summary"], style_body))
    story.append(Spacer(1, 10))

    # Page Break for clean 3-week plan presentation
    story.append(PageBreak())

    # Section 3: 3-Week Detailed Plan
    story.append(Paragraph("PHẦN 3: KẾ HOẠCH HÀNH ĐỘNG CHI TIẾT THEO TỪNG TUẦN (3 TUẦN SPRINT)", style_h1))
    story.append(HRFlowable(width="100%", thickness=1.5, color=SECONDARY, spaceBefore=2, spaceAfter=5))
    story.append(Paragraph("<i>Lưu ý: Mọi đầu việc đều có hạn chót (Deadline) cụ thể và mô tả quy trình tuần tự bàn giao giữa các thành viên.</i>", style_body_italic))
    story.append(Spacer(1, 6))

    for week in member["weeks"]:
        story.append(Paragraph(f"<b>{week['week_num']}</b>", style_h2))
        story.append(Paragraph(f"<b>Mục tiêu tuần:</b> {week['goal']}", style_body_italic))
        story.append(Spacer(1, 3))

        # Table for tasks
        table_rows = [
            [
                Paragraph("Mã", style_cell_header),
                Paragraph("Nội dung chi tiết đầu việc", style_cell_header),
                Paragraph("Hạn chót (Deadline)", style_cell_header),
                Paragraph("Quy trình tuần tự & Phụ thuộc thành viên khác", style_cell_header),
            ]
        ]

        for code, desc, dl, dep in week["tasks"]:
            table_rows.append([
                Paragraph(f"<b>{code}</b>", style_cell_bold),
                Paragraph(desc, style_cell),
                Paragraph(f"<b><font color='#b45309'>{dl}</font></b>", style_cell),
                Paragraph(dep, style_cell),
            ])

        t_tasks = Table(table_rows, colWidths=[35, 235, 105, 163])
        t_tasks.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,0), PRIMARY),
            ('ALIGN', (0,0), (-1,-1), 'LEFT'),
            ('VALIGN', (0,0), (-1,-1), 'TOP'),
            ('GRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
            ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, BG_LIGHT]),
            ('TOPPADDING', (0,0), (-1,-1), 4.5),
            ('BOTTOMPADDING', (0,0), (-1,-1), 4.5),
            ('LEFTPADDING', (0,0), (-1,-1), 5),
            ('RIGHTPADDING', (0,0), (-1,-1), 5),
        ]))
        story.append(t_tasks)
        story.append(Spacer(1, 8))

    # Section 4: Definition of Done & Team Sign-off
    story.append(Spacer(1, 6))
    story.append(Paragraph("PHẦN 4: TIÊU CHUẨN HOÀN THÀNH (DEFINITION OF DONE) VÀ ĐÁNH GIÁ ĐÓNG GÓP", style_h1))
    story.append(HRFlowable(width="100%", thickness=1.5, color=SECONDARY, spaceBefore=2, spaceAfter=5))
    
    dod_text = """
• <b>Quy định kiểm thử:</b> Mỗi module chức năng phải có unit test / integration test tự động (Vitest) với tối thiểu 8 trường hợp kiểm thử; độ bao phủ code của <b>services/api</b> đạt ít nhất 60% (chạy bằng <code>npm run test:coverage</code>).<br/>
• <b>Quy định Pull Request:</b> Không tự merge code vào <code>dev</code>; tạo PR có mô tả rõ ràng, đính kèm kết quả test, được ít nhất 1 thành viên review và CI Pipeline phải xanh.<br/>
• <b>Đánh giá cá nhân:</b> Bảng điểm cuối kỳ tính theo công thức: <b>Điểm cá nhân = Điểm nhóm × Hệ số đóng góp (0 – 1.2)</b> dựa trên lịch sử commit, Pull Request thực tế và phần trình bày khi demo.
"""
    story.append(Paragraph(dod_text, style_body))
    story.append(Spacer(1, 10))

    footer_text = Paragraph(
        "<div align='center'><font color='#64748b'>Tài liệu phân công nội bộ nhóm đồ án Cinema Ticket Booking System • Kế hoạch Sprint 3 tuần (30/11/2026 - 21/12/2026)</font></div>",
        style_body_italic
    )
    story.append(footer_text)

    doc.build(story)
    print(f"Generated {filepath} successfully (Size: {os.path.getsize(filepath)} bytes)")

for m in members_data:
    generate_pdf(m)

print("All 5 PDFs regenerated with exact rubric specifications!")
