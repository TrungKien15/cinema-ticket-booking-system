import os
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, HRFlowable, KeepTogether
)
from reportlab.graphics.shapes import Drawing, Rect, String, Line, Polygon
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUTPUT_PDF = os.path.join(SCRIPT_DIR, 'Cinema_Ticket_Booking_Technical_Report.pdf')

# Register Vietnamese-capable fonts (Arial on Windows; DejaVu/Liberation fallback on Linux)
FONT_CANDIDATES = [
    ('Arial', r'C:\Windows\Fonts\arial.ttf', r'C:\Windows\Fonts\arialbd.ttf', r'C:\Windows\Fonts\ariali.ttf'),
    (
        'DejaVu',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf',
    ),
]

FONT_REGULAR = 'Helvetica'
FONT_BOLD = 'Helvetica-Bold'
FONT_ITALIC = 'Helvetica-Oblique'

for name, reg, bold, italic in FONT_CANDIDATES:
    if os.path.exists(reg) and os.path.exists(bold):
        pdfmetrics.registerFont(TTFont(name, reg))
        pdfmetrics.registerFont(TTFont(f'{name}-Bold', bold))
        if os.path.exists(italic):
            pdfmetrics.registerFont(TTFont(f'{name}-Italic', italic))
            FONT_ITALIC = f'{name}-Italic'
        else:
            FONT_ITALIC = name
        FONT_REGULAR = name
        FONT_BOLD = f'{name}-Bold'
        break

PRIMARY = colors.HexColor('#1e1b4b')
SECONDARY = colors.HexColor('#4338ca')
ACCENT = colors.HexColor('#0f766e')
TEXT_DARK = colors.HexColor('#0f172a')
TEXT_MUTED = colors.HexColor('#475569')
BG_LIGHT = colors.HexColor('#f8fafc')
BG_SOFT = colors.HexColor('#eef2ff')
BORDER_COLOR = colors.HexColor('#cbd5e1')

styles = getSampleStyleSheet()
style_title = ParagraphStyle('TitleRep', fontName=FONT_BOLD, fontSize=18, leading=23, textColor=PRIMARY, alignment=1)
style_subtitle = ParagraphStyle('SubRep', fontName=FONT_REGULAR, fontSize=10.5, leading=15, textColor=SECONDARY, alignment=1)
style_h1 = ParagraphStyle('H1Rep', fontName=FONT_BOLD, fontSize=12.5, leading=17, textColor=SECONDARY, spaceBefore=12, spaceAfter=6)
style_h2 = ParagraphStyle('H2Rep', fontName=FONT_BOLD, fontSize=10.5, leading=14, textColor=PRIMARY, spaceBefore=8, spaceAfter=4)
style_body = ParagraphStyle('BodyRep', fontName=FONT_REGULAR, fontSize=8.8, leading=13, textColor=TEXT_DARK, spaceAfter=4)
style_note = ParagraphStyle('NoteRep', fontName=FONT_ITALIC, fontSize=8.2, leading=11.5, textColor=TEXT_MUTED, spaceAfter=4)
style_cell = ParagraphStyle('CellRep', fontName=FONT_REGULAR, fontSize=8.0, leading=11, textColor=TEXT_DARK)
style_cell_bold = ParagraphStyle('CellBoldRep', fontName=FONT_BOLD, fontSize=8.0, leading=11, textColor=TEXT_DARK)
style_cell_header = ParagraphStyle('CellHdrRep', fontName=FONT_BOLD, fontSize=8.2, leading=11, textColor=colors.white)


def styled_table(data, col_widths, header_bg=PRIMARY):
    table = Table(data, colWidths=col_widths, repeatRows=1)
    table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), header_bg),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, BG_LIGHT]),
        ('GRID', (0, 0), (-1, -1), 0.5, BORDER_COLOR),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 6),
        ('RIGHTPADDING', (0, 0), (-1, -1), 6),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
    ]))
    return table


