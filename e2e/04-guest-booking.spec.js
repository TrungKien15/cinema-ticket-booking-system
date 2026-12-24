import { expect, test } from '@playwright/test';
import { createOnSaleShowtime } from './support/api.js';
import { runId } from './support/env.js';
import { waitForEmail } from './support/mailpit.js';
import { bookAndPay } from './support/ui.js';

// §2.2 flow 4 — a guest books without an account, then looks the ticket up by booking code.
test('guest books without an account and looks the ticket up by code', async ({ page, request }) => {
  const { showtime, movie } = await createOnSaleShowtime(request);
  const contact = { name: 'Khách Vãng Lai E2E', email: `guest.${runId()}@example.test`, phone: '0912345678' };

  await page.goto(`/booking/${showtime.id}`);
  await expect(page.getByRole('heading', { level: 1, name: movie.title })).toBeVisible();

  const { bookingCode, seatCodes } = await test.step('book and pay as a guest', () =>
    bookAndPay(page, { seats: 1, contact }));
  await expect(page.getByText(contact.email).first()).toBeVisible();

  await test.step('the e-ticket arrives at the guest email', async () => {
    const email = await waitForEmail(request, contact.email, /Vé điện tử/, { containing: bookingCode });
    expect(`${email.HTML}${email.Text}`).toContain(bookingCode);
  });

  await test.step('look the ticket up by booking code', async () => {
    await page.goto('/lookup');
    await page.getByRole('textbox', { name: 'Mã đặt chỗ' }).fill(bookingCode);
    await page.getByRole('button', { name: 'Tra cứu vé' }).click();
    const ticket = page.getByRole('region', { name: movie.title });
    await expect(ticket).toBeVisible();
    await expect(ticket.getByText(bookingCode)).toBeVisible();
    await expect(ticket.getByText(seatCodes[0], { exact: true })).toBeVisible();
    await expect(ticket.getByText('Đã thanh toán')).toBeVisible();
  });

  await test.step('cancel the ticket with the booking email', async () => {
    await page.getByRole('button', { name: 'Hủy vé' }).click();
    const dialog = page.getByRole('dialog', { name: `Hủy vé ${bookingCode}?` });
    await dialog.getByLabel(/Email đã dùng khi đặt vé/).fill('someone.else@example.test');
    await dialog.getByRole('button', { name: 'Xác nhận hủy vé' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Không tìm thấy đơn đặt vé');

    await dialog.getByLabel(/Email đã dùng khi đặt vé/).fill(contact.email);
    await dialog.getByRole('button', { name: 'Xác nhận hủy vé' }).click();
    await expect(page.getByRole('status')).toContainText(`Đã hủy vé ${bookingCode}`);
    await expect(page.getByRole('region', { name: movie.title }).getByText('Đã hủy')).toBeVisible();
  });

  await test.step('an unknown code is reported, not shown', async () => {
    await page.getByRole('textbox', { name: 'Mã đặt chỗ' }).fill('CIN00000000');
    await page.getByRole('button', { name: 'Tra cứu vé' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('region', { name: movie.title })).toBeHidden();
  });
});
