import { expect } from '@playwright/test';
import { SEED_PASSWORD } from './env.js';

/** Signs in through the login form and waits until the session is active. */
export async function signIn(page, email, password = SEED_PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
  // The header swaps its "Đăng nhập" link for the account area once the session is active.
  await expect(page.getByRole('banner').getByRole('link', { name: 'Đăng nhập', exact: true })).toHaveCount(0);
}

/** Picks the first free seats on the seat map of the booking page that is open. Returns their codes. */
export async function pickSeats(page, count = 1) {
  const seatMap = page.getByRole('group', { name: 'Sơ đồ ghế phòng chiếu' });
  const free = seatMap.getByRole('button', { name: /^Ghế [A-Z]+\d+, Ghế thường, .*, trống$/ });
  await expect(free.first()).toBeVisible();
  const codes = [];
  for (let index = 0; index < count; index += 1) {
    const seat = free.first();
    const label = await seat.getAttribute('aria-label');
    codes.push(label.match(/^Ghế ([A-Z]+\d+)/)[1]);
    await seat.click();
  }
  return codes;
}

/**
 * Walks the booking wizard from the seat step to a paid confirmation page.
 * `contact` is filled only for guests; a signed-in customer's details come from the account.
 */
export async function bookAndPay(page, { seats = 1, combo, contact } = {}) {
  const seatCodes = await pickSeats(page, seats);
  await page.getByRole('button', { name: 'Tiếp tục chọn bắp nước' }).click();

  await expect(page.getByRole('heading', { name: 'Bước 2: Chọn combo bắp nước' })).toBeVisible();
  if (combo) await page.getByRole('button', { name: `Tăng số lượng ${combo}` }).click();
  await page.getByRole('button', { name: 'Tiếp tục nhập thông tin' }).click();

  await expect(page.getByRole('heading', { name: 'Bước 3: Nhập thông tin khách hàng' })).toBeVisible();
  if (contact) {
    await page.getByRole('textbox', { name: 'Họ và tên' }).fill(contact.name);
    await page.getByRole('textbox', { name: 'Email nhận vé' }).fill(contact.email);
    await page.getByRole('textbox', { name: 'Số điện thoại' }).fill(contact.phone);
  }
  await page.getByRole('button', { name: 'Tiếp tục thanh toán' }).click();

  await expect(page.getByRole('heading', { name: 'Bước 4: Thanh toán giả lập' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Chế độ mô phỏng cổng thanh toán' }).selectOption('succeeded');
  await page.getByRole('button', { name: /^Thanh toán ngay/ }).click();

  await page.waitForURL(/\/booking\/confirmation\/[A-Z0-9]+$/, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Đặt vé thành công!' })).toBeVisible();
  const bookingCode = decodeURIComponent(new URL(page.url()).pathname.split('/').pop());
  return { bookingCode, seatCodes };
}
