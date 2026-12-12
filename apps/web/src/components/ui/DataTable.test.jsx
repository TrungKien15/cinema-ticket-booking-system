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
});
