import { expect, test } from '@playwright/test';
import { createOnSaleShowtime, createRoom, vietnamLocal } from './support/api.js';
import { ACCOUNTS, runId } from './support/env.js';
import { waitForEmail } from './support/mailpit.js';
import { bookAndPay, signIn } from './support/ui.js';

const MOVIE = 'Mai';
const ROOM = `Phòng E2E ${runId()}`;

/** "2026-12-30T14:35" → "14:35 30/12/2026", the way the admin table prints a start time. */
function tableTime(local) {
  const [date, time] = local.split('T');
  const [year, month, day] = date.split('-');
  return `${time} ${day}/${month}/${year}`;
}

// §2.2 flow 5 — the manager schedules a showtime in a room and opens sale, a customer books,
// staff finds the guest in the attendee list and checks the ticket in, then the manager moves the showtime to started and completed.
// The steps share one showtime, so they run in order and stop at the first real failure.
test.describe.serial('showtime operations', () => {
  let manager;
  let customer;
  let staff;
  let showtimeId;
  let startsLocal;
  let bookingCode;
  const row = () => manager.getByRole('row').filter({ hasText: tableTime(startsLocal) }).filter({ hasText: ROOM });

  test.beforeAll(async ({ browser, request }) => {
    await createRoom(request, ROOM);
    manager = await (await browser.newContext()).newPage();
    customer = await (await browser.newContext()).newPage();
    staff = await (await browser.newContext()).newPage();
  });

  test.afterAll(async () => {
    for (const page of [manager, customer, staff]) await page?.context().close();
  });

  test('manager schedules a showtime in a room and opens sale', async () => {
    await signIn(manager, ACCOUNTS.manager);
    await manager.goto('/admin/showtimes');

    await manager.getByRole('button', { name: 'Tạo suất chiếu' }).click();
    const dialog = manager.getByRole('dialog', { name: 'Tạo suất chiếu' });
    const movieSelect = dialog.getByLabel('Phim', { exact: true });
    await movieSelect.selectOption(await movieSelect.locator('option', { hasText: `${MOVIE} · ` }).getAttribute('value'));
    const roomSelect = dialog.getByLabel('Phòng chiếu');
    await roomSelect.selectOption(await roomSelect.locator('option', { hasText: `${ROOM} ·` }).getAttribute('value'));
    // Tickets can be checked in, and the showtime started, from 60 minutes before the start time.
    startsLocal = vietnamLocal(new Date(Date.now() + 45 * 60_000));
    await dialog.getByLabel('Giờ bắt đầu (Việt Nam)').fill(startsLocal);
    await dialog.getByLabel('Giá vé cơ bản (VNĐ)').fill('90000');

    const created = manager.waitForResponse((response) =>
      response.url().endsWith('/admin/showtimes') && response.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Tạo và mở bán' }).click();
    const response = await created;
    expect(response.ok(), await response.text()).toBeTruthy();
    showtimeId = (await response.json()).data.id;
    await expect(manager.getByText(`Đã tạo và mở bán suất chiếu ${MOVIE}.`)).toBeVisible();
    await expect(row()).toContainText('Đang mở bán');
  });

  test('a customer books a seat', async () => {
    await customer.goto(`/booking/${showtimeId}`);
    ({ bookingCode } = await bookAndPay(customer, {
      contact: { name: 'Khách Suất Chiếu', email: `ops.${runId()}@example.test`, phone: '0987654321' },
    }));
  });

  test('staff finds the guest in the attendee list of the showtime', async () => {
    await signIn(staff, ACCOUNTS.staff);
    await staff.goto(`/staff/showtimes?date=${startsLocal.slice(0, 10)}`);
    await staff.getByRole('link', { name: `Xem khán giả ${MOVIE} ${startsLocal.slice(11)} ${ROOM}` }).click();
    await expect(staff.getByRole('heading', { name: MOVIE })).toBeVisible();
    await staff.getByLabel('Tìm kiếm').fill(bookingCode);
    const guest = staff.getByRole('row').filter({ hasText: bookingCode });
    await expect(guest).toContainText('Khách Suất Chiếu');
    await expect(guest).toContainText('Chưa soát');
  });

  test('staff checks the ticket in by booking code', async () => {
    await staff.goto('/staff/check-in');
    await staff.getByRole('button', { name: 'Nhập mã' }).click();
    await staff.getByLabel('Mã đặt chỗ').fill(bookingCode);
    await staff.getByRole('button', { name: 'Soát vé' }).click();
    const result = staff.getByRole('region', { name: 'Kết quả soát vé' });
    await expect(result.getByText('Hợp lệ — mời khách vào')).toBeVisible();
    await expect(result.getByText(bookingCode).first()).toBeVisible();

    // A second scan of the same ticket is refused.
    await staff.getByLabel('Mã đặt chỗ').fill(bookingCode);
    await staff.getByRole('button', { name: 'Soát vé' }).click();
    await expect(result.getByText('Vé này đã được soát trước đó.')).toBeVisible();

    await staff.goto(`/staff/showtimes/${showtimeId}`);
    await expect(staff.getByRole('row').filter({ hasText: bookingCode })).toContainText('Đã soát');
  });

  test('manager starts the showtime', async () => {
    await row().getByRole('button', { name: `Bắt đầu chiếu ${MOVIE}` }).click();
    await manager.getByRole('dialog', { name: 'Bắt đầu chiếu' }).getByRole('button', { name: 'Xác nhận' }).click();
    await expect(manager.getByText(/^Đã cập nhật suất chiếu\./)).toBeVisible();
    await manager.getByLabel('Trạng thái').selectOption('all');
    await expect(row()).toContainText('Đang chiếu');
  });

  test('manager completes the showtime and sale stays closed', async () => {
    await row().getByRole('button', { name: `Hoàn tất ${MOVIE}` }).click();
    await manager.getByRole('dialog', { name: 'Hoàn tất suất chiếu' }).getByRole('button', { name: 'Xác nhận' }).click();
    await expect(row()).toContainText('Đã hoàn tất');
    await expect(row()).toContainText('Đã kết thúc');

    await customer.goto(`/booking/${showtimeId}`);
    await expect(customer.getByRole('button', { name: /, trống$/ })).toHaveCount(0);
  });

  test('manager sees the sale in the report by day', async () => {
    await manager.goto('/admin/reports');
    const byDay = manager.getByRole('region', { name: 'Doanh thu theo ngày' });
    await byDay.getByRole('button', { name: 'Xem dạng bảng' }).click();
    await expect(byDay.getByRole('row')).toHaveCount(8); // the header and 7 days
    const today = tableTime(vietnamLocal(new Date())).split(' ')[1];
    const cells = byDay.getByRole('row').filter({ hasText: today }).getByRole('cell');
    await expect(cells.nth(1)).toHaveText(/^[1-9][\d.]*\s₫$/);
    await expect(cells.nth(2)).toHaveText(/^[1-9]/);
    await manager.getByLabel('Chỉ số').selectOption('occupancy');
    await expect(manager.getByRole('region', { name: 'Tỷ lệ lấp đầy theo phim' })).toBeVisible();
  });

  test('a ticket for a later day cannot be checked in yet, and is refunded when the cinema cancels the showtime', async ({ page, request }) => {
    const { showtime, movie, room } = await createOnSaleShowtime(request);
    const email = `cancelled.${runId()}@example.test`;
    await page.goto(`/booking/${showtime.id}`);
    const { bookingCode } = await bookAndPay(page, { contact: { name: 'Khách Bị Hủy Suất', email, phone: '0987654322' } });

    await staff.goto('/staff/check-in');
    await staff.getByRole('button', { name: 'Nhập mã' }).click();
    await staff.getByLabel('Mã đặt chỗ').fill(bookingCode);
    await staff.getByRole('button', { name: 'Soát vé' }).click();
    await expect(staff.getByText(/^Chưa tới giờ soát vé/)).toBeVisible();

    const startsLocal = vietnamLocal(new Date(showtime.startsAt));
    await manager.goto(`/admin/showtimes?date=${startsLocal.slice(0, 10)}&status=all`);
    const row = manager.getByRole('row').filter({ hasText: tableTime(startsLocal) }).filter({ hasText: room.name });
    await row.getByRole('button', { name: `Hủy suất ${movie.title}` }).click();
    await manager.getByRole('dialog', { name: 'Hủy suất chiếu' }).getByRole('button', { name: 'Xác nhận' }).click();
    await expect(row).toContainText('Đã hủy');

    const message = await waitForEmail(request, email, /Xác nhận hủy vé/, { containing: bookingCode });
    expect(message.Text).toContain('100%');
    expect(message.Text).toContain('Rạp hủy suất chiếu');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Vé đã hủy' })).toBeVisible();
  });
});
