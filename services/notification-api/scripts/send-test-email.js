import { mailer } from '../src/config/mailer.js';

try {
  const { messageId } = await mailer.sendMail({
    from: 'Cinema Ticket <notifications@cinema.test>',
    to: 'mailpit-check@cinema.test',
    subject: '[Kh1.2] Kiểm tra SMTP Cinema Ticket',
    text: 'Email thử từ Notification API qua Nodemailer và Mailpit.',
    html: '<p>Email thử từ <strong>Notification API</strong> qua Nodemailer và Mailpit.</p>',
  });

  console.log(`Đã gửi email thử (${messageId}). Mở http://localhost:8025 để xem thư.`);
} catch (error) {
  console.error('Gửi email thử qua SMTP thất bại:', error.message);
  process.exitCode = 1;
}
