import { env } from '../src/config/env.js';
import { mailer } from '../src/config/mailer.js';
import { runMailpitBatchCheck } from './mailpit-batch-utils.js';

const count = Number(process.env.BATCH_COUNT ?? 25);
const concurrency = Number(process.env.BATCH_CONCURRENCY ?? 5);
const mailpitHttpBase = process.env.MAILPIT_HTTP_URL ?? 'http://127.0.0.1:8025';

try {
  console.log(
    `[Kh3.3] Bắt đầu gửi hàng loạt ${count} vé (concurrency=${concurrency}) tới ${env.SMTP_HOST}:${env.SMTP_PORT} và kiểm tra tại ${mailpitHttpBase}...`
  );

  const summary = await runMailpitBatchCheck({
    mailer,
    mailpitHttpBase,
    sender: env.SMTP_FROM,
    count,
    concurrency,
  });

  console.log('\n=== KẾT QUẢ KIỂM THỬ HÀNG LOẠT MAILPIT & TOÀN VẸN QR (Kh3.3) ===');
  console.log(`Tổng số vé gửi thành công : ${summary.count}/${count}`);
  console.log(`Số thư trùng lặp          : ${summary.totalDuplicates}`);
  console.log(`Toàn vẹn byte PNG QR      : ${summary.allBytesIntact ? '100% PASS' : 'FAIL'}`);
  console.log(`Quét giải mã QR khớp dữ liệu: ${summary.allQrScansValid ? '100% PASS' : 'FAIL'}`);
  console.log(`Tổng thời gian            : ${summary.totalDurationMs} ms (${summary.throughputPerSec} vé/giây)`);
  console.log('--- Độ trễ (ms) ---');
  console.table({
    'Render HTML + QR': summary.renderLatency,
    'SMTP sendMail': summary.smtpLatency,
    'End-to-End (đến Mailpit)': summary.endToEndLatency,
  });
  console.log(`Mở giao diện Mailpit tại ${mailpitHttpBase} để xem hộp thư và chụp ảnh minh chứng báo cáo.`);

  if (!summary.allBytesIntact || !summary.allQrScansValid || summary.totalDuplicates > 0) {
    process.exitCode = 1;
  }
} catch (error) {
  console.error('[Kh3.3] Kiểm thử hàng loạt Mailpit thất bại:', error.message);
  console.error('Hãy chắc chắn đã khởi động Mailpit: docker compose up -d mailpit');
  process.exitCode = 1;
}
