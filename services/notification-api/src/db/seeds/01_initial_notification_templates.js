export async function seed(knex) {
  await knex('templates')
    .insert([
      {
        code: 'ticket_confirmation',
        subject: 'Vé điện tử của bạn',
        body_html: '<p>Cảm ơn bạn đã đặt vé. Đơn đặt vé của bạn đã được xác nhận.</p>',
      },
      {
        code: 'account_verification',
        subject: 'Xác thực tài khoản',
        body_html: '<p>Vui lòng xác thực tài khoản để hoàn tất đăng ký.</p>',
      },
      {
        code: 'ticket_cancellation',
        subject: 'Xác nhận hủy vé',
        body_html: '<p>Yêu cầu hủy vé của bạn đã được xử lý.</p>',
      },
    ])
    .onConflict('code')
    .ignore();
}
