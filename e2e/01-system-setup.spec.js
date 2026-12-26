import { expect, test } from '@playwright/test';
import { randomSlot, vietnamLocal } from './support/api.js';
import { ACCOUNTS, API_URL, runId } from './support/env.js';
import { signIn } from './support/ui.js';

// §2.2 flow 1 — an admin sets the system up: cinema → room and seat map → genre and movie
// → pricing and concession combos → a scheduled showtime that customers can see.
// Every run creates its own cinema, room and movie, so it can repeat on the same database.
const GENRE = 'Tài liệu';

test.describe.serial('system setup', () => {
  const id = runId();
  const cinemaName = `CinemaHub E2E ${id}`;
  const roomName = `Phòng E2E ${id}`;
  const movieTitle = `Phim E2E ${id}`;
  let admin;

  test.beforeAll(async ({ browser }) => {
    admin = await (await browser.newContext()).newPage();
    await signIn(admin, ACCOUNTS.admin);
  });

  test.afterAll(async () => {
    await admin?.context().close();
  });

  /** Opens the catalog form of the page that is open, fills the visible fields and saves. */
  async function fillCatalogForm(title, fields) {
    const dialog = admin.getByRole('dialog', { name: title });
    await expect(dialog).toBeVisible();
    for (const [label, value] of Object.entries(fields)) {
      const field = dialog.getByLabel(label, { exact: true });
      if (await field.evaluate((element) => element.tagName === 'SELECT')) await field.selectOption({ label: value });
      else await field.fill(value);
    }
    await dialog.getByRole('button', { name: 'Lưu' }).click();
    await expect(dialog).toBeHidden();
  }

  test('admin creates a cinema', async () => {
    await admin.goto('/admin/cinemas');
    await admin.getByRole('button', { name: 'Thêm cụm rạp' }).click();
    await fillCatalogForm('Thêm cụm rạp', {
      'Tên cụm rạp': cinemaName,
      'Địa chỉ': '1 Võ Văn Ngân, Thủ Đức',
      'Thành phố': 'TP. Hồ Chí Minh',
    });
    await expect(admin.getByText(`Đã thêm cụm rạp ${cinemaName}.`)).toBeVisible();
    await expect(admin.getByRole('main').getByText(cinemaName).first()).toBeVisible();
  });

  test('admin edits the cinema', async () => {
    await admin.getByRole('main').locator('a', { hasText: 'Xem chi tiết' })
      .and(admin.locator(`xpath=//h2[normalize-space()="${cinemaName}"]/..//a`)).click();
    await admin.getByRole('button', { name: 'Sửa cụm rạp' }).click();
    await fillCatalogForm('Sửa cụm rạp', { 'Địa chỉ': '2 Võ Văn Ngân, Thủ Đức', 'Số điện thoại (không bắt buộc)': '02838220000' });
    await expect(admin.getByText('Đã lưu thay đổi.')).toBeVisible();
    await expect(admin.getByText('2 Võ Văn Ngân, Thủ Đức')).toBeVisible();
  });

  test('admin adds a room and lays out its seat map', async () => {
    await admin.goto('/admin/catalog/rooms');
    await admin.getByRole('button', { name: 'Thêm phòng chiếu' }).click();
    await fillCatalogForm('Thêm phòng chiếu', {
      'Tên phòng': roomName,
      'Rạp': cinemaName,
      'Định dạng': '2D',
      'Số hàng ghế': '5',
      'Số ghế mỗi hàng': '8',
    });
    await expect(admin.getByText('Đã lưu thay đổi.')).toBeVisible();

    await admin.getByLabel('Tìm kiếm').fill(roomName);
    await admin.getByRole('button', { name: 'Tìm', exact: true }).click();
    await admin.getByRole('link', { name: `Sơ đồ ghế ${roomName}` }).click();

    const grid = admin.getByRole('grid', { name: `Sơ đồ ghế ${roomName}` });
    await expect(grid).toBeVisible();
    // New rooms come with a default layout; turn the front row (standard) into VIP seats.
    const counts = admin.getByRole('list', { name: 'Thống kê ghế' });
    const vipCount = async () => Number((await counts.getByText(/^VIP:/).textContent()).match(/\d+/)[0]);
    const vipBefore = await vipCount();
    await expect(grid.getByRole('button', { name: 'Ghế A1, Thường', exact: true })).toBeVisible();

    // The tool radios are visually hidden inside their labels, so pick a tool by its label.
    await admin.locator('label').filter({ has: admin.getByRole('radio', { name: 'VIP' }) }).click();
    await admin.getByRole('button', { name: 'Áp dụng cho cả hàng A' }).click();
    await admin.getByRole('button', { name: 'Lưu sơ đồ ghế' }).click();
    await expect(admin.getByText('Đã lưu 8 ghế.')).toBeVisible();
    expect(await vipCount()).toBe(vipBefore + 8);
  });

  test('admin adds a genre', async () => {
    await admin.goto('/admin/genres');
    const list = admin.getByRole('region', { name: /^Thể loại hiện có \(/ });
    await expect(list).toBeVisible();
    const exists = await list.getByText(GENRE, { exact: true }).count() > 0;
    await admin.getByLabel('Tên thể loại').fill(GENRE);
    await admin.getByRole('button', { name: 'Thêm thể loại' }).click();
    // Genres cannot be deleted, so every run uses the same one: the first creates it, later ones are refused.
    await expect(admin.getByText(exists ? 'Thể loại này đã tồn tại.' : `Đã thêm thể loại ${GENRE}.`)).toBeVisible();
    await expect(list.getByText(GENRE, { exact: true })).toBeVisible();
  });

  test('admin adds a movie', async () => {
    await admin.goto('/admin/catalog/movies');
    await admin.getByRole('button', { name: 'Thêm phim' }).click();
    const release = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    await fillCatalogForm('Thêm phim', {
      'Tên phim': movieTitle,
      'Thời lượng (phút)': '105',
      'Ngày khởi chiếu': release,
      'Độ tuổi': 'T13',
      'Trạng thái': 'Đang chiếu',
    });
    await expect(admin.getByText('Đã lưu thay đổi.')).toBeVisible();
  });

  test('admin assigns genres to the movie', async () => {
    await admin.getByLabel('Tìm kiếm').fill(movieTitle);
    await admin.getByRole('button', { name: 'Tìm', exact: true }).click();
    await admin.getByRole('button', { name: `Sửa ${movieTitle}` }).click();
    for (const name of ['Hành động', GENRE]) {
      await admin.getByRole('dialog', { name: 'Sửa phim' }).getByRole('checkbox', { name }).check();
    }
    await fillCatalogForm('Sửa phim', { 'Đạo diễn': 'Đạo diễn E2E' });
    await expect(admin.getByRole('row', { name: new RegExp(movieTitle) })).toContainText('Hành động');
    await expect(admin.getByRole('row', { name: new RegExp(movieTitle) })).toContainText(GENRE);

    // A later edit of another field keeps the genres and the age rating.
    await admin.getByRole('button', { name: `Sửa ${movieTitle}` }).click();
    await fillCatalogForm('Sửa phim', { 'Thời lượng (phút)': '110' });
    const row = admin.getByRole('row', { name: new RegExp(movieTitle) });
    await expect(row).toContainText('110');
    await expect(row).toContainText('Hành động');
    await expect(row).toContainText('T13');
  });

  test('admin configures ticket pricing', async () => {
    await admin.goto('/admin/catalog/pricing');
    const name = '2D Thường Ngày lễ';
    await admin.getByLabel('Tìm kiếm').fill(name);
    await admin.getByRole('button', { name: 'Tìm', exact: true }).click();
    await expect(admin).toHaveURL(/[?&]q=/);
    await expect(admin.getByRole('table')).toHaveAttribute('aria-busy', 'false');
    const existing = admin.getByRole('button', { name: `Sửa ${name}` });

    // The holiday price is not seeded: the first run creates it, later runs edit it.
    const price = String(100_000 + Math.floor(Math.random() * 20) * 1_000);
    if (await existing.count()) {
      await existing.click();
      await fillCatalogForm('Sửa bảng giá', { 'Giá vé (đ)': price });
    } else {
      await admin.getByRole('button', { name: 'Thêm bảng giá' }).click();
      await fillCatalogForm('Thêm bảng giá', {
        'Tên bảng giá': name, 'Định dạng': '2D', 'Loại ghế': 'Thường', 'Loại ngày': 'Ngày lễ', 'Giá vé (đ)': price,
      });
    }
    await expect(admin.getByText('Đã lưu thay đổi.')).toBeVisible();
    await expect(admin.getByRole('row', { name: new RegExp(name) })).toContainText(
      new Intl.NumberFormat('vi-VN').format(Number(price)));
  });

  test('admin configures concession combos', async ({ request }) => {
    const name = `Combo E2E ${id}`;
    const onSale = async () => {
      const response = await request.get(`${API_URL}/combos`);
      return (await response.json()).data.some((combo) => combo.name === name);
    };
    await admin.goto('/admin/catalog/combos');
    await admin.getByRole('button', { name: 'Thêm combo' }).click();
    await fillCatalogForm('Thêm combo', { 'Tên combo': name, 'Mô tả': '1 bắp lớn, 2 nước', 'Giá bán (đ)': '109000' });
    await expect(admin.getByText('Đã lưu thay đổi.')).toBeVisible();
    expect(await onSale()).toBe(true);

    // Take it off sale again so that repeated runs do not fill the customers' combo list.
    await admin.getByLabel('Tìm kiếm').fill(name);
    await admin.getByRole('button', { name: 'Tìm', exact: true }).click();
    await admin.getByRole('button', { name: `Sửa ${name}` }).click();
    await fillCatalogForm('Sửa combo', { 'Hoạt động': 'Ngừng hoạt động' });
    await expect(admin.getByRole('row', { name: new RegExp(name) })).toContainText('Ngừng hoạt động');
    expect(await onSale()).toBe(false);
  });

  test('admin schedules a showtime that customers can book', async () => {
    await admin.goto('/admin/showtimes');
    await admin.getByRole('button', { name: 'Tạo suất chiếu' }).click();
    const dialog = admin.getByRole('dialog', { name: 'Tạo suất chiếu' });
    await dialog.getByLabel('Rạp chiếu').selectOption({ label: cinemaName });
    await dialog.getByLabel('Tìm phim').fill(movieTitle);
    const movieSelect = dialog.getByLabel('Phim', { exact: true });
    await movieSelect.selectOption(await movieSelect.locator('option', { hasText: movieTitle }).getAttribute('value'));
    const roomSelect = dialog.getByLabel('Phòng chiếu');
    await roomSelect.selectOption(await roomSelect.locator('option', { hasText: roomName }).getAttribute('value'));
    // The room is new, so any slot is free.
    await dialog.getByLabel('Giờ bắt đầu (Việt Nam)').fill(vietnamLocal(randomSlot({ minDays: 2, maxDays: 6 })));
    await dialog.getByLabel('Giá vé cơ bản (VNĐ)').fill('85000');
    await dialog.getByRole('button', { name: 'Tạo và mở bán' }).click();
    await expect(admin.getByText(`Đã tạo và mở bán suất chiếu ${movieTitle}.`)).toBeVisible();

    // Customers see it, with the seat map laid out above.
    const customer = await (await admin.context().browser().newContext()).newPage();
    await customer.goto('/movies');
    const main = customer.getByRole('main');
    await main.getByRole('combobox', { name: 'Tìm kiếm phim hoặc diễn viên' }).fill(movieTitle);
    await main.getByRole('button', { name: 'Tìm phim & lịch chiếu' }).click();
    await main.getByRole('link', { name: movieTitle, exact: true }).first().click();
    await expect(customer.getByRole('heading', { level: 3, name: cinemaName })).toBeVisible();
    await customer.getByRole('link', { name: new RegExp(roomName) }).click();
    const seatMap = customer.getByRole('group', { name: 'Sơ đồ ghế phòng chiếu' });
    await expect(seatMap.getByRole('button', { name: /^Ghế A1, Ghế VIP,/ })).toBeVisible();
    await customer.context().close();
  });
});