def draw_arrow(d, x1, y1, x2, y2, stroke_color=SECONDARY, label=None, lx=None, ly=None):
    d.add(Line(x1, y1, x2, y2, strokeColor=stroke_color, strokeWidth=1.1))
    # Simple arrowhead at (x2, y2)
    dx = x2 - x1
    dy = y2 - y1
    length = (dx * dx + dy * dy) ** 0.5 or 1.0
    ux, uy = dx / length, dy / length
    px, py = -uy, ux
    size = 5
    p1 = (x2, y2)
    p2 = (x2 - ux * size + px * 2.8, y2 - uy * size + py * 2.8)
    p3 = (x2 - ux * size - px * 2.8, y2 - uy * size - py * 2.8)
    d.add(Polygon([p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]], fillColor=stroke_color, strokeColor=stroke_color))
    if label:
        d.add(String(lx if lx is not None else (x1 + x2) / 2, ly if ly is not None else (y1 + y2) / 2 + 4,
                     label, fontName=FONT_REGULAR, fontSize=6.7, fillColor=TEXT_MUTED, textAnchor='middle'))


def draw_box(d, x, y, w, h, title, lines, fill=BG_SOFT, stroke=SECONDARY, title_color=PRIMARY):
    d.add(Rect(x, y, w, h, rx=5, ry=5, fillColor=fill, strokeColor=stroke, strokeWidth=1.1))
    d.add(String(x + w / 2, y + h - 13, title, fontName=FONT_BOLD, fontSize=8.0, fillColor=title_color, textAnchor='middle'))
    cy = y + h - 25
    for line in lines:
        d.add(String(x + w / 2, cy, line, fontName=FONT_REGULAR, fontSize=6.9, fillColor=TEXT_DARK, textAnchor='middle'))
        cy -= 9.5


