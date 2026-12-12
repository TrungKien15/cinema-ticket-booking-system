import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRows = [
  {
    id: '77777777-7777-4777-8777-777777777701',
    name: 'Combo Solo Ngọt Ngào',
    description: '1 Bắp rang bơ caramel lớn + 1 Nước ngọt cỡ lớn',
    price_vnd: 79000,
    image_url: 'https://placehold.co/300x300/f59e0b/ffffff?text=COMBO+SOLO',
    is_active: true,
  },
  {
    id: '77777777-7777-4777-8777-777777777702',
    name: 'Combo Đôi Siêu Tiết Kiệm',
    description: null,
    price_vnd: 119000,
    image_url: null,
    is_active: true,
  },
];

const mockDbFn = vi.fn(() => {
  const builder = {
    where: vi.fn(() => builder),
    orderBy: vi.fn(() => builder),
    select: vi.fn(async () => mockRows),
  };
  return builder;
});

vi.mock('../src/config/db.js', () => ({ db: mockDbFn }));

const { createApp } = await import('../src/app.js');

describe('Combos API', () => {
  let app;

  beforeEach(() => {
    vi.clearAllMocks();
    app = createApp({ enableRateLimit: false });
  });

  it('returns active concessions normalized for the frontend combo selection step', async () => {
    const res = await request(app).get('/api/v1/combos');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual([
      {
        id: '77777777-7777-4777-8777-777777777701',
        name: 'Combo Solo Ngọt Ngào',
        description: '1 Bắp rang bơ caramel lớn + 1 Nước ngọt cỡ lớn',
        unitPriceVnd: 79000,
        category: 'combo',
        badge: null,
        imageUrl: 'https://placehold.co/300x300/f59e0b/ffffff?text=COMBO+SOLO',
        isAvailable: true,
      },
      {
        id: '77777777-7777-4777-8777-777777777702',
        name: 'Combo Đôi Siêu Tiết Kiệm',
        description: '',
        unitPriceVnd: 119000,
        category: 'combo',
        badge: null,
        imageUrl: null,
        isAvailable: true,
      },
    ]);
  });
});
