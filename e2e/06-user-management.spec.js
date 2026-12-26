import { expect, test } from '@playwright/test';
import { ACCOUNTS, API_URL, runId } from './support/env.js';
import { findLink, waitForEmail } from './support/mailpit.js';
import { signIn } from './support/ui.js';

// §2.1 — an admin manages accounts: locks and unlocks one, then makes it staff of a cinema.
// The account is new in every run, so the seeded demo accounts keep their roles.
test.describe.serial('user management', () => {
  const id = runId();
  const account = { fullName: 'Nhân Viên E2E', email: `staff.${id}@example.test`, password: `E2e-${id}-Pass1` };
  let admin;
  let member;
  const row = () => admin.getByRole('row').filter({ hasText: account.email });

  test.beforeAll(async ({ browser, request }) => {
    const registered = await request.post(`${API_URL}/auth/register`, { data: account });
    expect(registered.ok(), `register: ${registered.status()}`).toBeTruthy();
    const link = new URL(findLink(await waitForEmail(request, account.email, /Xác thực tài khoản/), /\/verify-email\?token=/));
    const verified = await request.post(`${API_URL}/auth/verify-email`, { data: { token: link.searchParams.get('token') } });
    expect(verified.ok(), `verify: ${verified.status()}`).toBeTruthy();

    admin = await (await browser.newContext()).newPage();
    member = await (await browser.newContext()).newPage();
    await signIn(admin, ACCOUNTS.admin);
  });

  test.afterAll(async () => {
    for (const page of [admin, member]) await page?.context().close();
  });

  test('admin locks an account, which can no longer sign in', async () => {
    await admin.goto('/admin/users');
    await admin.getByLabel('Tìm kiếm').fill(account.email);
    await admin.getByRole('button', { name: 'Tìm', exact: true }).click();
    await expect(row()).toContainText('Khách hàng');
    await admin.getByRole('button', { name: `Khóa ${account.email}`, exact: true }).click();
    await admin.getByRole('dialog', { name: 'Khóa tài khoản' }).getByRole('button', { name: 'Khóa' }).click();
    await expect(row()).toContainText('Đã khóa');

    await member.goto('/login');
    await member.getByLabel('Email').fill(account.email);
    await member.getByLabel('Mật khẩu', { exact: true }).fill(account.password);
    await member.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(member.getByText('Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.')).toBeVisible();
  });

  test('admin unlocks it and makes it staff of a cinema', async () => {
    await admin.getByRole('button', { name: `Mở khóa ${account.email}`, exact: true }).click();
    await admin.getByRole('dialog', { name: 'Mở khóa tài khoản' }).getByRole('button', { name: 'Mở khóa' }).click();
    await expect(row()).toContainText('Đang hoạt động');

    await admin.getByRole('button', { name: `Phân quyền ${account.email}` }).click();
    const dialog = admin.getByRole('dialog', { name: 'Phân quyền' });
    await dialog.getByLabel('Vai trò').selectOption('staff');
    const cinema = dialog.getByLabel('Rạp làm việc');
    await cinema.selectOption({ index: 1 });
    const cinemaName = await cinema.locator('option:checked').textContent();
    await dialog.getByRole('button', { name: 'Lưu' }).click();
    await expect(row()).toContainText('Nhân viên');
    await expect(row()).toContainText(cinemaName);

    await signIn(member, account.email, account.password);
    await member.goto('/staff/showtimes');
    await expect(member.getByText(`${account.fullName} · ${cinemaName}`)).toBeVisible();
    await expect(member.getByRole('heading', { name: 'Khán giả theo suất chiếu' })).toBeVisible();
  });
});
