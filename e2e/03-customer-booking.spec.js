import { expect, test } from '@playwright/test';
import { createOnSaleShowtime } from './support/api.js';
import { ACCOUNTS } from './support/env.js';
import { waitForEmail } from './support/mailpit.js';
import { bookAndPay, signIn } from './support/ui.js';

// §2.2 flow 3 — a signed-in customer finds a movie and showtime, picks seats and combos,
// reviews, pays with the simulated gateway and receives the e-ticket.
test('customer books a ticket and receives the e-ticket', async ({ page, request }) => {
  const { showtime, movie } = await createOnSaleShowtime(request);

  await signIn(page, ACCOUNTS.customer);

  await test.step('find the movie and its showtime', async () => {
    await page.goto('/movies');
    const main = page.getByRole('main');
    await main.getByRole('combobox', { name: 'Tìm kiếm phim hoặc diễn viên' }).fill(movie.title);
    await main.getByRole('button', { name: 'Tìm phim & lịch chiếu' }).click();
    await main.getByRole('link', { name: movie.title, exact: true }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: movie.title })).toBeVisible();
    await page.locator(`a[href="/booking/${showtime.id}"]`).click();
    await expect(page.getByRole('heading', { level: 1, name: movie.title })).toBeVisible();
  });

  const { bookingCode, seatCodes } = await test.step('pick seats and a combo, then pay', () =>
    bookAndPay(page, { seats: 2, combo: 'Combo Solo Ngọt Ngào' }));

  await test.step('the confirmation shows the e-ticket', async () => {
    await expect(page.getByText(bookingCode, { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('img', { name: `Mã QR vé điện tử cho mã đặt chỗ ${bookingCode}` })).toBeVisible();
    for (const seat of seatCodes) await expect(page.getByText(seat, { exact: false }).first()).toBeVisible();
    await expect(page.getByText('Combo Solo Ngọt Ngào × 1')).toBeVisible();
  });

  await test.step('the e-ticket arrives by email', async () => {
    const email = await waitForEmail(request, ACCOUNTS.customer, /Vé điện tử/, { containing: bookingCode });
    expect(`${email.HTML}${email.Text}`).toContain(bookingCode);
  });

  await test.step('the booking history lists the ticket and cancels it', async () => {
    await page.goto('/account/bookings');
    await expect(page.getByText(bookingCode, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: `Hủy vé ${bookingCode}` }).click();
    const dialog = page.getByRole('dialog', { name: `Hủy vé ${bookingCode}?` });
    await expect(dialog.getByText(/^Hoàn tiền dự kiến:/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Xác nhận hủy vé' }).click();
    await expect(page.getByRole('status')).toContainText(`Đã hủy vé ${bookingCode}`);
    await expect(page.getByRole('button', { name: `Hủy vé ${bookingCode}` })).toHaveCount(0);
  });
});
