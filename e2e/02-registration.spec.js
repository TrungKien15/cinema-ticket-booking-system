import { expect, test } from '@playwright/test';
import { runId } from './support/env.js';
import { findLink, waitForEmail } from './support/mailpit.js';
import { signIn } from './support/ui.js';

// §2.2 flow 2 — a visitor registers, verifies the email, signs in and views the booking history.
test.describe.serial('registration', () => {
  const id = runId();
  const account = {
    name: 'Khách Đăng Ký E2E',
    email: `register.${id}@example.test`,
    // A throwaway password for this run's account only.
    password: `E2e-${id}-Pass1`,
  };
  let page;

  test.beforeAll(async ({ browser }) => {
    page = await (await browser.newContext()).newPage();
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  test('visitor registers an account', async () => {
    await page.goto('/register');
    await page.getByLabel('Họ và tên').fill(account.name);
    await page.getByLabel('Email').fill(account.email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(account.password);
    await page.getByRole('button', { name: 'Đăng ký' }).click();
    await expect(page.getByRole('heading', { name: 'Kiểm tra email' })).toBeVisible();
    await expect(page.getByText(account.email)).toBeVisible();
  });

  test('sign-in is refused until the email is verified', async () => {
    await page.goto('/login');
    await page.getByLabel('Email').fill(account.email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(account.password);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page.getByText('Vui lòng xác thực email trước khi đăng nhập')).toBeVisible();
  });

  test('visitor verifies the email from the link in the inbox', async ({ request }) => {
    const email = await waitForEmail(request, account.email, /Xác thực tài khoản/);
    const link = new URL(findLink(email, /\/verify-email\?token=/));
    // The link points at the API's CLIENT_URL; open the same path on the app under test.
    await page.goto(`/verify-email${link.search}`);
    await page.getByRole('button', { name: 'Xác thực email' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText('Email đã được xác thực. Bạn có thể đăng nhập.')).toBeVisible();
  });

  test('visitor signs in with the new account', async () => {
    await signIn(page, account.email, account.password);
  });

  test('customer views the profile and the booking history', async () => {
    await page.getByRole('banner').getByRole('link', { name: 'Tài khoản' }).click();
    await expect(page.getByRole('main').getByText(account.email)).toBeVisible();
    await page.getByRole('link', { name: 'Lịch sử đặt vé' }).click();
    await expect(page.getByText('Bạn chưa đặt vé nào.')).toBeVisible();
  });
});