def build_soa_diagram():
    """Creates a clean vector SOA architecture diagram compatible with ReportLab PDF."""
    d = Drawing(495, 250)
    # Border container
    d.add(Rect(0, 0, 495, 250, rx=6, ry=6, fillColor=colors.white, strokeColor=BORDER_COLOR, strokeWidth=0.8))
    d.add(String(247.5, 236, 'SƠ ĐỒ KIẾN TRÚC HƯỚNG DỊCH VỤ (SOA) — CINEMA TICKET BOOKING',
                 fontName=FONT_BOLD, fontSize=9.0, fillColor=PRIMARY, textAnchor='middle'))

    # Client tier (Top)
    draw_box(d, 20, 178, 285, 48, 'apps/web — React 19 SPA (:5173 / Vercel)',
             ['Vite 6 • React Router 8 • TanStack Query 5 • Flux Booking • Recharts',
              'Access Token (RAM) + Refresh Cookie HttpOnly • Zod Validation'],
             fill=colors.HexColor('#eff6ff'), stroke=colors.HexColor('#2563eb'))
    draw_box(d, 330, 178, 145, 48, 'Social / Search Crawlers',
             ['Open Graph Link Preview', '(SSR GET /share/movies/:id)'],
             fill=colors.HexColor('#f1f5f9'), stroke=TEXT_MUTED)

    # Core API (Left-mid)
    draw_box(d, 20, 92, 165, 58, 'services/api — Core API (:4001)',
             ['Auth, RBAC (5 roles), Catalog, Showtimes',
              'Seat Lock (TTL 10m), Booking, Check-in',
              'Revenue Report • Swagger /api/docs'],
             fill=colors.HexColor('#eef2ff'), stroke=SECONDARY)

    # Payment API (Center-mid)
    draw_box(d, 205, 92, 135, 58, 'services/payment-api (:4002)',
             ['Payment Intent & Attempts',
              'Webhook Outbox (SKIP LOCKED)',
              'Refund Idempotency & Policy'],
             fill=colors.HexColor('#ecfdf5'), stroke=ACCENT)

    # Notification API (Right-mid)
    draw_box(d, 355, 92, 120, 58, 'services/notification-api (:4003)',
             ['QR PNG Builder (CID)',
              'Ticket / Verify / Cancel Mail',
              'Nodemailer + XSS Escape'],
             fill=colors.HexColor('#fff7ed'), stroke=colors.HexColor('#ea580c'))

    # Databases + Mailpit + Shared (Bottom)
    draw_box(d, 20, 32, 125, 36, 'PostgreSQL 17: cinema_core',
             ['14 bảng • Partial Unique Index', 'SET statement_timeout = 5000'],
             fill=BG_LIGHT, stroke=PRIMARY)
    draw_box(d, 205, 32, 135, 36, 'PostgreSQL 17: cinema_payment',
             ['4 bảng • Outbox Partial Index', 'Unique Attempt / Refund'],
             fill=BG_LIGHT, stroke=ACCENT)
    draw_box(d, 355, 32, 120, 36, 'cinema_notification + Mailpit',
             ['3 bảng • SMTP :1025 / UI :8025', 'Batch QR Integrity Verified'],
             fill=BG_LIGHT, stroke=colors.HexColor('#ea580c'))

    # Shared footer banner
    d.add(Rect(20, 7, 455, 18, rx=4, ry=4, fillColor=colors.HexColor('#f8fafc'), strokeColor=BORDER_COLOR, strokeWidth=0.8))
    d.add(String(247.5, 13, '@cinema/shared (Monorepo): Zod 4 Schemas • Role/Policy Constants • Network Origin Whitelist Utils',
                 fontName=FONT_BOLD, fontSize=7.4, fillColor=PRIMARY, textAnchor='middle'))

    # Arrows
    draw_arrow(d, 102, 178, 102, 150, stroke_color=colors.HexColor('#2563eb'), label='REST + JWT', lx=72, ly=162)
    draw_arrow(d, 255, 178, 255, 150, stroke_color=ACCENT, label='Pay Attempt', lx=285, ly=162)
    draw_arrow(d, 402, 178, 165, 150, stroke_color=TEXT_MUTED, label='SSR OG', lx=320, ly=167)

    # S2S arrows
    draw_arrow(d, 185, 130, 205, 130, stroke_color=SECONDARY, label='Ed25519', lx=195, ly=136)
    draw_arrow(d, 205, 110, 185, 110, stroke_color=ACCENT, label='HMAC', lx=195, ly=99)
    draw_arrow(d, 185, 97, 355, 97, stroke_color=colors.HexColor('#ea580c'), label='X-Internal-Api-Key (fail-safe)', lx=270, ly=84)

    # DB arrows
    draw_arrow(d, 82, 92, 82, 68, stroke_color=PRIMARY)
    draw_arrow(d, 272, 92, 272, 68, stroke_color=ACCENT)
    draw_arrow(d, 415, 92, 415, 68, stroke_color=colors.HexColor('#ea580c'))

    return d


