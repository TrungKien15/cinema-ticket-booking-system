import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';

const rows = [{ id: 'a', name: 'Phim A' }, { id: 'b', name: 'Phim B' }];
const columns = [{ key: 'name', label: 'Tên phim' }];
function table(props = {}) {
  const onPageChange = vi.fn();
  render(<DataTable caption="Danh sách phim" columns={columns} rows={rows}
    meta={{ page: 1, pageSize: 2, total: 3, totalPages: 2 }} onPageChange={onPageChange} {...props} />);
  return onPageChange;
}
describe('DataTable', () => {
  it('renders accessible column headers and rows', () => {
    table();
    expect(screen.getByRole('table', { name: 'Danh sách phim' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Tên phim' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Phim A' })).toBeInTheDocument();
  });
  it('moves to the next page', () => {
    const onPageChange = table();
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
  it('disables the previous button on the first page', () => {
    table();
    expect(screen.getByRole('button', { name: 'Trang trước' })).toBeDisabled();
  });
  it('disables the next button on the last page', () => {
    table({ meta: { page: 2, pageSize: 2, total: 3, totalPages: 2 } });
    expect(screen.getByRole('button', { name: 'Trang sau' })).toBeDisabled();
  });
  it('shows an empty state', () => {
    table({ rows: [], meta: { page: 1, pageSize: 10, total: 0, totalPages: 0 } });
    expect(screen.getByText('Không có dữ liệu phù hợp.')).toBeInTheDocument();
  });
  it('hides old rows and disables pagination during loading', () => {
    table({ isLoading: true });
    expect(screen.getByRole('status')).toHaveTextContent('Đang tải');
    expect(screen.queryByText('Phim A')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trang sau' })).toBeDisabled();
  });
  it('shows request failure and provides retry', () => {
    const onRetry = vi.fn();
    table({ error: true, onRetry });
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledOnce();
    expect(screen.queryByText('Phim A')).not.toBeInTheDocument();
  });
  it('renders a row action for its record', () => {
    const edit = vi.fn();
    table({ columns: [...columns, { key: 'actions', label: 'Thao tác', render: (row) => <button onClick={() => edit(row.id)}>Sửa</button> }] });
    fireEvent.click(within(screen.getAllByRole('row')[1]).getByRole('button', { name: 'Sửa' }));
    expect(edit).toHaveBeenCalledWith('a');
  });
  it('shows the result summary with current page and total pages', () => {
    table({ meta: { page: 2, pageSize: 2, total: 5, totalPages: 3 } });
    expect(screen.getByText('5 kết quả · Trang 2/3')).toBeInTheDocument();
  });
  it('enables both buttons on a middle page and moves back', () => {
    const onPageChange = table({ meta: { page: 2, pageSize: 2, total: 5, totalPages: 3 } });
    expect(screen.getByRole('button', { name: 'Trang sau' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Trang trước' }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });
  it('shows page 1/1 when there are no pages', () => {
    table({ rows: [], meta: { page: 1, pageSize: 10, total: 0, totalPages: 0 } });
    expect(screen.getByText('0 kết quả · Trang 1/1')).toBeInTheDocument();
  });
  it('marks the table busy only while loading', () => {
    const { unmount } = render(<DataTable caption="Phim" columns={columns} rows={rows}
      meta={{ page: 1, pageSize: 2, total: 2, totalPages: 1 }} onPageChange={vi.fn()} isLoading />);
    expect(screen.getByRole('table', { name: 'Phim' })).toHaveAttribute('aria-busy', 'true');
    unmount();
    table();
    expect(screen.getByRole('table', { name: 'Danh sách phim' })).toHaveAttribute('aria-busy', 'false');
  });
  it('uses a custom render function for a cell', () => {
    table({ columns: [{ key: 'name', label: 'Tên phim', render: (row) => <strong>{row.name.toUpperCase()}</strong> }] });
    expect(screen.getByRole('cell', { name: 'PHIM A' })).toBeInTheDocument();
  });
});
