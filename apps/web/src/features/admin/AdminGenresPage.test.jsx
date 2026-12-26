import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminGenresPage } from './AdminGenresPage';

const api = vi.fn();
const reply = (status, body) => new Response(JSON.stringify(body), { status });
const genre = (n, name) => ({ id: `40000000-0000-4000-8000-00000000000${n}`, name, slug: `genre-${n}` });
let genres;
let createReply;

beforeEach(() => {
  genres = [genre(1, 'Hành động')];
  createReply = ({ name }) => {
    const created = genre(2, name);
    genres = [...genres, created];
    return reply(201, { success: true, data: created });
  };
  api.mockReset().mockImplementation(async (url, options) => (options.method
    ? createReply(JSON.parse(options.body)) : reply(200, { success: true, data: genres })));
  vi.stubGlobal('fetch', api);
});
afterEach(() => vi.unstubAllGlobals());

function openPage(role = 'admin') {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><Routes>
        <Route element={<Outlet context={{ user: { role }, accessToken: 'test-session' }} />}>
          <Route path="/" element={<AdminGenresPage />} />
        </Route>
      </Routes></MemoryRouter>
    </QueryClientProvider>
  );
}
function add(name) {
  fireEvent.change(screen.getByLabelText('Tên thể loại'), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'Thêm thể loại' }));
}

describe('Admin genres page', () => {
  it('adds a genre and shows it in the list', async () => {
    openPage();
    expect(await screen.findByText('Hành động')).toBeInTheDocument();
    add('  Kinh dị ');
    expect(await screen.findByText('Đã thêm thể loại Kinh dị.')).toBeInTheDocument();
    expect(await screen.findByText('Kinh dị')).toBeInTheDocument();
    expect(screen.getByLabelText('Tên thể loại')).toHaveValue('');
    const [url, options] = api.mock.calls.find(([, request]) => request.method);
    expect(url).toMatch(/\/admin\/genres$/);
    expect(options).toMatchObject({ method: 'POST', body: '{"name":"Kinh dị"}', headers: { Authorization: 'Bearer test-session' } });
  });

  it('keeps the name when it is already taken', async () => {
    createReply = () => reply(409, { success: false, error: { code: 'GENRE_EXISTS', message: 'Thể loại này đã tồn tại.' } });
    openPage();
    add('hành động');
    expect(await screen.findByRole('alert')).toHaveTextContent('Thể loại này đã tồn tại.');
    expect(screen.getByLabelText('Tên thể loại')).toHaveValue('hành động');
  });

  it('needs a name', async () => {
    openPage();
    add('   ');
    expect(await screen.findByRole('alert')).toHaveTextContent('Vui lòng nhập tên thể loại.');
    expect(api.mock.calls.some(([, options]) => options.method)).toBe(false);
  });

  it('is closed to managers', async () => {
    openPage('manager');
    expect(screen.getByRole('heading', { name: 'Không có quyền truy cập' })).toBeInTheDocument();
    await waitFor(() => expect(api).not.toHaveBeenCalled());
  });
});