def build_pdf():
    doc = SimpleDocTemplate(
        OUTPUT_PDF,
        pagesize=A4,
        rightMargin=36,
        leftMargin=36,
        topMargin=36,
        bottomMargin=36,
        title='Báo Cáo Kỹ Thuật Đồ Án - Cinema Ticket Booking System',
        author='Trần Trung Kiên & Nhóm Phát Triển',
    )

    elements = []

    # Cover / Header
    elements.append(Spacer(1, 8))
    elements.append(Paragraph('BÁO CÁO KỸ THUẬT TỔNG HỢP ĐỒ ÁN', style_title))
    elements.append(Paragraph('HỆ THỐNG ĐẶT VÉ XEM PHIM TRỰC TUYẾN THEO KIẾN TRÚC HƯỚNG DỊCH VỤ (SOA)', style_subtitle))
    elements.append(Spacer(1, 6))
    elements.append(Paragraph('Cinema Ticket Booking System • Monorepo (apps/web, services/api, services/payment-api, services/notification-api, packages/shared)', style_note))
    elements.append(HRFlowable(width='100%', thickness=1.5, color=SECONDARY, spaceBefore=4, spaceAfter=10))

    # 1. Team Members
    elements.append(Paragraph('1. Thành Viên Nhóm & Phạm Vi Phụ Trách', style_h1))
    team_rows = [
        [Paragraph('Họ và tên', style_cell_header), Paragraph('MSSV', style_cell_header), Paragraph('Phạm vi & Hạng mục bàn giao chính', style_cell_header)],
        [Paragraph('<b>Trần Trung Kiên</b><br/>(Trưởng nhóm)', style_cell), Paragraph('24120079', style_cell),
         Paragraph('Kiến trúc Monorepo, Docker/CI, ERD Core DB (14 bảng), Auth JWT/Refresh Cookie, RBAC 5 roles & chống IDOR, Catalog/Showtimes/SSR Share, Seat Lock TTL, Booking Transaction, Check-in & Revenue Report API, OpenAPI 3.1, rà soát bảo mật K3.3, cấu hình Cloud K3.2 & tổng hợp K3.4 (coverage 89.5%).', style_cell)],
        [Paragraph('<b>Nguyễn Hoàng Nhật</b>', style_cell), Paragraph('24120110', style_cell),
         Paragraph('Dịch vụ Payment API (4002) & CSDL cinema_payment, Payment Intent/Attempt/Refund Idempotent, Outbox Worker + Webhook ký HMAC-SHA256, Ed25519 S2S JWT + Anti-DoS, đo tải Autocannon (N3.2) & EXPLAIN (ANALYZE, BUFFERS) PostgreSQL (N3.3).', style_cell)],
        [Paragraph('<b>Trần Hoài Bảo Khang</b>', style_cell), Paragraph('24120069', style_cell),
         Paragraph('Dịch vụ Notification API (4003) & CSDL cinema_notification, sinh mã QR PNG (CID), mẫu email tiếng Việt responsive & chống XSS (vé QR, xác thực tài khoản, hủy vé & hoàn tiền), kiểm thử Mailpit batch 25 vé & giải mã QR (Kh3.3).', style_cell)],
        [Paragraph('<b>Nguyễn Công Nguyên</b>', style_cell), Paragraph('24120106', style_cell),
         Paragraph('Giao diện SPA khách hàng (apps/web): Trang chủ, Tìm kiếm autocomplete, Lọc suất chiếu, Luồng đặt vé Flux 4 bước + SeatMap + luật ghế lẻ, Checkout Zod, Thanh toán đếm ngược 15 phút, Vé QR/In vé, Tra cứu vé & Tối ưu Bundle/Lighthouse (Performance 99/100).', style_cell)],
        [Paragraph('<b>Hoàng Trọng Nghĩa</b>', style_cell), Paragraph('24120103', style_cell),
         Paragraph('Giao diện Auth (Đăng nhập/Đăng ký/Xác thực), DataTable tái sử dụng, Portal Quản trị & Lập lịch suất chiếu, Soát vé Staff Check-in (camera jsQR/nhập mã), Dashboard Doanh thu (Recharts), bộ test E2E Playwright 5 luồng & Video Demo.', style_cell)],
    ]
    elements.append(styled_table(team_rows, [112, 58, 353]))

    # 2. SOA Architecture
    elements.append(Paragraph('2. Kiến Trúc Tổng Thể Hướng Dịch Vụ (SOA)', style_h1))
    elements.append(Paragraph(
        'Hệ thống vận hành trên Node.js >= 22 (ESM) với 5 workspace. Theo nguyên tắc tách biệt dữ liệu SOA, mỗi microservice '
        'quản lý một CSDL PostgreSQL 17 độc lập và chỉ giao tiếp qua RESTful HTTP/JSON có xác thực S2S. Riêng tính năng chia sẻ mạng xã hội '
        'dùng SSR trên services/api (<b>GET /share/movies/:id</b>) thay cho SPA nhằm đảm bảo bot đọc được thẻ Open Graph.',
        style_body
    ))
    elements.append(Spacer(1, 4))
    elements.append(build_soa_diagram())
    elements.append(Spacer(1, 6))

    soa_table = [
        [Paragraph('Thành phần', style_cell_header), Paragraph('Cổng / Công nghệ', style_cell_header), Paragraph('CSDL & Trách nhiệm cốt lõi', style_cell_header)],
        [Paragraph('<b>apps/web</b>', style_cell), Paragraph(':5173 (Vercel)<br/>React 19, Vite 6, TW4', style_cell),
         Paragraph('SPA cho Khách hàng, Nhân viên và Quản trị; React Router 8 Data Router + lazy routes; TanStack Query 5 + Flux Context.', style_cell)],
        [Paragraph('<b>services/api</b>', style_cell), Paragraph(':4001 (Render)<br/>Express 5, Knex 3, Zod 4', style_cell),
         Paragraph('<b>cinema_core (14 bảng)</b>: Auth JWT/Refresh Cookie, RBAC, Catalog, Seat Hold TTL, Booking, Check-in, Revenue, SSR Share & Swagger.', style_cell)],
        [Paragraph('<b>services/payment-api</b>', style_cell), Paragraph(':4002 (Render)<br/>Express 5, Knex 3', style_cell),
         Paragraph('<b>cinema_payment (4 bảng)</b>: Tạo intent, xử lý attempt thành công/thất bại/hết hạn, hoàn tiền idempotent, Webhook Outbox.', style_cell)],
        [Paragraph('<b>services/notification-api</b>', style_cell), Paragraph(':4003 (Render)<br/>Express 5, Nodemailer, qrcode', style_cell),
         Paragraph('<b>cinema_notification (3 bảng)</b>: Tạo ảnh QR PNG (CID), render email tiếng Việt chống XSS gửi qua Mailpit / Cloud SMTP.', style_cell)],
        [Paragraph('<b>packages/shared</b>', style_cell), Paragraph('Workspace nội bộ<br/>Zod 4 Constants', style_cell),
         Paragraph('Hợp đồng DTO/Schema dùng chung (auth, booking, check-in, report, payment), vai trò, chính sách hoàn tiền & parseAllowedOrigins.', style_cell)],
    ]
    elements.append(styled_table(soa_table, [115, 118, 290]))

    elements.append(PageBreak())

    # 3. DB + Security
    elements.append(Paragraph('3. Thiết Kế CSDL, Toàn Vẹn Dữ Liệu & Bảo Mật (Mục 3.1)', style_h1))
    elements.append(Paragraph(
        '• <b>Chống đặt trùng ghế (Race Condition):</b> Bảng <code>booking_seats</code> sử dụng Partial Unique Index trên '
        '<code>(showtime_id, seat_id) WHERE status IN (\'held\', \'booked\')</code> kết hợp transaction <code>FOR UPDATE</code> ở tầng Core DB.<br/>'
        '• <b>Chống trừ tiền / hoàn tiền trùng & mất sự kiện:</b> <code>payments</code> ràng buộc unique <code>booking_id</code>; '
        '<code>payment_transactions</code> và <code>refund_requests</code> kiểm soát idempotency theo <code>attempt_id</code> / <code>refund_request_id</code>; '
        '<code>payment_webhook_outbox</code> dùng worker <code>FOR UPDATE SKIP LOCKED</code> + bảng <code>processed_webhook_events</code> tại Core.<br/>'
        '• <b>Khóa hàng đúng chuẩn PostgreSQL:</b> API soát vé <code>POST /api/v1/staff/check-in</code> sử dụng <code>FOR UPDATE OF b</code> '
        'khi join ngoài với bảng <code>users</code> (hỗ trợ cả đơn Guest <code>user_id IS NULL</code>).',
        style_body
    ))

    sec_rows = [
        [Paragraph('Hạng mục (Mục 3.1)', style_cell_header), Paragraph('Cơ chế triển khai thực tế trên 4 thành phần', style_cell_header)],
        [Paragraph('<b>CORS Whitelist</b>', style_cell), Paragraph('Helper chung parseAllowedOrigins() loại bỏ wildcard *, trả 403 ORIGIN_DENIED nếu Origin không nằm trong danh sách cho phép.', style_cell)],
        [Paragraph('<b>Rate Limit & Anti-DoS</b>', style_cell), Paragraph('300 req/phút toàn cục; siết 20 req/phút (/auth/*, lookup, cancel-by-code); 30 req/phút (hold, checkout, pay, payment-api write); giới hạn body 64kb / 16kb; pageSize <= 100.', style_cell)],
        [Paragraph('<b>DB & HTTP Timeout</b>', style_cell), Paragraph('Cả 3 pool PostgreSQL chạy SET statement_timeout = 5000 qua Knex afterCreate; lời gọi HTTP S2S gắn AbortSignal.timeout (5000ms Payment, 3000ms Notification).', style_cell)],
        [Paragraph('<b>Token, Cookie & Redact</b>', style_cell), Paragraph('Access Token chỉ nằm trên RAM FE; Refresh Token xoay vòng (family_id) trong cookie HttpOnly giới hạn /api/v1/auth + kiểm tra CSRF Origin/Referer; Pino redact mọi header bí mật.', style_cell)],
        [Paragraph('<b>RBAC, IDOR, SQLi & XSS</b>', style_cell), Paragraph('RBAC 5 vai trò + scopeToCinema trả 404 chống dò ID; Knex parameterized queries + whitelist sortBy; escapeHtml toàn bộ dữ liệu động trong SSR & Email HTML.', style_cell)],
        [Paragraph('<b>Bảo mật S2S 3 lớp</b>', style_cell), Paragraph('X-Internal-Api-Key (timingSafeEqual(sha256)); Ed25519 JWT ngắn hạn <= 60s có scope riêng; Webhook HMAC-SHA256 chống phát lại ±300s; QR vé ký HMAC-SHA256.', style_cell)],
    ]
    elements.append(styled_table(sec_rows, [125, 398]))

    # 4. Testing & Coverage
    elements.append(Paragraph('4. Kết Quả Kiểm Thử Tự Động & Độ Bao Phủ Mã Nguồn (Mục 3.2)', style_h1))
    cov_rows = [
        [Paragraph('Workspace', style_cell_header), Paragraph('Phạm vi & Số lượng test', style_cell_header), Paragraph('Kết quả & Coverage nổi bật', style_cell_header)],
        [Paragraph('<b>@cinema/api</b><br/>(Core API)', style_cell),
         Paragraph('23/24 files pass • 123/129 tests pass<br/>(1 integration file skip ở local khi chưa chạy Postgres)', style_cell),
         Paragraph('<b>89.50% Statements</b> | 78.48% Branches | 94.33% Functions | <b>91.14% Lines</b> (Vượt ngưỡng >= 60%).', style_cell)],
        [Paragraph('<b>apps/web</b><br/>(Front-end SPA)', style_cell),
         Paragraph('33/33 files pass • 272/272 tests pass<br/>(Vitest + React Testing Library)', style_cell),
         Paragraph('Pass 100%, <b>oxlint: 0 warnings, 0 errors</b>, production Vite build thành công.', style_cell)],
        [Paragraph('<b>@cinema/payment-api</b><br/>(Payment API)', style_cell),
         Paragraph('8/8 files pass • 72/72 tests pass trên CI Postgres 17<br/>(51 pass / 21 DB-tests skip ở local)', style_cell),
         Paragraph('Xác minh đủ Ed25519 token, HMAC-SHA256 retry/timeout, rate-limit burst 40 reqs & idempotency.', style_cell)],
        [Paragraph('<b>@cinema/notification-api</b><br/>(Notification API)', style_cell),
         Paragraph('9/9 files trên Vitest (72 pass / 2 Mailpit skip ở local; full pass trên CI Mailpit)', style_cell),
         Paragraph('Benchmark Kh3.3 gửi <b>25/25 vé QR</b> (9,48 vé/s), SHA-256 & quét jsQR pass 100% (93.98% Line Coverage trước Kh3.3).', style_cell)],
        [Paragraph('<b>@cinema/shared</b>', style_cell),
         Paragraph('3/3 files pass • 22/22 tests pass', style_cell),
         Paragraph('Kiểm tra toàn bộ schema Zod, chính sách hoàn tiền & helper mạng. <b>npm audit --audit-level=high: 0 vulnerabilities</b>.', style_cell)],
    ]
    elements.append(styled_table(cov_rows, [118, 200, 205]))

    elements.append(PageBreak())

    # 5. Performance & Cloud
    elements.append(Paragraph('5. Hiệu Năng API (Autocannon), Index PostgreSQL & Lighthouse (Mục 3.3)', style_h1))

    perf_rows = [
        [Paragraph('Kịch bản đo tải Autocannon (N3.2)', style_cell_header), Paragraph('Conns / Reqs', style_cell_header),
         Paragraph('RPS TB', style_cell_header), Paragraph('Avg (ms)', style_cell_header), Paragraph('p99 (ms)', style_cell_header), Paragraph('Đánh giá', style_cell_header)],
        [Paragraph('GET /api/v1/showtimes?page=1&pageSize=20', style_cell), Paragraph('10 / 5.909', style_cell), Paragraph('590,9', style_cell), Paragraph('16,45', style_cell), Paragraph('32', style_cell), Paragraph('<b>PASS</b> (&lt; 200ms)', style_cell)],
        [Paragraph('GET /api/v1/showtimes/:id/seats', style_cell), Paragraph('10 / 5.013', style_cell), Paragraph('501,3', style_cell), Paragraph('19,47', style_cell), Paragraph('33', style_cell), Paragraph('<b>PASS</b> (&lt; 100ms)', style_cell)],
        [Paragraph('POST /api/v1/payments/create-intent', style_cell), Paragraph('5 / 25', style_cell), Paragraph('25,0', style_cell), Paragraph('25,40', style_cell), Paragraph('104', style_cell), Paragraph('<b>PASS</b> (25/25 2xx)', style_cell)],
        [Paragraph('DoS Burst /payments/create-intent', style_cell), Paragraph('5 / 40', style_cell), Paragraph('40,0', style_cell), Paragraph('6,15', style_cell), Paragraph('21', style_cell), Paragraph('<b>PASS</b> (30x 201, 10x 429)', style_cell)],
    ]
    elements.append(styled_table(perf_rows, [195, 65, 50, 50, 48, 115], header_bg=ACCENT))
    elements.append(Spacer(1, 8))

    idx_rows = [
        [Paragraph('Truy vấn EXPLAIN (ANALYZE, BUFFERS) — N3.3', style_cell_header), Paragraph('Index áp dụng', style_cell_header),
         Paragraph('Có Index', style_cell_header), Paragraph('Seq Scan', style_cell_header), Paragraph('Tăng tốc', style_cell_header)],
        [Paragraph('C1. Lọc suất chiếu (status + format + starts_at)', style_cell), Paragraph('idx_showtimes_status_format_starts', style_cell), Paragraph('0,080 ms', style_cell), Paragraph('1,630 ms', style_cell), Paragraph('<b>20,38x</b>', style_cell)],
        [Paragraph('C2. Lọc suất chiếu theo rạp (cinema_id + starts_at)', style_cell), Paragraph('idx_showtimes_cinema_starts', style_cell), Paragraph('0,081 ms', style_cell), Paragraph('3,316 ms', style_cell), Paragraph('<b>40,94x</b>', style_cell)],
        [Paragraph('C3. Ghế giữ/đặt theo showtime_id (9 vs 541 buffers)', style_cell), Paragraph('idx_booking_seats_active_unique', style_cell), Paragraph('0,046 ms', style_cell), Paragraph('3,050 ms', style_cell), Paragraph('<b>66,30x</b>', style_cell)],
        [Paragraph('C4. Danh sách ghế phòng (Bitmap Heap Scan)', style_cell), Paragraph('idx_seats_room_type', style_cell), Paragraph('0,060 ms', style_cell), Paragraph('1,083 ms', style_cell), Paragraph('<b>18,05x</b>', style_cell)],
        [Paragraph('C5. Tra cứu đơn theo booking_code', style_cell), Paragraph('bookings_booking_code_unique', style_cell), Paragraph('0,026 ms', style_cell), Paragraph('1,034 ms', style_cell), Paragraph('<b>39,77x</b>', style_cell)],
        [Paragraph('P2. Quét Outbox Webhook chưa gửi (3 vs 294 buffers)', style_cell), Paragraph('payment_webhook_outbox_pending', style_cell), Paragraph('0,035 ms', style_cell), Paragraph('1,152 ms', style_cell), Paragraph('<b>32,91x</b>', style_cell)],
    ]
    elements.append(styled_table(idx_rows, [195, 163, 55, 55, 55]))
    elements.append(Spacer(1, 8))

    elements.append(Paragraph(
        '• <b>Hiệu năng Front-end & Lighthouse (Ng3.4):</b> Kết hợp tách lazy routes, lazy booking steps, manual vendor chunks và giữ kích thước ảnh '
        'đạt <b>Performance 99/100</b> (FCP 0.8s, LCP 2.0s, TBT 40ms, CLS 0), <b>Accessibility 100/100</b> (WCAG AA), Best Practices 96/100, SEO 92/100.',
        style_body
    ))

    elements.append(Paragraph('6. Triển Khai Cloud (K3.2) & Hồ Sơ Đóng Gói (K3.4)', style_h1))
    cloud_rows = [
        [Paragraph('Hạng mục', style_cell_header), Paragraph('Cấu hình / Tài liệu trong repo', style_cell_header), Paragraph('Địa chỉ công khai / Ghi chú bàn giao', style_cell_header)],
        [Paragraph('<b>Front-end (Vercel)</b>', style_cell), Paragraph('vercel.json (SPA rewrite + security headers, vite build)', style_cell), Paragraph('https://&lt;your-vercel-app&gt;.vercel.app', style_cell)],
        [Paragraph('<b>Core API + Swagger</b>', style_cell), Paragraph('render.yaml (cinema-core-api + cinema-core-db PG17)', style_cell), Paragraph('https://&lt;core-service&gt;.onrender.com (/api/docs)', style_cell)],
        [Paragraph('<b>Payment API</b>', style_cell), Paragraph('render.yaml (cinema-payment-api + cinema-payment-db PG17)', style_cell), Paragraph('https://&lt;payment-service&gt;.onrender.com/health', style_cell)],
        [Paragraph('<b>Notification API</b>', style_cell), Paragraph('render.yaml (cinema-notification-api + cinema-notification-db)', style_cell), Paragraph('https://&lt;notification-service&gt;.onrender.com/health', style_cell)],
        [Paragraph('<b>Playwright E2E & Demo</b>', style_cell), Paragraph('docs/deployment-cloud.md & nhánh feature/e2e-playwright', style_cell), Paragraph('5 luồng nghiệp vụ chuẩn bị sẵn; Video Demo & URL Cloud điền khi chốt nộp.', style_cell)],
    ]
    elements.append(styled_table(cloud_rows, [115, 210, 198]))

    doc.build(elements)
    print(f'Generated PDF: {OUTPUT_PDF}')


if __name__ == '__main__':
    build_pdf()
